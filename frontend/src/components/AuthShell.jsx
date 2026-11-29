import { Logo } from './ui.jsx';

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <section className="auth-aside">
        <Logo />
        <div>
          <h2>Meet face to face, from anywhere.</h2>
          <ul>
            <li>Peer-to-peer video and audio with WebRTC</li>
            <li>Live chat and raise hand</li>
            <li>Automatic attendance reports for hosts</li>
          </ul>
        </div>
        <small>College MERN capstone project</small>
      </section>
      <section className="auth-main">
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
          <p className="auth-footer">{footer}</p>
        </div>
      </section>
    </div>
  );
}
