import 'dotenv/config';

const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}. Copy .env.example to .env.`);
  process.exit(1);
}
for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
  if (process.env[key].length < 32) {
    console.error(`${key} must be at least 32 characters long.`);
    process.exit(1);
  }
}
if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
  console.error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.');
  process.exit(1);
}

const list = (value = '') => value.split(',').map((v) => v.trim()).filter(Boolean);
const clean = (value = '') => value.trim();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrls: list(process.env.CLIENT_URL || 'http://localhost:5173'),
  mongoUri: process.env.MONGODB_URI,
  accessSecret: process.env.JWT_ACCESS_SECRET,
  refreshSecret: process.env.JWT_REFRESH_SECRET,
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,
  stunUrls: list(process.env.STUN_URLS || 'stun:stun.l.google.com:19302'),
  turnUrls: list(process.env.TURN_URLS),
  turnUsername: clean(process.env.TURN_USERNAME),
  turnCredential: clean(process.env.TURN_CREDENTIAL),
};
