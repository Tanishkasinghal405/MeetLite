// Run with `npm test`. Needs no database and no installed packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomHandlers } from './roomHandlers.js';

function setup({ maxParticipants = 6 } = {}) {
  const sockets = new Map();
  const channels = new Map();
  const send = (target, event, data, except) => {
    const ids = sockets.has(target) ? [target] : [...(channels.get(target) || [])];
    ids.filter((id) => id !== except).forEach((id) => sockets.get(id)?.received.push({ event, data }));
  };
  const io = { sockets: { sockets }, to: (t) => ({ emit: (e, d) => send(t, e, d) }) };
  const open = new Set();
  const removed = new Set();
  const services = {
    loadJoinContext: async (code, user) => {
      if (removed.has(user.id)) throw Object.assign(new Error('removed'), { statusCode: 403 });
      return { meeting: { id: `m-${code}`, code, hostId: 'host', maxParticipants } };
    },
    openVisit: async (meetingId, user) => open.add(user.id),
    closeVisit: async (meetingId, userId) => open.delete(userId),
    touchVisit: async () => {},
    saveMessage: async (meetingId, sender, text) => ({ id: '1', senderId: sender.id, text }),
    markRemoved: async (meetingId, userId) => removed.add(userId),
    finishMeeting: async () => open.clear(),
  };
  const handlers = createRoomHandlers({ io, services });
  let n = 0;

  function connect(userId) {
    const id = `s${(n += 1)}`;
    const listeners = {};
    const socket = {
      id,
      connected: true,
      received: [],
      data: { user: { id: userId, name: userId } },
      on: (event, fn) => (listeners[event] = fn),
      emit: (event, data) => socket.received.push({ event, data }),
      join: (room) => channels.set(room, (channels.get(room) || new Set()).add(id)),
      leave: (room) => channels.get(room)?.delete(id),
      to: (room) => ({ emit: (e, d) => send(room, e, d, id) }),
      disconnect: () => {
        socket.connected = false;
        listeners.disconnect?.();
        sockets.delete(id);
      },
      call: (event, payload = {}) => new Promise((resolve) => listeners[event](payload, resolve)),
      got: (event) => socket.received.filter((m) => m.event === event),
    };
    sockets.set(id, socket);
    handlers.register(socket);
    return socket;
  }
  const joinAs = async (userId, code = 'a') => {
    const socket = connect(userId);
    socket.reply = await socket.call('room:join', { code });
    return socket;
  };
  return { handlers, joinAs, open, services };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('newcomer receives the existing members and others are told', async (t) => {
  const { handlers, joinAs } = setup();
  t.after(handlers.stop);
  const host = await joinAs('host');
  const guest = await joinAs('guest');
  assert.equal(guest.reply.participants[0].socketId, host.id);
  assert.equal(host.got('room:peer-joined')[0].data.userId, 'guest');
});

test('signals cannot cross rooms', async (t) => {
  const { handlers, joinAs } = setup();
  t.after(handlers.stop);
  const one = await joinAs('host', 'a');
  const two = await joinAs('guest', 'b');
  const reply = await two.call('signal', { to: one.id, description: { type: 'offer', sdp: 'x' } });
  assert.equal(reply.ok, false);
  assert.equal(one.got('signal').length, 0);
});

test('only the host can mute, remove or end', async (t) => {
  const { handlers, joinAs } = setup();
  t.after(handlers.stop);
  const host = await joinAs('host');
  const guest = await joinAs('guest');
  for (const event of ['host:mute', 'host:remove', 'host:end', 'host:mute-all']) {
    assert.equal((await guest.call(event, { socketId: host.id })).ok, false, event);
  }
});

test('capacity is enforced, even for simultaneous joins', async (t) => {
  const { handlers, joinAs, open } = setup({ maxParticipants: 2 });
  t.after(handlers.stop);
  await joinAs('host');
  const results = await Promise.all([joinAs('b'), joinAs('c')]);
  assert.equal(results.filter((s) => s.reply.ok).length, 1);
  assert.equal(open.size, 2);
});

test('removed users are closed out and cannot rejoin', async (t) => {
  const { handlers, joinAs, open } = setup();
  t.after(handlers.stop);
  const host = await joinAs('host');
  const guest = await joinAs('guest');
  assert.equal((await host.call('host:remove', { socketId: guest.id })).ok, true);
  assert.equal(guest.got('room:removed').length, 1);
  assert.equal(open.has('guest'), false);
  assert.equal((await joinAs('guest')).reply.ok, false);
});

test('a second tab replaces the first without ending the attendance visit', async (t) => {
  const { handlers, joinAs, open } = setup();
  t.after(handlers.stop);
  const first = await joinAs('guest');
  const second = await joinAs('guest');
  assert.equal(first.got('room:replaced').length, 1);
  first.disconnect();
  await settle();
  assert.equal(open.has('guest'), true);
  second.disconnect();
  await settle();
  assert.equal(open.has('guest'), false);
});

test('chat is validated and rate limited', async (t) => {
  const { handlers, joinAs } = setup();
  t.after(handlers.stop);
  const guest = await joinAs('guest');
  assert.equal((await guest.call('chat:send', { text: '   ' })).ok, false);
  assert.equal((await guest.call('chat:send', { text: 'x'.repeat(1001) })).ok, false);
  const replies = [];
  for (let i = 0; i < 6; i += 1) replies.push(await guest.call('chat:send', { text: `hi ${i}` }));
  assert.deepEqual(replies.map((r) => r.ok), [true, true, true, true, true, false]);
});
