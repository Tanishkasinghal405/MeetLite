import { io } from 'socket.io-client';
import { getValidToken } from './api.js';

/** A new socket per meeting visit. Falls back to the backend URL in production. */
export function createMeetingSocket() {
  const url = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || 'https://meetlite-backend-odoo.onrender.com';
  return io(url, {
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
