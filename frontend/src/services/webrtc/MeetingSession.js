/** Joins one meeting: connects Socket.IO signaling, WebRTC peers, chat and host events. */
import { PeerManager } from './PeerManager.js';

const FINISHED = ['left', 'ended', 'removed', 'replaced', 'disabled', 'error'];

export class MeetingSession {
  constructor({ code, socket, media, iceServers, loadMessages, onState, onNotice }) {
    Object.assign(this, { code, socket, media, iceServers, loadMessages, onState, onNotice });
    this.manager = null;
    this.authRetries = 0;
    this.retryTimer = null;
    this.state = { status: 'connecting', error: '', self: null, meeting: null, peers: [], messages: [], incoming: 0 };
  }

  update(patch) {
    this.state = { ...this.state, ...patch };
    this.onState(this.state);
  }

  isFinished() {
    return FINISHED.includes(this.state.status);
  }

  start() {
    const { socket } = this;
    this.unsubscribeMedia = this.media.subscribe((mediaState, changedKind) => {
      if (!changedKind) return;
      this.manager?.replaceTrack(changedKind, this.media.getTracks()[changedKind]);
      if (this.state.status === 'joined') {
        socket.emit('media:state', { audio: mediaState.audioOn, video: mediaState.videoOn });
      }
    });

    this.handlers = {
      connect: () => this.join(),
      disconnect: (reason) => {
        if (this.isFinished()) return;
        // The server forgets this socket, so rebuild every peer connection after reconnecting.
        this.closePeers();
        this.update({ status: 'reconnecting', peers: [] });
        if (reason === 'io server disconnect') this.scheduleReconnect();
      },
      connect_error: (error) => {
        if (this.isFinished()) return;
        this.update({ status: 'reconnecting', error: 'Cannot reach the meeting server. Retrying…' });
        // socket.active is false when the server refused the handshake; no automatic retry then.
        if (!socket.active) {
          this.authRetries += 1;
          if (this.authRetries > 3) {
            this.finish('error', error.message === 'unauthorized' ? 'Your session expired. Please log in again.' : error.message);
          } else this.scheduleReconnect();
        }
      },
      'room:peer-joined': (info) => {
        this.manager?.addPeer(info, { initiate: false });
        this.onNotice(`${info.name} joined`);
      },
      'room:peer-left': ({ socketId, name }) => {
        this.manager?.removePeer(socketId);
        this.onNotice(`${name} left`);
      },
      'room:peer-updated': (info) => {
        if (info.socketId === this.state.self?.socketId) this.update({ self: info });
        else this.manager?.updatePeer(info);
      },
      signal: (message) => this.manager?.handleSignal(message),
      'chat:message': (message) => {
        this.addMessages([message]);
        // Counts new messages from others (not history), for the unread badge.
        if (message.senderId !== this.state.self?.userId) this.update({ incoming: this.state.incoming + 1 });
      },
      'host:mute': () => {
        this.media.setAudioEnabled(false);
        this.onNotice('The host muted your microphone');
      },
      'room:ended': () => this.finish('ended'),
      'room:removed': () => this.finish('removed'),
      'room:replaced': () => this.finish('replaced'),
      'account:disabled': () => this.finish('disabled'),
    };
    for (const [event, handler] of Object.entries(this.handlers)) socket.on(event, handler);
    socket.connect();
  }

  scheduleReconnect() {
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      if (!this.isFinished()) this.socket.connect();
    }, 1500);
  }

  join() {
    const { audioOn, videoOn } = this.media.state;
    this.socket
      .timeout(15000)
      .emit('room:join', { code: this.code, media: { audio: audioOn, video: videoOn } }, (timeoutError, reply) => {
        if (this.isFinished()) return;
        if (timeoutError) {
          this.socket.disconnect();
          this.update({ status: 'reconnecting' });
          this.scheduleReconnect();
          return;
        }
        if (!reply.ok) {
          this.finish('error', reply.error);
          return;
        }
        this.authRetries = 0;
        this.closePeers();
        this.manager = new PeerManager({
          iceServers: this.iceServers,
          getTracks: this.media.getTracks,
          sendSignal: (to, payload) => this.socket.emit('signal', { to, ...payload }),
          onChange: (peers) => this.update({ peers }),
        });
        this.update({ status: 'joined', error: '', self: reply.self, meeting: reply.meeting, peers: [] });
        // As the newcomer, we send an offer to everyone already in the room.
        for (const info of reply.participants) this.manager.addPeer(info, { initiate: true });
        // Devices may have changed while the request was in flight.
        const now = this.media.state;
        if (now.audioOn !== audioOn || now.videoOn !== videoOn) {
          this.socket.emit('media:state', { audio: now.audioOn, video: now.videoOn });
        }
        this.loadMessages(this.code)
          .then((history) => this.addMessages(history))
          .catch(() => this.onNotice('Could not load earlier chat messages'));
      });
  }

  addMessages(incoming) {
    const byId = new Map(this.state.messages.map((m) => [m.id, m]));
    incoming.forEach((m) => byId.set(m.id, m));
    this.update({
      messages: [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
    });
  }

  /** Emits an event and resolves with the server's reply, or rejects with its error. */
  request(event, payload = {}) {
    return new Promise((resolve, reject) => {
      if (this.state.status !== 'joined') {
        reject(new Error('Not connected to the meeting'));
        return;
      }
      this.socket.timeout(10000).emit(event, payload, (timeoutError, reply) => {
        // Ending a meeting closes the connection before the reply arrives; that is success.
        if (this.isFinished()) resolve({ ok: true });
        else if (timeoutError) reject(new Error('The server did not respond'));
        else if (!reply.ok) reject(new Error(reply.error));
        else resolve(reply);
      });
    });
  }

  retryPeer(socketId) {
    this.manager?.retry(socketId);
  }

  closePeers() {
    this.manager?.close();
    this.manager = null;
  }

  /** Releases every resource: peer connections, socket, camera and microphone. */
  finish(status, error = '') {
    if (this.isFinished()) return;
    clearTimeout(this.retryTimer);
    this.closePeers();
    this.unsubscribeMedia?.();
    for (const [event, handler] of Object.entries(this.handlers || {})) this.socket.off(event, handler);
    this.socket.disconnect();
    this.media.dispose();
    this.update({ status, error, peers: [] });
  }

  leave() {
    if (this.isFinished()) return;
    if (this.socket.connected) this.socket.emit('room:leave');
    this.finish('left');
  }
}
