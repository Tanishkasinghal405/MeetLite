import { Router } from 'express';
import { register, login, refresh, logout, me } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import rateLimit from '../middleware/rateLimit.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });

router.post('/register', limiter, register);
router.post('/login', limiter, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', protect, me);

export default router;
