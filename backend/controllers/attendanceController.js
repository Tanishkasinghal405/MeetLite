import Meeting from '../models/Meeting.js';
import Attendance from '../models/Attendance.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findMeetingByCode, canManage, serializeMeeting } from '../utils/meetingService.js';

// Minutes for one visit. A visit that is still open is counted up to the current time.
const visitMinutes = {
  $divide: [{ $subtract: [{ $ifNull: ['$leaveTime', '$$NOW'] }, '$joinTime'] }, 60000],
};
const round = (field) => ({ $round: [field, 2] });

/** Overview of every meeting the host owns, with participant and duration totals. */
export const reportOverview = asyncHandler(async (req, res) => {
  const rows = await Meeting.aggregate([
    { $match: { host: req.user._id, status: { $ne: 'scheduled' } } },
    {
      $lookup: {
        from: Attendance.collection.name,
        localField: '_id',
        foreignField: 'meeting',
        as: 'visits',
      },
    },
    { $unwind: { path: '$visits', preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: '$_id',
        title: { $first: '$title' },
        code: { $first: '$code' },
        status: { $first: '$status' },
        startedAt: { $first: '$startedAt' },
        people: { $addToSet: '$visits.user' },
        totalMinutes: {
          $sum: {
            $cond: [
              { $ifNull: ['$visits.joinTime', false] },
              { $divide: [{ $subtract: [{ $ifNull: ['$visits.leaveTime', '$$NOW'] }, '$visits.joinTime'] }, 60000] },
              0,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        title: 1,
        code: 1,
        status: 1,
        startedAt: 1,
        totalParticipants: { $size: '$people' },
        totalMinutes: round('$totalMinutes'),
      },
    },
    { $sort: { startedAt: -1 } },
  ]);
  res.json({ success: true, meetings: rows });
});

export const meetingReport = asyncHandler(async (req, res) => {
  const meeting = await findMeetingByCode(req.params.code);
  if (!canManage(meeting, req.user)) throw new AppError('Only the host can view this report', 403);

  const [result] = await Attendance.aggregate([
    { $match: { meeting: meeting._id } },
    { $addFields: { minutes: visitMinutes } },
    {
      $facet: {
        participants: [
          { $sort: { joinTime: 1 } },
          {
            $group: {
              _id: '$user',
              participantName: { $first: '$participantName' },
              firstJoin: { $first: '$joinTime' },
              lastLeave: { $max: '$leaveTime' },
              stillPresent: { $max: '$isOpen' },
              visits: { $sum: 1 },
              totalMinutes: { $sum: '$minutes' },
            },
          },
          { $sort: { firstJoin: 1 } },
          {
            $project: {
              _id: 0,
              userId: { $toString: '$_id' },
              participantName: 1,
              firstJoin: 1,
              lastLeave: { $cond: ['$stillPresent', null, '$lastLeave'] },
              visits: 1,
              totalMinutes: round('$totalMinutes'),
            },
          },
        ],
        summary: [
          { $group: { _id: '$user', minutes: { $sum: '$minutes' } } },
          {
            $group: {
              _id: null,
              totalParticipants: { $sum: 1 },
              totalMinutes: { $sum: '$minutes' },
              averageMinutes: { $avg: '$minutes' },
            },
          },
          {
            $project: {
              _id: 0,
              totalParticipants: 1,
              totalMinutes: round('$totalMinutes'),
              averageMinutes: round('$averageMinutes'),
            },
          },
        ],
        records: [
          { $sort: { joinTime: 1 } },
          {
            $project: {
              _id: 0,
              id: { $toString: '$_id' },
              participantName: 1,
              meetingId: '$meetingCode',
              joinTime: 1,
              leaveTime: 1,
              durationMinutes: round('$minutes'),
            },
          },
        ],
      },
    },
  ]);

  res.json({
    success: true,
    meeting: serializeMeeting(meeting, req.user),
    summary: result.summary[0] || { totalParticipants: 0, totalMinutes: 0, averageMinutes: 0 },
    participants: result.participants,
    records: result.records,
  });
});
