import Meeting from '../models/Meeting.js';
import Message from '../models/Message.js';
import Attendance from '../models/Attendance.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { MEETING_STATUS, MEETING_TYPE } from '../utils/constants.js';
import { generateMeetingCode } from '../utils/meetingCode.js';
import { requireString } from '../utils/validate.js';
import { openVisit, closeVisit } from '../utils/attendanceService.js';
import {
  findMeetingByCode,
  isHostOf,
  canManage,
  assertCanJoin,
  finishMeeting,
  deleteMeetingCascade,
  serializeMeeting,
} from '../utils/meetingService.js';

function parseSchedule(value) {
  const date = new Date(typeof value === 'string' ? value : NaN);
  if (Number.isNaN(date.getTime())) throw new AppError('Choose a valid date and time', 400);
  if (date.getTime() < Date.now() - 60000) throw new AppError('The scheduled time must be in the future', 400);
  return date;
}

const optionalText = (value) => (typeof value === 'string' ? value.trim() : '');

async function createWithUniqueCode(data, attempts = 5) {
  try {
    return await Meeting.create({ ...data, code: generateMeetingCode() });
  } catch (error) {
    if (error.code === 11000 && attempts > 1) return createWithUniqueCode(data, attempts - 1);
    throw error;
  }
}

export const createMeeting = asyncHandler(async (req, res) => {
  const type = req.body.type ?? MEETING_TYPE.INSTANT;
  if (!Object.values(MEETING_TYPE).includes(type)) throw new AppError('Type must be instant or scheduled', 400);
  const scheduled = type === MEETING_TYPE.SCHEDULED;

  const meeting = await createWithUniqueCode({
    title: requireString(req.body.title, 'Title', { min: 3, max: 100 }),
    description: optionalText(req.body.description),
    maxParticipants: req.body.maxParticipants ?? 6,
    host: req.user._id,
    type,
    status: scheduled ? MEETING_STATUS.SCHEDULED : MEETING_STATUS.LIVE,
    scheduledAt: scheduled ? parseSchedule(req.body.scheduledAt) : undefined,
    startedAt: scheduled ? undefined : new Date(),
  });
  await meeting.populate('host', 'name email');
  res.status(201).json({ success: true, meeting: serializeMeeting(meeting, req.user) });
});

/** Meeting history: everything the user hosted or attended. */
export const listMeetings = asyncHandler(async (req, res) => {
  const attended = await Attendance.distinct('meeting', { user: req.user._id });
  const filter = { $or: [{ host: req.user._id }, { _id: { $in: attended } }] };
  if (Object.values(MEETING_STATUS).includes(req.query.status)) filter.status = req.query.status;

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
  const [meetings, total, counts] = await Promise.all([
    Meeting.find(filter).populate('host', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Meeting.countDocuments(filter),
    Meeting.aggregate([
      { $match: { $or: [{ host: req.user._id }, { _id: { $in: attended } }] } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    success: true,
    meetings: meetings.map((m) => serializeMeeting(m, req.user)),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.count])),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

/** Validates a code and returns the meeting details. */
export const getMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  res.json({ success: true, meeting: serializeMeeting(meeting, req.user) });
});

export const updateMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (!isHostOf(meeting, req.user)) throw new AppError('Only the host can edit this meeting', 403);
  if (meeting.status !== MEETING_STATUS.SCHEDULED) throw new AppError('Only upcoming meetings can be edited', 409);
  const { title, description, scheduledAt, maxParticipants } = req.body;
  if (title !== undefined) meeting.title = requireString(title, 'Title', { min: 3, max: 100 });
  if (description !== undefined) meeting.description = optionalText(description);
  if (scheduledAt !== undefined) meeting.scheduledAt = parseSchedule(scheduledAt);
  if (maxParticipants !== undefined) meeting.maxParticipants = maxParticipants;
  await meeting.save();
  res.json({ success: true, meeting: serializeMeeting(meeting, req.user) });
});

export const startMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (!isHostOf(meeting, req.user)) throw new AppError('Only the host can start this meeting', 403);
  if (meeting.status === MEETING_STATUS.ENDED) throw new AppError('This meeting has already ended', 410);
  if (meeting.status === MEETING_STATUS.SCHEDULED) {
    meeting.status = MEETING_STATUS.LIVE;
    meeting.startedAt = new Date();
    await meeting.save();
  }
  res.json({ success: true, meeting: serializeMeeting(meeting, req.user) });
});

export const endMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (!canManage(meeting, req.user)) throw new AppError('Only the host can end this meeting', 403);
  if (meeting.status !== MEETING_STATUS.LIVE) throw new AppError('Only a live meeting can be ended', 409);
  await finishMeeting(meeting._id);
  req.app.locals.realtime?.endRoom(meeting.code);
  const updated = await findMeetingByCode(meeting.code);
  res.json({ success: true, meeting: serializeMeeting(updated, req.user) });
});

export const cancelMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (!canManage(meeting, req.user)) throw new AppError('Only the host can cancel this meeting', 403);
  if (meeting.status !== MEETING_STATUS.SCHEDULED) throw new AppError('Only upcoming meetings can be cancelled', 409);
  await deleteMeetingCascade(meeting._id);
  res.json({ success: true, message: 'Meeting cancelled' });
});

// The web app records attendance through Socket.IO (real presence in the room).
// These two endpoints offer the same operations to REST clients such as Postman.
export const joinMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  assertCanJoin(meeting, req.user);
  const attendance = await openVisit(meeting, req.user);
  res.json({ success: true, meeting: serializeMeeting(meeting, req.user), attendance });
});

export const leaveMeeting = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  const attendance = await closeVisit(meeting._id, req.user._id);
  if (!attendance) throw new AppError('You are not currently in this meeting', 409);
  res.json({ success: true, attendance });
});

export const getMessages = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  const removed = meeting.removedUsers.some((id) => String(id) === String(req.user._id));
  const allowed =
    canManage(meeting, req.user) ||
    (!removed && (await Attendance.exists({ meeting: meeting._id, user: req.user._id })));
  if (!allowed) throw new AppError('Join the meeting to view its chat', 403);

  // The newest 200 messages, returned oldest first.
  const messages = await Message.find({ meeting: meeting._id }).sort({ createdAt: -1 }).limit(200).lean();
  res.json({
    success: true,
    messages: messages.reverse().map((m) => ({
      id: String(m._id),
      senderId: String(m.sender),
      senderName: m.senderName,
      text: m.text,
      createdAt: m.createdAt,
    })),
  });
});
