import { env } from './config/env.js';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { initSockets } from './sockets/index.js';
import { closeStaleVisits } from './utils/attendanceService.js';

const app = express();
app.disable('x-powered-by');
// Trust exactly one reverse proxy in production so req.ip is the client address.
if (env.nodeEnv === 'production') app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  next();
});
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.use(cookieParser());
app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

const server = http.createServer(app);

try {
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init())); // build indexes
  const closed = await closeStaleVisits(2 * 60 * 1000);
  if (closed) console.log(`Closed ${closed} stale attendance record(s)`);

  app.locals.realtime = initSockets(server);
  server.listen(env.port, () => console.log(`MeetLite API running on http://localhost:${env.port}`));
} catch (error) {
  console.error('Failed to start server:', error.message);
  process.exit(1);
}

async function shutdown() {
  app.locals.realtime?.stop();
  server.close();
  await closeStaleVisits(0).catch(() => {});
  await mongoose.disconnect();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
