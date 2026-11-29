import { Server } from 'socket.io';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { createRoomHandlers } from './roomHandlers.js';
import { roomServices } from './services.js';

export function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrls, credentials: true },
    maxHttpBufferSize: 100 * 1024, // plenty for SDP, too small for abuse
  });

  io.use(async (socket, next) => {
    try {
      const payload = verifyAccessToken(socket.handshake.auth?.token);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) throw new Error('inactive');
      socket.data.user = { id: String(user._id), name: user.name, role: user.role };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  const handlers = createRoomHandlers({ io, services: roomServices });
  io.on('connection', handlers.register);
  return handlers;
}
