import { useCallback, useEffect, useRef, useState } from 'react';
import { MeetingSession } from '../services/webrtc/MeetingSession.js';
import { createMeetingSocket } from '../services/socket.js';
import { api } from '../services/api.js';

const FALLBACK_ICE = [{ urls: 'stun:stun.l.google.com:19302' }];

export function useMeetingRoom(code, media, notify) {
  const [room, setRoom] = useState(null);
  const [joining, setJoining] = useState(false);
  const sessionRef = useRef(null);
  const mounted = useRef(true);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const join = useCallback(async () => {
    if (sessionRef.current || !media) return;
    setJoining(true);
    const iceServers = await api.iceServers().then((d) => d.iceServers).catch(() => FALLBACK_ICE);
    if (!mounted.current || sessionRef.current) return;
    const session = new MeetingSession({
      code,
      media,
      iceServers,
      socket: createMeetingSocket(),
      loadMessages: (c) => api.messages(c).then((d) => d.messages),
      onState: setRoom,
      onNotice: (message) => notifyRef.current(message),
    });
    sessionRef.current = session;
    setRoom(session.state);
    session.start();
  }, [code, media]);

  useEffect(() => {
    mounted.current = true;
    const leave = () => sessionRef.current?.leave();
    window.addEventListener('pagehide', leave);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', leave);
      leave(); // navigating away releases camera, microphone and connections
      sessionRef.current = null;
    };
  }, []);

  return { room, joining, join, session: sessionRef.current };
}
