// Connects the realtime layer to MongoDB.
import Meeting from '../models/Meeting.js';
import Message from '../models/Message.js';
import { findMeetingByCode, assertCanJoin, finishMeeting } from '../utils/meetingService.js';
import { openVisit, closeVisit, touchVisit } from '../utils/attendanceService.js';

export const roomServices = {
  async loadJoinContext(code, user) {
    const meeting = await findMeetingByCode(code);
    assertCanJoin(meeting, { _id: user.id });
    return {
      meeting: {
        id: String(meeting._id),
        code: meeting.code,
        title: meeting.title,
        hostId: String(meeting.host?._id ?? meeting.host),
        maxParticipants: meeting.maxParticipants,
      },
    };
  },
  async openVisit(meetingId, user) {
    const meeting = await Meeting.findById(meetingId).select('code');
    if (meeting) await openVisit(meeting, { _id: user.id, name: user.name });
  },
  closeVisit,
  touchVisit,
  async saveMessage(meetingId, sender, text) {
    const doc = await Message.create({ meeting: meetingId, sender: sender.id, senderName: sender.name, text });
    return { id: String(doc._id), senderId: sender.id, senderName: sender.name, text: doc.text, createdAt: doc.createdAt };
  },
  markRemoved: (meetingId, userId) => Meeting.updateOne({ _id: meetingId }, { $addToSet: { removedUsers: userId } }),
  finishMeeting,
};
