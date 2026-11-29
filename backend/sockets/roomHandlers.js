// Rooms, WebRTC signaling, chat and host controls.
// This file has no framework or database imports: everything it needs is passed in as `services`,
// which keeps the realtime rules easy to test on their own.

const MAX_CHAT_LENGTH = 1000;
const CHAT_LIMIT = { count: 5, windowMs: 3000 };

export class RoomError extends Error {
  constructor(message) {
    super(message);
    this.expose = true;
  }
}

export function createRoomHandlers({ io, services, heartbeatMs = 30000 }) {
  const rooms = new Map(); // code -> Map<socketId, member>
  const endedRooms = new Set(); // codes never become live again
  const queues = new Map(); // serialises attendance changes for one user in one meeting

  function enqueue(key, task) {
    const run = (queues.get(key) || Promise.resolve()).then(task, task);
    const settled = run.catch(() => {});
    queues.set(key, settled);
    settled.then(() => {
      if (queues.get(key) === settled) queues.delete(key);
    });
    return run;
  }

  const publicMember = ({ socketId, userId, name, isHost, audio, video, hand }) => ({
    socketId, userId, name, isHost, audio, video, hand,
  });
  const membersOf = (code) => [...(rooms.get(code)?.values() || [])];
  const memberFor = (socket) => rooms.get(socket.data.room)?.get(socket.id);
  const hasUser = (code, userId) => membersOf(code).some((m) => m.userId === userId);

  /** Removes a socket from its room immediately. Attendance is handled separately. */
  function detach(socket) {
    const code = socket.data.room;
    const member = memberFor(socket);
    if (!member) return null;
    const room = rooms.get(code);
    room.delete(socket.id);
    if (!room.size) rooms.delete(code);
    socket.data.room = undefined;
    socket.leave(code);
    io.to(code).emit('room:peer-left', { socketId: socket.id, name: member.name });
    return { ...member, code };
  }

  function leave(socket) {
    const member = detach(socket);
    if (!member) return Promise.resolve();
    return enqueue(`${member.meetingId}:${member.userId}`, async () => {
      // The same user may already be back on a new socket; then the visit continues.
      if (!hasUser(member.code, member.userId)) await services.closeVisit(member.meetingId, member.userId);
    });
  }

  async function join(socket, payload = {}) {
    if (socket.data.joining) throw new RoomError('Already joining');
    socket.data.joining = true;
    try {
      if (socket.data.room) await leave(socket);
      const { user } = socket.data;
      const { meeting } = await services.loadJoinContext(payload.code, user);

      return await enqueue(`${meeting.id}:${user.id}`, async () => {
        const { code } = meeting;
        const abort = async (message) => {
          if (!hasUser(code, user.id)) await services.closeVisit(meeting.id, user.id);
          throw new RoomError(message);
        };
        await services.openVisit(meeting.id, user);
        try {
          // Check again: the meeting may have ended or the user may have been removed meanwhile.
          await services.loadJoinContext(code, user);
        } catch (error) {
          await services.closeVisit(meeting.id, user.id);
          throw error;
        }

        // No `await` from here to the return, so two joins cannot interleave.
        if (!socket.connected) return abort('Connection closed');
        if (endedRooms.has(code)) return abort('This meeting has already ended');
        const others = membersOf(code).filter((m) => m.userId !== user.id);
        if (others.length >= meeting.maxParticipants) return abort('This meeting is full');

        // One live connection per account: the newest tab or device wins.
        for (const old of membersOf(code).filter((m) => m.userId === user.id)) {
          const oldSocket = io.sockets.sockets.get(old.socketId);
          if (oldSocket) {
            oldSocket.emit('room:replaced');
            detach(oldSocket);
          }
        }

        const member = {
          socketId: socket.id,
          userId: user.id,
          name: user.name,
          isHost: meeting.hostId === user.id,
          meetingId: meeting.id,
          audio: Boolean(payload.media?.audio),
          video: Boolean(payload.media?.video),
          hand: false,
          chatTimes: [],
        };
        if (!rooms.has(code)) rooms.set(code, new Map());
        const existing = membersOf(code).map(publicMember);
        rooms.get(code).set(socket.id, member);
        socket.data.room = code;
        socket.join(code);
        socket.to(code).emit('room:peer-joined', publicMember(member));
        return { self: publicMember(member), participants: existing, meeting };
      });
    } finally {
      socket.data.joining = false;
    }
  }

  function requireMember(socket) {
    const member = memberFor(socket);
    if (!member) throw new RoomError('You are not in a meeting');
    return member;
  }

  function requireHost(socket) {
    const member = requireMember(socket);
    if (!member.isHost) throw new RoomError('Only the host can do that');
    return member;
  }

  function targetOf(socket, socketId) {
    const target = rooms.get(socket.data.room)?.get(socketId);
    if (!target) throw new RoomError('That participant is no longer in the meeting');
    return target;
  }

  function broadcastMember(code, member) {
    io.to(code).emit('room:peer-updated', publicMember(member));
  }

  /** Relays SDP offers/answers and ICE candidates between two members of the same room. */
  function relaySignal(socket, { to, description, candidate, restartRequest } = {}) {
    requireMember(socket);
    targetOf(socket, to);
    const message = { from: socket.id };
    if (description && ['offer', 'answer'].includes(description.type) && typeof description.sdp === 'string') {
      message.description = { type: description.type, sdp: description.sdp };
    } else if (candidate && typeof candidate === 'object') {
      message.candidate = candidate;
    } else if (restartRequest === true) {
      message.restartRequest = true;
    } else {
      throw new RoomError('Invalid signal');
    }
    io.to(to).emit('signal', message);
  }

  async function sendChat(socket, { text } = {}) {
    const member = requireMember(socket);
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) throw new RoomError('Message cannot be empty');
    if (clean.length > MAX_CHAT_LENGTH) throw new RoomError(`Messages are limited to ${MAX_CHAT_LENGTH} characters`);
    const now = Date.now();
    member.chatTimes = member.chatTimes.filter((t) => now - t < CHAT_LIMIT.windowMs);
    if (member.chatTimes.length >= CHAT_LIMIT.count) throw new RoomError('You are sending messages too quickly');
    member.chatTimes.push(now);

    const code = socket.data.room;
    const message = await services.saveMessage(member.meetingId, { id: member.userId, name: member.name }, clean);
    io.to(code).emit('chat:message', message);
    return { message };
  }

  async function removeParticipant(socket, { socketId } = {}) {
    const host = requireHost(socket);
    const target = targetOf(socket, socketId);
    if (target.userId === host.userId) throw new RoomError('You cannot remove yourself');
    const code = socket.data.room;
    await services.markRemoved(target.meetingId, target.userId);
    await enqueue(`${target.meetingId}:${target.userId}`, async () => {
      for (const m of membersOf(code).filter((x) => x.userId === target.userId)) {
        const targetSocket = io.sockets.sockets.get(m.socketId);
        if (targetSocket) {
          targetSocket.emit('room:removed');
          detach(targetSocket);
        }
      }
      await services.closeVisit(target.meetingId, target.userId);
    });
  }

  function endRoom(code) {
    endedRooms.add(code);
    for (const member of membersOf(code)) {
      const memberSocket = io.sockets.sockets.get(member.socketId);
      if (!memberSocket) continue;
      memberSocket.emit('room:ended');
      memberSocket.data.room = undefined;
      memberSocket.leave(code);
    }
    rooms.delete(code);
  }

  function disconnectUser(userId) {
    for (const socket of [...io.sockets.sockets.values()]) {
      if (socket.data.user?.id !== userId) continue;
      socket.emit('account:disabled');
      leave(socket).catch(console.error);
      socket.disconnect(true);
    }
  }

  function register(socket) {
    // Wraps a handler so it always answers the acknowledgement and never throws.
    const on = (event, handler) => {
      socket.on(event, async (payload, ack) => {
        const reply = typeof payload === 'function' ? payload : ack;
        const data = payload && typeof payload === 'object' ? payload : {};
        try {
          const result = await handler(data);
          if (typeof reply === 'function') reply({ ok: true, ...result });
        } catch (error) {
          const safe = error.expose || (error.statusCode && error.statusCode < 500);
          if (!safe) console.error(`Socket event ${event} failed:`, error);
          if (typeof reply === 'function') {
            reply({ ok: false, error: safe ? error.message : 'Something went wrong' });
          }
        }
      });
    };

    on('room:join', (data) => join(socket, data));
    on('room:leave', () => leave(socket));
    on('signal', (data) => relaySignal(socket, data));
    on('chat:send', (data) => sendChat(socket, data));

    on('media:state', ({ audio, video }) => {
      const member = requireMember(socket);
      member.audio = Boolean(audio);
      member.video = Boolean(video);
      broadcastMember(socket.data.room, member);
    });
    on('hand:set', ({ raised }) => {
      const member = requireMember(socket);
      member.hand = Boolean(raised);
      broadcastMember(socket.data.room, member);
    });
    on('host:lower-hand', ({ socketId }) => {
      requireHost(socket);
      const target = targetOf(socket, socketId);
      target.hand = false;
      broadcastMember(socket.data.room, target);
    });
    // Media is peer-to-peer, so "mute" is a command that the participant's app carries out.
    on('host:mute', ({ socketId }) => {
      requireHost(socket);
      io.to(targetOf(socket, socketId).socketId).emit('host:mute');
    });
    on('host:mute-all', () => {
      requireHost(socket);
      socket.to(socket.data.room).emit('host:mute');
    });
    on('host:remove', (data) => removeParticipant(socket, data));
    on('host:end', async () => {
      const host = requireHost(socket);
      const code = socket.data.room;
      await services.finishMeeting(host.meetingId);
      endRoom(code);
    });

    socket.on('disconnect', () => leave(socket).catch(console.error));
  }

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const m of room.values()) {
        Promise.resolve(services.touchVisit(m.meetingId, m.userId)).catch(console.error);
      }
    }
  }, heartbeatMs);
  heartbeat.unref?.();

  return { register, endRoom, disconnectUser, stop: () => clearInterval(heartbeat) };
}
