import { Router } from 'express';
import { reportOverview, meetingReport } from '../controllers/attendanceController.js';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

const router = Router();
router.use(protect, authorize(ROLES.HOST, ROLES.ADMIN));
router.get('/', reportOverview);
router.get('/:code', meetingReport);

export default router;
