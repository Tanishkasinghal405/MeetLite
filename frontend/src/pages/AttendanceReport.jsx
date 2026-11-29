import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { downloadCsv, formatDateTime, formatMinutes } from '../utils/format.js';
import { Alert, Badge, EmptyState, PageHeader, Spinner, StatCard } from '../components/ui.jsx';

function Overview() {
  const { data, error, loading, reload } = useAsync(() => api.reports(), []);
  return (
    <>
      <PageHeader title="Attendance reports" subtitle="Meetings you have hosted.">
        <button className="btn btn-ghost" onClick={reload}>Refresh</button>
      </PageHeader>
      <Alert>{error}</Alert>
      {loading && <Spinner />}
      {!loading && data && (data.meetings.length ? (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Meeting</th><th>Status</th><th>Started</th><th>People</th><th>Total time</th><th /></tr></thead>
            <tbody>
              {data.meetings.map((m) => (
                <tr key={m.code}>
                  <td><strong>{m.title}</strong><br /><small className="muted">{m.code}</small></td>
                  <td><Badge value={m.status} /></td>
                  <td>{formatDateTime(m.startedAt)}</td>
                  <td>{m.totalParticipants}</td>
                  <td>{formatMinutes(m.totalMinutes)}</td>
                  <td><Link className="btn btn-ghost" to={`/reports/${m.code}`}>View report</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No reports yet">
          <p className="muted">Reports appear after you start a meeting. Admins can open any report from the admin panel.</p>
        </EmptyState>
      ))}
    </>
  );
}

function Detail({ code }) {
  const { data, error, loading, reload } = useAsync(() => api.report(code), [code]);

  const exportCsv = () =>
    downloadCsv(`attendance-${code}.csv`, [
      ['Participant name', 'Meeting ID', 'Join time', 'Leave time', 'Duration (minutes)'],
      ...data.records.map((r) => [
        r.participantName,
        r.meetingId,
        new Date(r.joinTime).toISOString(),
        r.leaveTime ? new Date(r.leaveTime).toISOString() : 'Still in meeting',
        r.durationMinutes,
      ]),
    ]);

  return (
    <>
      <PageHeader title={data?.meeting.title || 'Attendance report'} subtitle={`Meeting ID: ${code}`}>
        <Link className="btn btn-ghost" to="/reports">All reports</Link>
        <button className="btn btn-ghost" onClick={reload}>Refresh</button>
        <button className="btn btn-primary" onClick={exportCsv} disabled={!data?.records.length}>Export CSV</button>
      </PageHeader>
      <Alert>{error}</Alert>
      {loading && <Spinner />}
      {!loading && data && (
        <>
          <div className="grid-3">
            <StatCard icon="users" label="Total participants" value={data.summary.totalParticipants} />
            <StatCard icon="clock" label="Combined time" value={formatMinutes(data.summary.totalMinutes)} />
            <StatCard icon="chart" label="Average per person" value={formatMinutes(data.summary.averageMinutes)} />
          </div>
          {!data.records.length ? (
            <EmptyState title="Nobody has joined yet" />
          ) : (
            <>
              <h2>By participant</h2>
              <div className="card table-wrap">
                <table>
                  <thead><tr><th>Name</th><th>First joined</th><th>Last left</th><th>Visits</th><th>Total duration (min)</th></tr></thead>
                  <tbody>
                    {data.participants.map((p) => (
                      <tr key={p.userId}>
                        <td>{p.participantName}</td>
                        <td>{formatDateTime(p.firstJoin)}</td>
                        <td>{p.lastLeave ? formatDateTime(p.lastLeave) : 'In meeting'}</td>
                        <td>{p.visits}</td>
                        <td>{p.totalMinutes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h2>Visit log</h2>
              <div className="card table-wrap">
                <table>
                  <thead><tr><th>Name</th><th>Meeting ID</th><th>Join time</th><th>Leave time</th><th>Minutes</th></tr></thead>
                  <tbody>
                    {data.records.map((r) => (
                      <tr key={r.id}>
                        <td>{r.participantName}</td>
                        <td>{r.meetingId}</td>
                        <td>{formatDateTime(r.joinTime)}</td>
                        <td>{r.leaveTime ? formatDateTime(r.leaveTime) : 'In meeting'}</td>
                        <td>{r.durationMinutes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

export default function AttendanceReport() {
  const { code } = useParams();
  return code ? <Detail code={code} /> : <Overview />;
}
