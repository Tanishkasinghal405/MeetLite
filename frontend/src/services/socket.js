import { io } from 'socket.io-client';
import { getValidToken } from './api.js';

/** A new socket per meeting visit. The URL is omitted so it uses the page origin (Vite proxy). */
export function createMeetingSocket() {
  return io(import.meta.env.VITE_SOCKET_URL || undefined, {
    autoConnect: false,
    forceNew: true,
    reconnectionDelayMax: 5000,
    // Called before every connection attempt, so reconnects get a fresh access token.
    auth: (callback) => {
      getValidToken()
        .then((token) => callback({ token }))
        .catch(() => callback({}));
    },
  });
}
