import { useState } from 'react';
import { api } from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import MeetingCard from '../components/MeetingCard.jsx';
import { Alert, EmptyState, PageHeader, Pagination, Spinner } from '../components/ui.jsx';

const FILTERS = [['', 'All'], ['live', 'Live'], ['scheduled', 'Upcoming'], ['ended', 'Ended']];

export default function MeetingHistory() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => api.meetings({ status, page, limit: 9 }), [status, page]);

  return (
    <>
      <PageHeader title="Meeting history" subtitle="Meetings you hosted or attended." />
      <div className="tabs tabs-inline">
        {FILTERS.map(([value, label]) => (
          <button key={label} className={status === value ? 'active' : ''} onClick={() => { setStatus(value); setPage(1); }}>
            {label}
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {loading && <Spinner />}
      {!loading && data && (data.meetings.length ? (
        <>
          <div className="grid-3">
            {data.meetings.map((m) => <MeetingCard key={m.id} meeting={m} onChanged={reload} />)}
          </div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      ) : (
        <EmptyState title="Nothing here yet"><p className="muted">Meetings will appear here.</p></EmptyState>
      ))}
    </>
  );
}
