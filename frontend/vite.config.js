import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.BACKEND_URL || 'http://localhost:5000';
  // The browser talks to one origin. This keeps the refresh cookie first-party and lets a
  // single HTTPS tunnel serve the app, the API and Socket.IO to other devices.
  const server = {
    port: 5173,
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app'],
    proxy: {
      '/api': { target },
      '/socket.io': { target, ws: true },
    },
  };
  return { plugins: [react()], server, preview: server };
});
