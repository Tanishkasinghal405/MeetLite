/** Owns the local camera and microphone. */
const CONSTRAINTS = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  // Modest resolution: in a mesh call every participant uploads one copy per peer.
  video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' },
};

export function describeMediaError(error, device = 'camera and microphone') {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `Permission to use your ${device} was denied. Click the camera icon or lock in your browser's address bar, choose "Allow", then press "Try again".`;
    case 'NotFoundError':
      return `No ${device} was found. Connect a device, then press "Try again".`;
    case 'NotReadableError':
    case 'AbortError':
      return `Your ${device} could not be started. Another app may be using it. Close it, then press "Try again".`;
    case 'InsecureContextError':
      return 'Camera and microphone only work on https:// pages or on http://localhost. See "Testing on two devices" in the README.';
    default:
      return `Could not access your ${device}.`;
  }
}

export class LocalMedia {
  constructor() {
    this.tracks = { audio: null, video: null };
    this.errors = { audio: null, video: null };
    this.listeners = new Set();
    this.disposed = false;
    this.queue = Promise.resolve();
    this.state = this.build();
  }

  build() {
    const { audio, video } = this.tracks;
    const problems = [...new Set([this.errors.audio, this.errors.video].filter(Boolean))];
    return {
      audioOn: Boolean(audio?.enabled),
      videoOn: Boolean(video),
      hasAudioTrack: Boolean(audio),
      // The preview only needs video; local audio is never played back (that would echo).
      previewStream: video ? new MediaStream([video]) : null,
      error: problems.join(' '),
      busy: this.busy || false,
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(changedKind) {
    if (this.disposed) return;
    const previousPreview = this.state.previewStream;
    this.state = this.build();
    // Keep the same preview object unless the camera track itself changed.
    if (previousPreview && previousPreview.getVideoTracks()[0] === this.tracks.video) {
      this.state.previewStream = previousPreview;
    }
    this.listeners.forEach((listener) => listener(this.state, changedKind));
  }

  getTracks = () => ({ ...this.tracks });

  /** Device changes run one at a time so fast double-clicks cannot leave a camera running. */
  run(task) {
    this.queue = this.queue.then(async () => {
      if (this.disposed) return;
      this.busy = true;
      this.emit();
      try {
        await task();
      } catch (error) {
        console.error('Media device error', error); // keep the queue usable
      } finally {
        this.busy = false;
        this.emit();
      }
    });
    return this.queue;
  }

  async request(constraints) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(new Error('insecure'), { name: 'InsecureContextError' });
    }
    return navigator.mediaDevices.getUserMedia(constraints);
  }

  adopt(track) {
    if (this.disposed) {
      track.stop(); // permission was granted after the user had already left
      return;
    }
    const { kind } = track;
    this.tracks[kind] = track;
    this.errors[kind] = null;
    track.onended = () => {
      // Fired when a device is unplugged or permission is revoked.
      if (this.tracks[kind] !== track) return;
      this.tracks[kind] = null;
      this.errors[kind] = `Your ${kind === 'audio' ? 'microphone' : 'camera'} was disconnected.`;
      this.emit(kind);
    };
    this.emit(kind);
  }

  async acquire(kind) {
    try {
      const stream = await this.request({ [kind]: CONSTRAINTS[kind] });
      stream.getTracks().forEach((track) => this.adopt(track));
    } catch (error) {
      this.errors[kind] = describeMediaError(error, kind === 'audio' ? 'microphone' : 'camera');
      this.emit();
    }
  }

  /** Requests whatever is missing. Falls back to one device if both together are refused. */
  start() {
    return this.run(async () => {
      const missing = ['audio', 'video'].filter((kind) => !this.tracks[kind]);
      if (missing.length === 2) {
        try {
          const stream = await this.request(CONSTRAINTS);
          stream.getTracks().forEach((track) => this.adopt(track));
          return;
        } catch (error) {
          if (error.name === 'InsecureContextError') {
            this.errors.audio = this.errors.video = describeMediaError(error);
            return;
          }
        }
      }
      for (const kind of missing) await this.acquire(kind);
    });
  }

  setAudioEnabled(enabled) {
    const track = this.tracks.audio;
    if (!track || track.enabled === enabled) return;
    track.enabled = enabled;
    this.emit('audio');
  }

  toggleAudio() {
    return this.run(async () => {
      if (!this.tracks.audio) await this.acquire('audio');
      else this.setAudioEnabled(!this.tracks.audio.enabled);
    });
  }

  /** Turning the camera off stops the track, so the camera light really goes out. */
  toggleVideo() {
    return this.run(async () => {
      const track = this.tracks.video;
      if (!track) return this.acquire('video');
      this.tracks.video = null;
      this.emit('video'); // peers stop sending before the track is stopped
      track.onended = null;
      track.stop();
    });
  }

  dispose() {
    this.disposed = true;
    for (const kind of ['audio', 'video']) {
      const track = this.tracks[kind];
      if (track) {
        track.onended = null;
        track.stop();
      }
      this.tracks[kind] = null;
    }
    this.listeners.clear();
  }
}
