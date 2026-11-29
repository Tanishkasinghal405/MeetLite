import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useLocalMedia } from '../hooks/useLocalMedia.js';
import { useMeetingRoom } from '../hooks/useMeetingRoom.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { copyText, formatDateTime, inviteLink } from '../utils/format.js';
import VideoTile from '../components/meeting/VideoTile.jsx';
import ControlBar from '../components/meeting/ControlBar.jsx';
import ChatPanel from '../components/meeting/ChatPanel.jsx';
import ParticipantsPanel from '../components/meeting/ParticipantsPanel.jsx';
import { Alert, Logo, Spinner } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const END_MESSAGES = {
  left: ['You left the meeting', 'Your camera and microphone have been released.'],
  ended: ['The meeting has ended', 'The host or an administrator ended it for everyone.'],
  removed: ['You were removed', 'The host removed you from this meeting.'],
  replaced: ['Meeting opened elsewhere', 'Your account joined from another tab or device. Each account can be in the room once.'],
  disabled: ['Account unavailable', 'An administrator disabled this account.'],
  error: ['Could not stay in the meeting', ''],
};

const Screen = ({ title, children }) => (
  <div className="center-screen">
    <Logo to="/dashboard" />
    <div className="card narrow center">
      <h1>{title}</h1>
      {children}
    </div>
  </div>
);

export default function MeetingRoom() {
  const { code } = useParams();
  return <RoomGate key={code} code={code} />;
}

/** Loads the meeting first, so the camera is only requested when the meeting can be joined. */
function RoomGate({ code }) {
  const toast = useToast();
  const [attempt, setAttempt] = useState(0);
  const { data, error, loading, reload } = useAsync(() => api.meeting(code), [code]);
  const meeting = data?.meeting;

  if (loading) return <Spinner label="Loading meeting…" />;
  if (!meeting) {
    return (
      <Screen title="Meeting unavailable">
        <Alert>{error}</Alert>
        <Link className="btn btn-primary" to="/join">Enter another code</Link>
      </Screen>
    );
  }
  if (meeting.status === 'ended') {
    return (
      <Screen title="This meeting has ended">
        <p className="muted">{meeting.title} · {formatDateTime(meeting.endedAt)}</p>
        <Link className="btn btn-primary" to="/dashboard">Back to dashboard</Link>
      </Screen>
    );
  }
  if (meeting.status === 'scheduled') {
    const start = async () => {
      try {
        await api.startMeeting(code);
        reload();
      } catch (err) {
        toast.error(err.message);
      }
    };
    return (
      <Screen title={meeting.title}>
        <p>Scheduled for {formatDateTime(meeting.scheduledAt)}</p>
        {meeting.isHost
          ? <button className="btn btn-primary" onClick={start}>Start meeting</button>
          : <>
              <p className="muted">Waiting for {meeting.host.name} to start.</p>
              <button className="btn btn-primary" onClick={reload}>Check again</button>
            </>}
        <Link to="/dashboard">Back to dashboard</Link>
      </Screen>
    );
  }
  // A new key gives a rejoin completely fresh media and connections.
  return <Room key={attempt} meeting={meeting} onRejoin={() => { setAttempt((n) => n + 1); reload(); }} />;
}

function Room({ meeting, onRejoin }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { media, state: mediaState } = useLocalMedia();
  const { room, joining, join, session } = useMeetingRoom(meeting.code, media, toast.info);

  if (!mediaState) return <Spinner label="Preparing devices…" />;
  if (!room) {
    return <Lobby meeting={meeting} user={user} media={media} state={mediaState} joining={joining} onJoin={join} />;
  }

  if (END_MESSAGES[room.status]) {
    const [title, text] = END_MESSAGES[room.status];
    return (
      <Screen title={title}>
        {room.status === 'error' ? <Alert>{room.error}</Alert> : <p className="muted">{text}</p>}
        <div className="row wrap center-row">
          {['left', 'error', 'replaced'].includes(room.status) && (
            <button className="btn btn-ghost" onClick={onRejoin}>Rejoin</button>
          )}
          {meeting.isHost && <Link className="btn btn-ghost" to={`/reports/${meeting.code}`}>Attendance report</Link>}
          <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>Dashboard</button>
        </div>
      </Screen>
    );
  }
  return <LiveRoom meeting={meeting} room={room} media={media} mediaState={mediaState} session={session} />;
}

function MediaWarning({ state, onRetry }) {
  if (!state.error) return null;
  return (
    <div className="alert alert-warning" role="alert">
      <span>{state.error}</span>
      <button className="btn btn-ghost" disabled={state.busy} onClick={onRetry}>Try again</button>
    </div>
  );
}

function Lobby({ meeting, user, media, state, joining, onJoin }) {
  return (
    <div className="lobby">
      <Logo to="/dashboard" />
      <div className="lobby-grid">
        <div>
          <div className="lobby-preview">
            <VideoTile name={user.name} stream={state.previewStream} videoOn={state.videoOn} audioOn={state.audioOn} isLocal />
          </div>
          <div className="row center-row">
            <button className="btn btn-ghost" disabled={state.busy} onClick={() => media.toggleAudio()}>
              <Icon name={state.audioOn ? 'mic' : 'micOff'} /> {state.audioOn ? 'Mute' : 'Unmute'}
            </button>
            <button className="btn btn-ghost" disabled={state.busy} onClick={() => media.toggleVideo()}>
              <Icon name={state.videoOn ? 'video' : 'videoOff'} /> {state.videoOn ? 'Stop video' : 'Start video'}
            </button>
          </div>
        </div>
        <div className="card">
          <h1>{meeting.title}</h1>
          <p className="muted">Hosted by {meeting.host.name} · {meeting.code}</p>
          {state.busy && <p>Waiting for camera and microphone permission…</p>}
          <MediaWarning state={state} onRetry={() => media.start()} />
          {!state.hasAudioTrack && !state.videoOn && !state.busy && (
            <p className="muted">You can still join to watch, listen and chat.</p>
          )}
          <button className="btn btn-primary btn-lg btn-block" onClick={onJoin} disabled={joining}>
            {joining ? 'Joining…' : 'Join now'}
          </button>
          <Link to="/dashboard">Cancel</Link>
        </div>
      </div>
    </div>
  );
}

function LiveRoom({ meeting, room, media, mediaState, session }) {
  const toast = useToast();
  const [panel, setPanel] = useState(() => (window.innerWidth > 1000 ? 'chat' : null));
  const [seen, setSeen] = useState(0);
  const connected = room.status === 'joined';
  const { self, peers, messages } = room;
  const count = connected ? peers.length + 1 : 0;

  useEffect(() => {
    if (panel === 'chat') setSeen(room.incoming);
  }, [panel, room.incoming]);

  const act = async (event, payload, success) => {
    try {
      await session.request(event, payload);
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    }
  };

  const copy = async () =>
    (await copyText(inviteLink(meeting.code))) ? toast.success('Invite link copied') : toast.info(`Code: ${meeting.code}`);

  return (
    <div className="room">
      <header className="room-header">
        <div>
          <strong>{meeting.title}</strong>
          <button className="code-chip dark" onClick={copy}>{meeting.code} <Icon name="copy" size={14} /></button>
        </div>
        <span className="live-count" data-testid="participant-count">
          <Icon name="users" size={16} /> {count} {count === 1 ? 'participant' : 'participants'}
        </span>
      </header>

      {!connected && (
        <div className="banner" role="status">
          {room.status === 'connecting' ? 'Connecting to the meeting…' : room.error || 'Connection lost. Reconnecting…'}
        </div>
      )}
      <MediaWarning state={mediaState} onRetry={() => media.start()} />

      <div className="room-body">
        <main className="video-grid" data-count={Math.min(peers.length + 1, 9)}>
          <VideoTile name={self?.name || 'You'} stream={mediaState.previewStream} videoOn={mediaState.videoOn}
            audioOn={mediaState.audioOn} hand={self?.hand} isHost={self?.isHost} isLocal />
          {peers.map((p) => (
            <VideoTile key={p.socketId} name={p.name} stream={p.stream} videoOn={p.video && Boolean(p.stream)}
              audioOn={p.audio} hand={p.hand} isHost={p.isHost} connection={p.connection}
              onRetry={() => session.retryPeer(p.socketId)} />
          ))}
        </main>

        {panel && (
          <aside className="side-panel">
            <div className="row between side-head">
              <h2>{panel === 'chat' ? 'Meeting chat' : `People (${count})`}</h2>
              <button className="icon-btn" onClick={() => setPanel(null)} aria-label="Close panel"><Icon name="close" /></button>
            </div>
            {panel === 'chat' ? (
              <ChatPanel messages={messages} selfId={self?.userId} connected={connected}
                onSend={(text) => act('chat:send', { text })} />
            ) : self && (
              <ParticipantsPanel self={{ ...self, audio: mediaState.audioOn, video: mediaState.videoOn }} peers={peers}
                isHost={self.isHost}
                onMute={(p) => act('host:mute', { socketId: p.socketId }, `Muted ${p.name}`)}
                onMuteAll={() => act('host:mute-all', {}, 'Everyone else was muted')}
                onLowerHand={(p) => act('host:lower-hand', { socketId: p.socketId })}
                onRemove={(p) => window.confirm(`Remove ${p.name}? They will not be able to rejoin.`) &&
                  act('host:remove', { socketId: p.socketId }, `${p.name} was removed`)} />
            )}
          </aside>
        )}
      </div>

      <ControlBar media={mediaState} hand={self?.hand} panel={panel} count={count}
        unread={panel === 'chat' ? 0 : room.incoming - seen}
        isHost={self?.isHost} connected={connected}
        onMic={() => media.toggleAudio()} onCamera={() => media.toggleVideo()}
        onHand={() => act('hand:set', { raised: !self?.hand })}
        onPanel={(name) => setPanel((current) => (current === name ? null : name))}
        onLeave={() => session.leave()}
        onEnd={() => window.confirm('End the meeting for everyone?') && act('host:end', {})} />
    </div>
  );
}
