import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="logo">
    <span className="logo-mark"><Icon name="video" size={18} /></span>
    MeetLite
  </Link>
);

export const Spinner = ({ label = 'Loading…' }) => (
  <div className="spinner-wrap" role="status">
    <span className="spinner" />
    <span>{label}</span>
  </div>
);

export const Alert = ({ type = 'error', children }) =>
  children ? <div className={`alert alert-${type}`} role="alert">{children}</div> : null;

export const Badge = ({ value }) => <span className={`badge badge-${value}`}>{value}</span>;

export const StatCard = ({ icon, label, value }) => (
  <div className="card stat">
    <span className="stat-icon"><Icon name={icon} /></span>
    <div>
      <div className="stat-value">{value}</div>
      <div className="muted">{label}</div>
    </div>
  </div>
);

export const EmptyState = ({ title, children }) => (
  <div className="card empty">
    <h3>{title}</h3>
    {children}
  </div>
);

export const PageHeader = ({ title, subtitle, children }) => (
  <header className="page-header">
    <div>
      <h1>{title}</h1>
      {subtitle && <p className="muted">{subtitle}</p>}
    </div>
    <div className="row">{children}</div>
  </header>
);

export const Pagination = ({ pagination, onPage }) =>
  pagination && pagination.pages > 1 ? (
    <div className="pagination">
      <button className="btn btn-ghost" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>
        Previous
      </button>
      <span className="muted">Page {pagination.page} of {pagination.pages}</span>
      <button className="btn btn-ghost" disabled={pagination.page >= pagination.pages} onClick={() => onPage(pagination.page + 1)}>
        Next
      </button>
    </div>
  ) : null;

export const Field = ({ label, error, children }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {error && <small className="field-error">{error}</small>}
  </label>
);
