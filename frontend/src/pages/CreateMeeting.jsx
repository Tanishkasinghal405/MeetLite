import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { copyText, formatDateTime, inviteLink, toLocalInput } from '../utils/format.js';
import { Alert, Field, PageHeader } from '../components/ui.jsx';

const blank = () => ({
  title: '',
  description: '',
  scheduledAt: toLocalInput(new Date(Date.now() + 60 * 60 * 1000)),
  maxParticipants: 6,
});

export default function CreateMeeting() {
  const [params] = useSearchParams();
  const toast = useToast();
  const [type, setType] = useState(params.get('type') === 'scheduled' ? 'scheduled' : 'instant');
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.title.trim().length < 3) return setError('Title must be at least 3 characters');
    const when = new Date(form.scheduledAt);
    if (type === 'scheduled' && !(when.getTime() > Date.now())) return setError('Choose a time in the future');
    setBusy(true);
    try {
      const { meeting } = await api.createMeeting({
        type,
        title: form.title,
        description: form.description,
        maxParticipants: Number(form.maxParticipants),
        scheduledAt: type === 'scheduled' ? when.toISOString() : undefined,
      });
      setCreated(meeting);
      toast.success(type === 'scheduled' ? 'Meeting scheduled' : 'Meeting is live');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text) =>
    (await copyText(text)) ? toast.success('Copied') : toast.error('Copy failed. Select the text and copy it.');

  if (created) {
    return (
      <>
        <PageHeader title="Your meeting is ready" subtitle={created.title} />
        <div className="card narrow center">
          <p className="muted">Meeting ID</p>
          <div className="big-code">{created.code}</div>
          {created.status === 'scheduled' && <p>Scheduled for {formatDateTime(created.scheduledAt)}</p>}
          <input readOnly value={inviteLink(created.code)} aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <div className="row wrap center-row">
            <button className="btn btn-ghost" onClick={() => copy(created.code)}>Copy code</button>
            <button className="btn btn-ghost" onClick={() => copy(inviteLink(created.code))}>Copy invite link</button>
            {created.status === 'live'
              ? <Link className="btn btn-primary" to={`/room/${created.code}`}>Enter meeting</Link>
              : <Link className="btn btn-primary" to="/dashboard">Go to dashboard</Link>}
          </div>
          <button className="link-btn" onClick={() => { setCreated(null); setForm(blank()); }}>Create another</button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Create a meeting" subtitle="A unique meeting code is generated for you." />
      <form className="card narrow" onSubmit={submit} noValidate>
        <div className="tabs">
          {[['instant', 'Instant'], ['scheduled', 'Schedule']].map(([value, label]) => (
            <button type="button" key={value} className={type === value ? 'active' : ''} onClick={() => setType(value)}>
              {label}
            </button>
          ))}
        </div>
        <Alert>{error}</Alert>
        <Field label="Title">
          <input name="title" maxLength={100} value={form.title} onChange={change} placeholder="Weekly project review" />
        </Field>
        <Field label="Description (optional)">
          <textarea name="description" maxLength={500} rows={3} value={form.description} onChange={change} />
        </Field>
        {type === 'scheduled' && (
          <Field label="Date and time">
            <input type="datetime-local" name="scheduledAt" min={toLocalInput(new Date())} value={form.scheduledAt} onChange={change} />
          </Field>
        )}
        <Field label="Maximum participants (including you)">
          <select name="maxParticipants" value={form.maxParticipants} onChange={change}>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <p className="muted">Calls are peer-to-peer. For smooth video, 4–6 people is a sensible size.</p>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating…' : type === 'scheduled' ? 'Schedule meeting' : 'Create meeting now'}
        </button>
      </form>
    </>
  );
}
