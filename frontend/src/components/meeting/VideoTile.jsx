import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import { initials } from '../../utils/format.js';

const LABELS = { connecting: 'Connecting…', reconnecting: 'Reconnecting…', failed: 'Connection failed' };

export default function VideoTile({ name, stream, videoOn, audioOn, hand, isLocal, isHost, connection, onRetry }) {
  const videoRef = useRef(null);
  const [blocked, setBlocked] = useState(false);

  const play = useCallback(() => {
    videoRef.current
      ?.play()
      .then(() => setBlocked(false))
      .catch((error) => {
        // Browsers may block audio autoplay until the user clicks.
        if (error.name === 'NotAllowedError') setBlocked(true);
      });
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video.srcObject !== stream) video.srcObject = stream || null;
    if (stream) play();
  }, [stream, play]);

  return (
    <figure className={`tile ${hand ? 'tile-hand' : ''}`} data-name={name}>
      {/* Stays mounted when the camera is off, because it also plays the audio. */}
      <video ref={videoRef} autoPlay playsInline muted={isLocal}
        className={`${videoOn ? '' : 'is-hidden'} ${isLocal ? 'mirrored' : ''}`} />
      {!videoOn && <div className="tile-avatar">{initials(name)}</div>}
      {connection && connection !== 'connected' && (
        <div className="tile-status">
          <span>{LABELS[connection]}</span>
          {connection === 'failed' && <button className="btn btn-primary" onClick={onRetry}>Retry</button>}
        </div>
      )}
      {blocked && <button className="btn btn-primary tile-unblock" onClick={play}>Tap to play audio</button>}
      {hand && <span className="tile-hand-badge"><Icon name="hand" size={16} /> Hand raised</span>}
      <figcaption>
        {!audioOn && <span className="muted-mic" title="Microphone off"><Icon name="micOff" size={14} /></span>}
        {name}{isLocal ? ' (You)' : ''}{isHost ? ' · Host' : ''}
      </figcaption>
    </figure>
  );
}
