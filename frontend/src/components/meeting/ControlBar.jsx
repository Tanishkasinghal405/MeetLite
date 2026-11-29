import Icon from '../Icon.jsx';

function Control({ icon, label, active, off, badge, danger, ...props }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={`control ${active ? 'is-active' : ''} ${off ? 'is-off' : ''} ${danger ? 'is-danger' : ''}`} {...props}>
      <Icon name={icon} />
      <span>{label}</span>
      {badge > 0 && <em>{badge > 9 ? '9+' : badge}</em>}
    </button>
  );
}

export default function ControlBar({ media, hand, panel, unread, count, isHost, connected,
  onMic, onCamera, onHand, onPanel, onLeave, onEnd }) {
  return (
    <footer className="control-bar">
      <Control icon={media.audioOn ? 'mic' : 'micOff'} label={media.audioOn ? 'Mute' : 'Unmute'}
        off={!media.audioOn} disabled={media.busy} onClick={onMic} />
      <Control icon={media.videoOn ? 'video' : 'videoOff'} label={media.videoOn ? 'Stop video' : 'Start video'}
        off={!media.videoOn} disabled={media.busy} onClick={onCamera} />
      <Control icon="hand" label={hand ? 'Lower hand' : 'Raise hand'} active={hand} disabled={!connected} onClick={onHand} />
      <Control icon="users" label="People" badge={count} active={panel === 'people'} onClick={() => onPanel('people')} />
      <Control icon="chat" label="Chat" badge={unread} active={panel === 'chat'} onClick={() => onPanel('chat')} />
      <Control icon="phone" label="Leave" danger onClick={onLeave} />
      {isHost && <button className="btn btn-danger" disabled={!connected} onClick={onEnd}>End meeting</button>}
    </footer>
  );
}
