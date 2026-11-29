import mongoose from 'mongoose';
import Meeting from '../models/Meeting.js';
import Message from '../models/Message.js';
import Attendance from '../models/Attendance.js';
import AppError from './AppError.js';
import { MEETING_STATUS, ROLES } from './constants.js';
import { normalizeCode, CODE_PATTERN } from './meetingCode.js';
import { closeAllVisits } from './attendanceService.js';

export async function findMeetingByCode(rawCode) {
  const code = normalizeCode(rawCode);
  if (!CODE_PATTERN.test(code)) throw new AppError('Invalid meeting code format (example: abc-defg-hjk)', 400);
  const meeting = await Meeting.findOne({ code }).populate('host', 'name email');
  if (!meeting) throw new AppError('No meeting found with that code', 404);
  return meeting;
}

const idOf = (ref) => String(ref?._id ?? ref);
export const isHostOf = (meeting, user) => idOf(meeting.host) === String(user._id);
export const canManage = (meeting, user) => isHostOf(meeting, user) || user.role === ROLES.ADMIN;

export function assertCanJoin(meeting, user) {
  if (meeting.status === MEETING_STATUS.ENDED) throw new AppError('This meeting has already ended', 410);
  if (meeting.status === MEETING_STATUS.SCHEDULED) {
    throw new AppError('The host has not started this meeting yet', 409);
  }
  if (meeting.removedUsers.some((id) => String(id) === String(user._id))) {
    throw new AppError('The host removed you from this meeting', 403);
  }
}

/** Shared by the REST API, the admin panel and the Socket.IO "end meeting" event. */
export async function finishMeeting(meetingId) {
  const endedAt = new Date();
  const meeting = await Meeting.findOneAndUpdate(
    { _id: meetingId, status: { $ne: MEETING_STATUS.ENDED } },
    { status: MEETING_STATUS.ENDED, endedAt },
    { new: true }
  );
  if (meeting) await closeAllVisits(meeting._id, endedAt);
  return meeting;
}

export async function deleteMeetingCascade(meetingId) {
  const id = new mongoose.Types.ObjectId(String(meetingId));
  await Promise.all([
    Message.deleteMany({ meeting: id }),
    Attendance.deleteMany({ meeting: id }),
    Meeting.deleteOne({ _id: id }),
  ]);
}

/** Meeting data that is safe to send to the browser. */
export function serializeMeeting(meeting, viewer) {
  return {
    id: String(meeting._id),
    title: meeting.title,
    description: meeting.description,
    code: meeting.code,
    type: meeting.type,
    status: meeting.status,
    scheduledAt: meeting.scheduledAt,
    startedAt: meeting.startedAt,
    endedAt: meeting.endedAt,
    createdAt: meeting.createdAt,
    maxParticipants: meeting.maxParticipants,
    host: meeting.host?.name ? { id: idOf(meeting.host), name: meeting.host.name } : { id: idOf(meeting.host), name: 'Unknown' },
    isHost: viewer ? isHostOf(meeting, viewer) : false,
  };
}
