import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatMinutes } from '../utils/format.js';
import { Alert, Badge, PageHeader, Pagination, Spinner, StatCard } from '../components/ui.jsx';

function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function AdminDashboard() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('users');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const term = useDebounced(search);

  const stats = useAsync(() => api.adminStats(), []);
  const list = useAsync(async () => {
    const params = { search: term, page, limit: 10 };
    const data = tab === 'users' ? await api.adminUsers(params) : await api.adminMeetings(params);
    return { ...data, tab };
  }, [tab, term, page]);

  const run = async (action, message, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await action();
      toast.success(message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
      stats.reload();
      list.reload();
    }
  };

  const switchTab = (next) => {
    setTab(next);
    setSearch('');
    setPage(1);
  };
  const data = list.data?.tab === tab ? list.data : null;
  const s = stats.data?.stats;

  return (
    <>
      <PageHeader title="Admin dashboard" subtitle="Manage users and meetings." />
      <Alert>{stats.error || list.error}</Alert>
      {s && (
        <div className="grid-4">
          <StatCard icon="users" label={`Users (${s.users.host || 0} hosts)`} value={s.totalUsers} />
          <StatCard icon="video" label={`Meetings (${s.meetings.live || 0} live)`} value={s.totalMeetings} />
          <StatCard icon="chat" label="Chat messages" value={s.totalMessages} />
          <StatCard icon="clock" label="Time attended" value={formatMinutes(s.totalMinutes)} />
        </div>
      )}
      <div className="row between wrap toolbar">
        <div className="tabs tabs-inline">
          <button className={tab === 'users' ? 'active' : ''} onClick={() => switchTab('users')}>Users</button>
          <button className={tab === 'meetings' ? 'active' : ''} onClick={() => switchTab('meetings')}>Meetings</button>
        </div>
        <input className="search" value={search} aria-label="Search"
          placeholder={tab === 'users' ? 'Search name or email' : 'Search title or code'}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      {!data && list.loading && <Spinner />}
      {data && tab === 'users' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
            <tbody>
              {data.users.map((u) => {
                const self = u.id === me.id;
                return (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong><br /><small className="muted">{u.email}</small></td>
                    <td>
                      <select value={u.role} disabled={self || busy} aria-label={`Role of ${u.name}`}
                        onChange={(e) => run(() => api.adminUpdateUser(u.id, { role: e.target.value }), 'Role updated')}>
                        <option value="participant">participant</option>
                        <option value="host">host</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td><Badge value={u.isActive ? 'active' : 'inactive'} /></td>
                    <td>{formatDateTime(u.createdAt)}</td>
                    <td>
                      {self ? <span className="muted">Your account</span> : (
                        <div className="row wrap">
                          <button className="btn btn-ghost" disabled={busy}
                            onClick={() => run(() => api.adminUpdateUser(u.id, { isActive: !u.isActive }), u.isActive ? 'User deactivated' : 'User activated')}>
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button className="btn btn-danger" disabled={busy}
                            onClick={() => run(() => api.adminDeleteUser(u.id), 'User deleted', `Delete ${u.name}? Meetings they host will also be deleted.`)}>
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!data.users.length && <tr><td colSpan={5} className="muted">No users found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && tab === 'meetings' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Meeting</th><th>Host</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              {data.meetings.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.title}</strong><br /><small className="muted">{m.code}</small></td>
                  <td>{m.host.name}</td>
                  <td><Badge value={m.status} /></td>
                  <td>{formatDateTime(m.createdAt)}</td>
                  <td>
                    <div className="row wrap">
                      <Link className="btn btn-ghost" to={`/reports/${m.code}`}>Report</Link>
                      {m.status === 'live' && (
                        <button className="btn btn-ghost" disabled={busy}
                          onClick={() => run(() => api.adminEndMeeting(m.code), 'Meeting ended', 'End this meeting for everyone?')}>
                          End
                        </button>
                      )}
                      <button className="btn btn-danger" disabled={busy}
                        onClick={() => run(() => api.adminDeleteMeeting(m.code), 'Meeting deleted', 'Delete this meeting, its chat and attendance?')}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!data.meetings.length && <tr><td colSpan={5} className="muted">No meetings found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pagination={data?.pagination} onPage={setPage} />
    </>
  );
}
