import bcrypt from 'bcrypt';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { requireString, requirePassword } from '../utils/validate.js';

export const getProfile = (req, res) => res.json({ success: true, user: req.user.toPublic() });

export const updateProfile = asyncHandler(async (req, res) => {
  req.user.name = requireString(req.body.name, 'Name', { min: 2, max: 60 });
  await req.user.save();
  res.json({ success: true, user: req.user.toPublic() });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword } = req.body;
  const newPassword = requirePassword(req.body.newPassword);
  const user = await User.findById(req.user._id).select('+password');
  if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError('Current password is incorrect', 400);
  }
  user.password = await bcrypt.hash(newPassword, 12);
  user.sessions = []; // signs out every device
  await user.save();
  res.json({ success: true, message: 'Password changed. Please log in again.' });
});
