import User from '../models/User.js';
import Meeting from '../models/Meeting.js';
import Message from '../models/Message.js';
import Attendance from '../models/Attendance.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { ROLES, MEETING_STATUS } from '../utils/constants.js';
import { escapeRegex } from '../utils/validate.js';
import { closeVisit } from '../utils/attendanceService.js';
import { findMeetingByCode, finishMeeting, deleteMeetingCascade, serializeMeeting } from '../utils/meetingService.js';

const paging = (query) => ({
  page: Math.max(1, Number.parseInt(query.page, 10) || 1),
  limit: Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10)),
});
const meta = (page, limit, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
const countBy = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
const searchRegex = (value) =>
  typeof value === 'string' && value.trim() ? new RegExp(escapeRegex(value.trim().slice(0, 80)), 'i') : null;

export const stats = asyncHandler(async (req, res) => {
  const [roles, statuses, messages, minutes] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Meeting.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Message.estimatedDocumentCount(),
    Attendance.aggregate([{ $group: { _id: null, total: { $sum: '$durationMinutes' } } }]),
  ]);
  const users = countBy(roles);
  const meetings = countBy(statuses);
  const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
  res.json({
    success: true,
    stats: {
      totalUsers: sum(users),
      users,
      totalMeetings: sum(meetings),
      meetings,
      totalMessages: messages,
      totalMinutes: Math.round(minutes[0]?.total || 0),
    },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit } = paging(req.query);
  const filter = {};
  const regex = searchRegex(req.query.search);
  if (regex) filter.$or = [{ name: regex }, { email: regex }];
  if (Object.values(ROLES).includes(req.query.role)) filter.role = req.query.role;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, users: users.map((u) => u.toPublic()), pagination: meta(page, limit, total) });
});

async function findOtherUser(req) {
  if (req.params.id === String(req.user._id)) {
    throw new AppError('You cannot change or delete your own admin account here', 400);
  }
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  return user;
}

export const updateUser = asyncHandler(async (req, res) => {
  const user = await findOtherUser(req);
  const { role, isActive } = req.body;
  if (role !== undefined) {
    if (!Object.values(ROLES).includes(role)) throw new AppError('Unknown role', 400);
    user.role = role;
  }
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') throw new AppError('isActive must be true or false', 400);
    user.isActive = isActive;
  }
  await user.save();
  if (!user.isActive) {
    await User.updateOne({ _id: user._id }, { sessions: [] });
    req.app.locals.realtime?.disconnectUser(String(user._id));
  }
  res.json({ success: true, user: user.toPublic() });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const user = await findOtherUser(req);
  // Block the account first so it cannot rejoin while data is being removed.
  await User.updateOne({ _id: user._id }, { isActive: false, sessions: [] });
  req.app.locals.realtime?.disconnectUser(String(user._id));

  const hosted = await Meeting.find({ host: user._id }).select('_id code');
  for (const meeting of hosted) {
    req.app.locals.realtime?.endRoom(meeting.code);
    await deleteMeetingCascade(meeting._id);
  }
  // Attendance in other people's meetings is kept (with the stored name) so reports stay accurate.
  const open = await Attendance.find({ user: user._id, isOpen: true });
  await Promise.all(open.map((visit) => closeVisit(visit.meeting, user._id)));
  await User.deleteOne({ _id: user._id });
  res.json({ success: true, message: 'User deleted' });
});

export const listAllMeetings = asyncHandler(async (req, res) => {
  const { page, limit } = paging(req.query);
  const filter = {};
  const regex = searchRegex(req.query.search);
  if (regex) filter.$or = [{ title: regex }, { code: regex }];
  if (Object.values(MEETING_STATUS).includes(req.query.status)) filter.status = req.query.status;
  const [meetings, total] = await Promise.all([
    Meeting.find(filter).populate('host', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Meeting.countDocuments(filter),
  ]);
  res.json({
    success: true,
    meetings: meetings.map((m) => serializeMeeting(m, req.user)),
    pagination: meta(page, limit, total),
  });
});

export const adminEndMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (meeting.status !== MEETING_STATUS.LIVE) throw new AppError('Only a live meeting can be ended', 409);
  await finishMeeting(meeting._id);
  req.app.locals.realtime?.endRoom(meeting.code);
  res.json({ success: true, message: 'Meeting ended' });
});

export const adminDeleteMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  req.app.locals.realtime?.endRoom(meeting.code);
  await deleteMeetingCascade(meeting._id);
  res.json({ success: true, message: 'Meeting deleted' });
});
