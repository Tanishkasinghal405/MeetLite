import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { extractCode, isMeetingCode } from '../utils/validators.js';
import { formatDateTime } from '../utils/format.js';
import { Alert, Badge, Field, PageHeader } from '../components/ui.jsx';

export default function JoinMeeting() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(params.get('code') || '');
  const [meeting, setMeeting] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const validate = useCallback(async (value) => {
    setMeeting(null);
    setError('');
    const code = extractCode(value);
    if (!isMeetingCode(code)) {
      setError('Enter a 10-letter code such as abc-defg-hjk, or paste the invite link');
      return;
    }
    setBusy(true);
    try {
      setMeeting((await api.meeting(code.split('/').filter(Boolean).pop())).meeting);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  // Invite links arrive as /join?code=...
  useEffect(() => {
    if (params.get('code')) validate(params.get('code'));
  }, [params, validate]);

  return (
    <>
      <PageHeader title="Join a meeting" subtitle="Check the code first, then enter the room." />
      <div className="card narrow">
        <form onSubmit={(e) => { e.preventDefault(); validate(input); }}>
          <Field label="Meeting code or invite link">
            <input value={input} onChange={(e) => { setInput(e.target.value); setMeeting(null); }}
              placeholder="abc-defg-hjk" autoFocus autoCapitalize="off" />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy || !input.trim()}>
            {busy ? 'Checking…' : 'Check code'}
          </button>
        </form>
        <Alert>{error}</Alert>
        {meeting && (
          <div className="details">
            <div className="row between"><h3>{meeting.title}</h3><Badge value={meeting.status} /></div>
            {meeting.description && <p>{meeting.description}</p>}
            <dl>
              <dt>Meeting ID</dt><dd>{meeting.code}</dd>
              <dt>Host</dt><dd>{meeting.host.name}</dd>
              <dt>{meeting.status === 'scheduled' ? 'Scheduled for' : 'Started'}</dt>
              <dd>{formatDateTime(meeting.status === 'scheduled' ? meeting.scheduledAt : meeting.startedAt)}</dd>
              <dt>Capacity</dt><dd>{meeting.maxParticipants} people</dd>
            </dl>
            {meeting.status === 'ended' ? (
              <Alert type="info">This meeting has ended.</Alert>
            ) : meeting.status === 'scheduled' && !meeting.isHost ? (
              <Alert type="info">The host has not started this meeting yet. Check again later.</Alert>
            ) : (
              <button className="btn btn-primary btn-block" onClick={() => navigate(`/room/${meeting.code}`)}>
                Continue to meeting
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
