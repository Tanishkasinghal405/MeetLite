import { Router } from 'express';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import meetingRoutes from './meetingRoutes.js';
import attendanceRoutes from './attendanceRoutes.js';
import adminRoutes from './adminRoutes.js';
import { iceServers } from '../controllers/configController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.get('/health', (req, res) => res.json({ success: true, status: 'ok' }));
router.get('/config/ice-servers', protect, iceServers);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/meetings', meetingRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/admin', adminRoutes);

export default router;
