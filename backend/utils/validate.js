import AppError from './AppError.js';

/** Rejects non-string input, which also blocks MongoDB operator injection like {"$ne": null}. */
export function requireString(value, label, { min = 1, max = 500 } = {}) {
  if (typeof value !== 'string' || value.trim().length < min) {
    throw new AppError(min > 1 ? `${label} must be at least ${min} characters` : `${label} is required`, 400);
  }
  if (value.length > max) throw new AppError(`${label} cannot exceed ${max} characters`, 400);
  return value.trim();
}

export function requirePassword(value) {
  if (typeof value !== 'string' || value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw new AppError('Password must be at least 8 characters and include a letter and a number', 400);
  }
  // bcrypt only reads the first 72 bytes.
  if (Buffer.byteLength(value) > 72) throw new AppError('Password is too long (72 bytes maximum)', 400);
  return value;
}

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
