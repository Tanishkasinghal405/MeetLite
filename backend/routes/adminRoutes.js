import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../utils/constants.js';

const router = Router();
router.use(protect, authorize(ROLES.ADMIN));
router.get('/stats', admin.stats);
router.get('/users', admin.listUsers);
router.route('/users/:id').patch(admin.updateUser).delete(admin.deleteUser);
router.get('/meetings', admin.listAllMeetings);
router.patch('/meetings/:code/end', admin.adminEndMeeting);
router.delete('/meetings/:code', admin.adminDeleteMeeting);

export default router;
