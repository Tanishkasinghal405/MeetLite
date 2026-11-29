import Attendance from '../models/Attendance.js';

const minutesBetween = (start, end) => Math.round((Math.max(0, end - start) / 60000) * 100) / 100;

/** Idempotent: returns the open visit if one already exists. */
export async function openVisit(meeting, user) {
  const filter = { meeting: meeting._id, user: user._id, isOpen: true };
  try {
    return await Attendance.findOneAndUpdate(
      filter,
      {
        $set: { lastSeenAt: new Date() },
        $setOnInsert: { meetingCode: meeting.code, participantName: user.name, joinTime: new Date() },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code === 11000) return Attendance.findOne(filter); // a parallel request created it
    throw error;
  }
}

async function close(visit, at) {
  const leaveTime = new Date(Math.max(at.getTime(), visit.joinTime.getTime()));
  return Attendance.findOneAndUpdate(
    { _id: visit._id, isOpen: true },
    { leaveTime, lastSeenAt: leaveTime, isOpen: false, durationMinutes: minutesBetween(visit.joinTime, leaveTime) },
    { new: true }
  );
}

export async function closeVisit(meetingId, userId, at = new Date()) {
  const visit = await Attendance.findOne({ meeting: meetingId, user: userId, isOpen: true });
  return visit ? close(visit, at) : null;
}

export async function closeAllVisits(meetingId, at = new Date()) {
  const visits = await Attendance.find({ meeting: meetingId, isOpen: true });
  await Promise.all(visits.map((visit) => close(visit, at)));
}

export const touchVisit = (meetingId, userId) =>
  Attendance.updateOne({ meeting: meetingId, user: userId, isOpen: true }, { lastSeenAt: new Date() });

/**
 * After a crash or restart, visits can be left open. Close those whose heartbeat has stopped,
 * using the last time the participant was actually seen.
 */
export async function closeStaleVisits(olderThanMs = 0) {
  const visits = await Attendance.find({ isOpen: true, lastSeenAt: { $lte: new Date(Date.now() - olderThanMs) } });
  await Promise.all(visits.map((visit) => close(visit, visit.lastSeenAt)));
  return visits.length;
}
