import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { copyText, formatDateTime, inviteLink } from '../utils/format.js';
import { Badge } from './ui.jsx';
import Icon from './Icon.jsx';

export default function MeetingCard({ meeting, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const hostControls = meeting.isHost && user.role === 'host';

  const act = async (action, successMessage) => {
    setBusy(true);
    try {
      await action();
      if (successMessage) toast.success(successMessage);
      onChanged?.();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    act(async () => {
      await api.startMeeting(meeting.code);
      navigate(`/room/${meeting.code}`);
    });

  const copy = async () => {
    if (await copyText(inviteLink(meeting.code))) toast.success('Invite link copied');
    else toast.info(`Share this code: ${meeting.code}`);
  };

  const when =
    meeting.status === 'scheduled'
      ? `Scheduled for ${formatDateTime(meeting.scheduledAt)}`
      : meeting.status === 'live'
        ? `Started ${formatDateTime(meeting.startedAt)}`
        : `Ended ${formatDateTime(meeting.endedAt)}`;

  return (
    <article className="card meeting-card">
      <div className="row between">
        <Badge value={meeting.status} />
        <small className="muted">{meeting.isHost ? 'You are the host' : `Host: ${meeting.host.name}`}</small>
      </div>
      <h3>{meeting.title}</h3>
      {meeting.description && <p className="muted clamp">{meeting.description}</p>}
      <p className="muted"><Icon name="clock" size={15} /> {when}</p>
      <button className="code-chip" onClick={copy} title="Copy invite link">
        {meeting.code} <Icon name="copy" size={15} />
      </button>
      <div className="row wrap card-actions">
        {meeting.status === 'live' && <Link className="btn btn-primary" to={`/room/${meeting.code}`}>Join</Link>}
        {meeting.status === 'scheduled' && hostControls && (
          <button className="btn btn-primary" disabled={busy} onClick={start}>Start</button>
        )}
        {meeting.status === 'scheduled' && !meeting.isHost && <span className="muted">Waiting for host</span>}
        {meeting.status === 'scheduled' && hostControls && (
          <button className="btn btn-ghost" disabled={busy}
            onClick={() => window.confirm('Cancel this meeting?') && act(() => api.cancelMeeting(meeting.code), 'Meeting cancelled')}>
            Cancel
          </button>
        )}
        {meeting.status === 'live' && hostControls && (
          <button className="btn btn-danger" disabled={busy}
            onClick={() => window.confirm('End this meeting for everyone?') && act(() => api.endMeeting(meeting.code), 'Meeting ended')}>
            End
          </button>
        )}
        {meeting.status !== 'scheduled' && (meeting.isHost || user.role === 'admin') && user.role !== 'participant' && (
          <Link className="btn btn-ghost" to={`/reports/${meeting.code}`}>Attendance</Link>
        )}
      </div>
    </article>
  );
}
