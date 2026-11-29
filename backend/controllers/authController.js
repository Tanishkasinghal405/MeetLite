import bcrypt from 'bcrypt';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import { requireString, requirePassword } from '../utils/validate.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, hashToken } from '../utils/tokens.js';
import { env } from '../config/env.js';

const COOKIE = 'meetlite_refresh';
const MAX_SESSIONS = 5;
// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  // Cross-origin deployments (e.g. Vercel frontend → Render backend) require SameSite=None
  // so the browser includes the cookie on cross-site requests. SameSite=None mandates Secure=true,
  // which is already enforced in production. Fall back to 'lax' in local dev (same origin via proxy).
  sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
  path: '/api/auth',
});

async function startSession(res, user, statusCode = 200) {
  const refreshToken = signRefreshToken(user);
  const maxAge = env.refreshDays * 24 * 60 * 60 * 1000;
  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        sessions: {
          $each: [{ tokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + maxAge) }],
          $slice: -MAX_SESSIONS,
        },
      },
    }
  );
  res.cookie(COOKIE, refreshToken, { ...cookieOptions(), maxAge });
  res.status(statusCode).json({ success: true, accessToken: signAccessToken(user), user: user.toPublic() });
}

export const register = asyncHandler(async (req, res) => {
  const name = requireString(req.body.name, 'Name', { min: 2, max: 60 });
  const email = requireString(req.body.email, 'Email', { max: 254 }).toLowerCase();
  const password = requirePassword(req.body.password);
  const role = req.body.role ?? ROLES.PARTICIPANT;
  if (![ROLES.HOST, ROLES.PARTICIPANT].includes(role)) {
    throw new AppError('Role must be either host or participant', 400);
  }
  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);

  const user = await User.create({ name, email, role, password: await bcrypt.hash(password, 12) });
  await startSession(res, user, 201);
});

export const login = asyncHandler(async (req, res) => {
  const email = requireString(req.body.email, 'Email', { max: 254 }).toLowerCase();
  if (typeof req.body.password !== 'string' || !req.body.password) throw new AppError('Password is required', 400);

  const user = await User.findOne({ email }).select('+password');
  const matches = await bcrypt.compare(req.body.password, user?.password || DUMMY_HASH);
  if (!user || !matches) throw new AppError('Incorrect email or password', 401);
  if (!user.isActive) throw new AppError('This account has been deactivated', 403);

  await User.updateOne({ _id: user._id }, { $pull: { sessions: { expiresAt: { $lte: new Date() } } } });
  await startSession(res, user);
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (!token) throw new AppError('No active session', 401);

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    res.clearCookie(COOKIE, cookieOptions());
    throw new AppError('Session expired. Please log in again.', 401);
  }

  // Rotation: removing the old hash is atomic, so each refresh token works exactly once.
  const tokenHash = hashToken(token);
  const user = await User.findOneAndUpdate(
    { _id: payload.sub, isActive: true, 'sessions.tokenHash': tokenHash },
    { $pull: { sessions: { tokenHash } } },
    { new: true }
  );
  if (!user) throw new AppError('Session is no longer valid. Please log in again.', 401);
  await startSession(res, user);
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) {
    const tokenHash = hashToken(token);
    await User.updateOne({ 'sessions.tokenHash': tokenHash }, { $pull: { sessions: { tokenHash } } });
  }
  res.clearCookie(COOKIE, cookieOptions());
  res.json({ success: true, message: 'Logged out' });
});

export const me = (req, res) => res.json({ success: true, user: req.user.toPublic() });
