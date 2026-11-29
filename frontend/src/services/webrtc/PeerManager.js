/**
 * Native WebRTC mesh: one RTCPeerConnection per remote participant.
 *
 * Negotiation rule that avoids "glare" (both sides offering at once):
 * the participant who has just joined creates the offers; existing participants only answer.
 * The same side also performs ICE restarts.
 *
 * Each connection always has one audio and one video transceiver, so switching devices,
 * or turning the camera on later, only needs replaceTrack() and no renegotiation.
 */
const KINDS = ['audio', 'video'];
const MAX_RESTARTS = 3;
const DISCONNECT_GRACE_MS = 5000;

export class PeerManager {
  constructor({ iceServers, sendSignal, getTracks, onChange }) {
    this.config = { iceServers };
    this.sendSignal = sendSignal; // (socketId, payload) => void
    this.getTracks = getTracks; // () => ({ audio, video })
    this.onChange = onChange;
    this.peers = new Map();
    this.closed = false;
  }

  addPeer(info, { initiate }) {
    if (this.closed || this.peers.has(info.socketId)) return;
    const pc = new RTCPeerConnection(this.config);
    const peer = {
      id: info.socketId,
      info,
      pc,
      initiator: initiate,
      senders: {},
      remoteTracks: {},
      stream: null,
      connection: 'connecting',
      pendingCandidates: [],
      restarts: 0,
      timer: null,
      queue: Promise.resolve(),
    };
    this.peers.set(peer.id, peer);

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && this.isActive(peer)) this.sendSignal(peer.id, { candidate: candidate.toJSON() });
    };
    pc.ontrack = ({ track }) => {
      peer.remoteTracks[track.kind] = track;
      // A new MediaStream object makes the <video> element pick up the new track.
      peer.stream = new MediaStream(Object.values(peer.remoteTracks));
      this.emit();
    };
    pc.onconnectionstatechange = () => this.handleStateChange(peer);

    if (initiate) {
      this.run(peer, async () => {
        const tracks = this.getTracks();
        for (const kind of KINDS) {
          const transceiver = pc.addTransceiver(tracks[kind] || kind, { direction: 'sendrecv' });
          peer.senders[kind] = transceiver.sender;
        }
        await this.makeOffer(peer);
      });
    }
    this.emit();
  }

  isActive(peer) {
    return !this.closed && this.peers.get(peer.id) === peer;
  }

  /** Runs negotiation steps for one peer strictly one after another. */
  run(peer, task) {
    peer.queue = peer.queue
      .then(() => (this.isActive(peer) ? task() : undefined))
      .catch((error) => {
        if (!this.isActive(peer)) return;
        console.error(`WebRTC negotiation with ${peer.info.name} failed`, error);
        peer.connection = 'failed';
        this.emit();
      });
    return peer.queue;
  }

  async makeOffer(peer) {
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    if (this.isActive(peer)) this.sendSignal(peer.id, { description: peer.pc.localDescription.toJSON() });
  }

  handleSignal({ from, description, candidate, restartRequest }) {
    const peer = this.peers.get(from);
    if (!peer) return Promise.resolve(); // late message from someone who already left
    return this.run(peer, async () => {
      const { pc } = peer;
      if (restartRequest) {
        if (peer.initiator) {
          peer.restarts = 0;
          await this.restartIce(peer);
        }
        return;
      }
      if (description) {
        if (description.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(description);
        if (description.type === 'offer') {
          await this.attachLocalTracks(peer);
          await pc.setLocalDescription(await pc.createAnswer());
          if (this.isActive(peer)) this.sendSignal(peer.id, { description: pc.localDescription.toJSON() });
        }
        // ICE candidates that arrived early can be applied now.
        for (const queued of peer.pendingCandidates.splice(0)) await this.addCandidate(peer, queued);
        return;
      }
      if (candidate) {
        if (!pc.remoteDescription) peer.pendingCandidates.push(candidate);
        else await this.addCandidate(peer, candidate);
      }
    });
  }

  async addCandidate(peer, candidate) {
    try {
      await peer.pc.addIceCandidate(candidate);
    } catch (error) {
      console.warn('Ignored an ICE candidate', error);
    }
  }

  async attachLocalTracks(peer) {
    for (const transceiver of peer.pc.getTransceivers()) {
      const { kind } = transceiver.receiver.track;
      if (peer.senders[kind]) continue;
      transceiver.direction = 'sendrecv';
      peer.senders[kind] = transceiver.sender;
      await transceiver.sender.replaceTrack(this.getTracks()[kind] || null);
    }
  }

  /** Call when the local camera or microphone track changes. */
  replaceTrack(kind, track) {
    for (const peer of this.peers.values()) {
      peer.senders[kind]?.replaceTrack(track).catch((error) => console.warn('replaceTrack failed', error));
    }
  }

  handleStateChange(peer) {
    if (!this.isActive(peer)) return;
    const state = peer.pc.connectionState;
    clearTimeout(peer.timer);

    if (state === 'connected') {
      peer.restarts = 0;
      peer.connection = 'connected';
    } else if (state === 'disconnected') {
      // Often recovers on its own, so wait before restarting ICE.
      peer.connection = 'reconnecting';
      peer.timer = setTimeout(() => this.recover(peer), DISCONNECT_GRACE_MS);
    } else if (state === 'failed') {
      const gaveUp = peer.initiator && peer.restarts >= MAX_RESTARTS;
      peer.connection = gaveUp ? 'failed' : 'reconnecting';
      if (!gaveUp) this.recover(peer);
      // The answering side cannot restart by itself; show "failed" if nothing happens.
      if (!peer.initiator) {
        peer.timer = setTimeout(() => {
          peer.connection = 'failed';
          this.emit();
        }, 20000);
      }
    } else if (state === 'connecting' || state === 'new') {
      if (peer.connection !== 'reconnecting') peer.connection = 'connecting';
    }
    this.emit();
  }

  recover(peer) {
    if (!this.isActive(peer) || !peer.initiator || peer.restarts >= MAX_RESTARTS) return;
    peer.restarts += 1;
    this.run(peer, () => this.restartIce(peer));
  }

  async restartIce(peer) {
    if (peer.pc.signalingState !== 'stable') return;
    peer.pc.restartIce();
    await this.makeOffer(peer);
  }

  /** The "Retry" button on a video tile. */
  retry(socketId) {
    const peer = this.peers.get(socketId);
    if (!peer) return;
    peer.connection = 'reconnecting';
    if (peer.initiator) {
      peer.restarts = 0;
      this.run(peer, () => this.restartIce(peer));
    } else {
      this.sendSignal(peer.id, { restartRequest: true });
    }
    this.emit();
  }

  updatePeer(info) {
    const peer = this.peers.get(info.socketId);
    if (!peer) return;
    peer.info = info;
    this.emit();
  }

  removePeer(socketId) {
    const peer = this.peers.get(socketId);
    if (!peer) return;
    this.peers.delete(socketId);
    this.destroy(peer);
    this.emit();
  }

  destroy(peer) {
    clearTimeout(peer.timer);
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
  }

  snapshot() {
    return [...this.peers.values()].map((p) => ({ ...p.info, stream: p.stream, connection: p.connection }));
  }

  emit() {
    if (!this.closed) this.onChange(this.snapshot());
  }

  close() {
    this.closed = true;
    for (const peer of this.peers.values()) this.destroy(peer);
    this.peers.clear();
  }
}
