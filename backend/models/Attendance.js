import mongoose from 'mongoose';

// One document per visit. A participant who rejoins gets a second document.
const attendanceSchema = new mongoose.Schema(
  {
    meeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', required: true },
    meetingCode: { type: String, required: true }, // the public Meeting ID
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    participantName: { type: String, required: true },
    joinTime: { type: Date, required: true, default: Date.now },
    lastSeenAt: { type: Date, required: true, default: Date.now },
    leaveTime: { type: Date, default: null },
    durationMinutes: { type: Number, default: 0, min: 0 },
    isOpen: { type: Boolean, default: true },
  },
  { timestamps: true }
);

attendanceSchema.index({ meeting: 1, joinTime: 1 });
attendanceSchema.index({ user: 1, meeting: 1 });
// At most one open visit per user per meeting, so time is never counted twice.
attendanceSchema.index(
  { meeting: 1, user: 1 },
  { unique: true, partialFilterExpression: { isOpen: true }, name: 'one_open_visit' }
);

export default mongoose.model('Attendance', attendanceSchema);
