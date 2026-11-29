import { env } from '../config/env.js';

/**
 * ICE servers for RTCPeerConnection. STUN discovers a public address; TURN relays media when a
 * direct path is impossible. TURN credentials reach signed-in browsers, as WebRTC requires.
 */
export const iceServers = (req, res) => {
  const servers = [{ urls: env.stunUrls }];
  if (env.turnUrls.length) {
    servers.push({ urls: env.turnUrls, username: env.turnUsername, credential: env.turnCredential });
  }
  res.json({ success: true, iceServers: servers });
};
