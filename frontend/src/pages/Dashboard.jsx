import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import MeetingCard from '../components/MeetingCard.jsx';
import { Alert, EmptyState, PageHeader, Spinner, StatCard } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const { data, error, loading, reload } = useAsync(async () => {
    const [live, scheduled, recent] = await Promise.all([
      api.meetings({ status: 'live', limit: 6 }),
      api.meetings({ status: 'scheduled', limit: 50 }),
      api.meetings({ limit: 3 }),
    ]);
    return {
      counts: recent.counts,
      recent: recent.meetings,
      live: live.meetings,
      scheduled: scheduled.meetings.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)).slice(0, 6),
    };
  }, []);

  const instant = async () => {
    setStarting(true);
    try {
      const { meeting } = await api.createMeeting({ type: 'instant', title: `${user.name.slice(0, 80)}'s meeting` });
      navigate(`/room/${meeting.code}`);
    } catch (err) {
      toast.error(err.message);
      setStarting(false);
    }
  };

  const section = (title, meetings) =>
    meetings.length > 0 && (
      <section>
        <h2>{title}</h2>
        <div className="grid-3">
          {meetings.map((m) => <MeetingCard key={m.id} meeting={m} onChanged={reload} />)}
        </div>
      </section>
    );

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} subtitle="Here is what is happening with your meetings.">
        <button className="btn btn-ghost" onClick={reload}>Refresh</button>
      </PageHeader>

      <div className="grid-3 actions">
        {user.role === 'host' && (
          <>
            <button className="action action-primary" onClick={instant} disabled={starting}>
              <Icon name="video" size={26} /><strong>{starting ? 'Starting…' : 'Instant meeting'}</strong><span>Start right now</span>
            </button>
            <Link className="action" to="/meetings/new?type=scheduled">
              <Icon name="clock" size={26} /><strong>Schedule</strong><span>Plan for later</span>
            </Link>
          </>
        )}
        <Link className={`action ${user.role !== 'host' ? 'action-primary' : ''}`} to="/join">
          <Icon name="login" size={26} /><strong>Join meeting</strong><span>Enter a meeting code</span>
        </Link>
        {user.role === 'admin' && (
          <Link className="action" to="/admin">
            <Icon name="shield" size={26} /><strong>Admin panel</strong><span>Manage users and meetings</span>
          </Link>
        )}
      </div>

      <Alert>{error}</Alert>
      {loading && !data && <Spinner />}
      {data && (
        <>
          <div className="grid-3">
            <StatCard icon="video" label="Live now" value={data.counts.live || 0} />
            <StatCard icon="clock" label="Upcoming" value={data.counts.scheduled || 0} />
            <StatCard icon="chart" label="Completed" value={data.counts.ended || 0} />
          </div>
          {section('Live now', data.live)}
          {section('Upcoming meetings', data.scheduled)}
          {section('Recently created', data.recent)}
          {!data.recent.length && (
            <EmptyState title="No meetings yet">
              <p className="muted">
                {user.role === 'host' ? 'Start an instant meeting or schedule one.' : 'Ask your host for a meeting code to join.'}
              </p>
            </EmptyState>
          )}
        </>
      )}
    </>
  );
}
