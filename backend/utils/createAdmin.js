// Creates (or promotes) the admin account. Public registration can never create an admin.
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import { ROLES } from './constants.js';
import { requirePassword } from './validate.js';

const { ADMIN_NAME = 'MeetLite Admin', ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

try {
  if (!ADMIN_EMAIL) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first.');
  requirePassword(ADMIN_PASSWORD);
  await connectDB();
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const password = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const existing = await User.findOne({ email });
  if (existing) {
    await User.updateOne({ _id: existing._id }, { role: ROLES.ADMIN, isActive: true, password, sessions: [] });
    console.log(`Promoted ${email} to admin and reset the password.`);
  } else {
    await User.create({ name: ADMIN_NAME, email, password, role: ROLES.ADMIN });
    console.log(`Admin account created: ${email}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
