import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/tokens.js';

export const protect = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('Authentication required', 401);

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError('Access token is invalid or expired', 401);
  }

  // Loaded on every request so role changes and deactivation apply immediately.
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw new AppError('This account is not available', 401);
  req.user = user;
  next();
});

/** Role-based access control: authorize('host', 'admin') */
export const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new AppError('You do not have permission to perform this action', 403));
