import { Router } from 'express';
import * as meetings from '../controllers/meetingController.js';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

const router = Router();
router.use(protect);

router.route('/').get(meetings.listMeetings).post(authorize(ROLES.HOST), meetings.createMeeting);
router
  .route('/:code')
  .get(meetings.getMeeting)
  .patch(authorize(ROLES.HOST), meetings.updateMeeting)
  .delete(authorize(ROLES.HOST, ROLES.ADMIN), meetings.cancelMeeting);
router.patch('/:code/start', authorize(ROLES.HOST), meetings.startMeeting);
router.patch('/:code/end', authorize(ROLES.HOST, ROLES.ADMIN), meetings.endMeeting);
router.post('/:code/join', meetings.joinMeeting);
router.post('/:code/leave', meetings.leaveMeeting);
router.get('/:code/messages', meetings.getMessages);

export default router;
