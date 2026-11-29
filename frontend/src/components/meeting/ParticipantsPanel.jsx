import Icon from '../Icon.jsx';
import { initials } from '../../utils/format.js';

export default function ParticipantsPanel({ self, peers, isHost, onMute, onMuteAll, onRemove, onLowerHand }) {
  const everyone = [self, ...peers].sort((a, b) => Number(b.hand) - Number(a.hand));
  return (
    <div className="people">
      {isHost && peers.length > 0 && <button className="btn btn-ghost" onClick={onMuteAll}>Mute everyone else</button>}
      <ul>
        {everyone.map((p) => (
          <li key={p.socketId}>
            <span className="avatar">{initials(p.name)}</span>
            <div className="people-name">
              <strong>{p.name}{p.socketId === self.socketId ? ' (You)' : ''}</strong>
              <small className="muted">{p.isHost ? 'Host' : 'Participant'}</small>
            </div>
            {p.hand && <span className="hand-dot" title="Hand raised"><Icon name="hand" size={16} /></span>}
            <Icon name={p.audio ? 'mic' : 'micOff'} size={16} />
            <Icon name={p.video ? 'video' : 'videoOff'} size={16} />
            {isHost && p.socketId !== self.socketId && (
              <div className="people-actions">
                <button className="btn btn-ghost" disabled={!p.audio} onClick={() => onMute(p)}>Mute</button>
                {p.hand && <button className="btn btn-ghost" onClick={() => onLowerHand(p)}>Lower hand</button>}
                <button className="btn btn-danger" onClick={() => onRemove(p)}>Remove</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
