import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { initials } from '../utils/format.js';
import { Logo } from './ui.jsx';
import Icon from './Icon.jsx';

const LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid' },
  { to: '/meetings/new', label: 'New meeting', icon: 'plus', roles: ['host'] },
  { to: '/join', label: 'Join', icon: 'login' },
  { to: '/history', label: 'History', icon: 'clock' },
  { to: '/reports', label: 'Reports', icon: 'chart', roles: ['host', 'admin'] },
  { to: '/admin', label: 'Admin', icon: 'shield', roles: ['admin'] },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/', { replace: true });
      toast.success('You have been logged out');
    } catch (error) {
      toast.error(`Logout failed: ${error.message}`);
    }
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo to="/dashboard" />
        <nav>
          {LINKS.filter((l) => !l.roles || l.roles.includes(user.role)).map((link) => (
            <NavLink key={link.to} to={link.to}>
              <Icon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar">{initials(user.name)}</span>
          <div className="sidebar-user-text">
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button className="icon-btn" onClick={handleLogout} title="Log out" aria-label="Log out">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
