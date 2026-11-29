import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';

export const signAccessToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role }, env.accessSecret, {
    expiresIn: env.accessTtl,
    algorithm: 'HS256',
  });

export const signRefreshToken = (user) =>
  jwt.sign({ sub: String(user._id), jti: randomUUID() }, env.refreshSecret, {
    expiresIn: `${env.refreshDays}d`,
    algorithm: 'HS256',
  });

export const verifyAccessToken = (token) => jwt.verify(token, env.accessSecret, { algorithms: ['HS256'] });
export const verifyRefreshToken = (token) => jwt.verify(token, env.refreshSecret, { algorithms: ['HS256'] });
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
