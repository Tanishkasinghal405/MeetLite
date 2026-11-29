import AppError from '../utils/AppError.js';

/** Small in-memory limiter (per server process) to slow down password guessing. */
export default function rateLimit({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const key = `${req.ip}:${String(req.body?.email || '').toLowerCase()}`;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + windowMs };
    entry.count += 1;
    hits.set(key, entry);
    if (entry.count > max) return next(new AppError('Too many attempts. Please try again later.', 429));
    return next();
  };
}
