import mongoose from 'mongoose';
import { MEETING_STATUS, MEETING_TYPE, MAX_MESH_PARTICIPANTS } from '../utils/constants.js';
import { CODE_PATTERN } from '../utils/meetingCode.js';

const meetingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    code: { type: String, required: true, unique: true, match: CODE_PATTERN },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // relationship
    type: { type: String, enum: Object.values(MEETING_TYPE), required: true },
    status: { type: String, enum: Object.values(MEETING_STATUS), required: true },
    scheduledAt: {
      type: Date,
      required: [
        function isScheduled() {
          return this.type === MEETING_TYPE.SCHEDULED;
        },
        'Scheduled meetings need a date and time',
      ],
    },
    startedAt: Date,
    endedAt: Date,
    maxParticipants: {
      type: Number,
      default: 6,
      min: [2, 'At least 2 participants are required'],
      max: [MAX_MESH_PARTICIPANTS, `Mesh calls support at most ${MAX_MESH_PARTICIPANTS} participants`],
    },
    removedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

meetingSchema.index({ host: 1, createdAt: -1 });

export default mongoose.model('Meeting', meetingSchema);
