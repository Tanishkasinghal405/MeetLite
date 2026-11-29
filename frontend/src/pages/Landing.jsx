import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const STEPS = [
  ['Create a room', 'A host starts a meeting now or schedules one. MeetLite generates a unique code.'],
  ['Share the code', 'Send the code or invite link. Guests log in and check their camera before entering.'],
  ['Meet and review', 'Talk, chat and raise hands. The host can open the attendance report afterwards.'],
];

const FEATURES = [
  ['video', 'Video and audio', 'Media travels peer-to-peer between browsers using WebRTC.', 'wide'],
  ['chart', 'Attendance reports', 'Join time, leave time and total minutes for each person.', 'tint'],
  ['chat', 'Saved chat', 'People who join late can read earlier messages.', ''],
  ['hand', 'Raise hand', 'Ask to speak without interrupting anyone.', ''],
  ['shield', 'Host controls', 'Mute or remove participants, or end the meeting for everyone.', ''],
];

// Decorative picture of the meeting room. It is not a live call.
function StagePreview() {
  return (
    <div className="stage" aria-hidden="true">
      <div className="stage-top">
        <span className="stage-code">abc-defg-hjk</span>
        <span className="stage-live">Live</span>
      </div>
      <div className="stage-grid">
        <div className="seat seat-speaking">
          <span className="seat-face">H</span>
          <span className="seat-name">Host</span>
          <span className="voice"><i /><i /><i /><i /></span>
        </div>
        <div className="seat seat-b"><span className="seat-face">A</span><span className="seat-name">Guest A</span></div>
        <div className="seat seat-c"><span className="seat-face">B</span><span className="seat-name">Guest B</span></div>
        <div className="seat seat-d">
          <span className="seat-face">Y</span><span className="seat-name">You</span>
          <span className="seat-hand"><Icon name="hand" size={14} /></span>
        </div>
      </div>
      <div className="stage-dock">
        <i><Icon name="mic" size={18} /></i><i><Icon name="video" size={18} /></i>
        <i><Icon name="hand" size={18} /></i><i><Icon name="chat" size={18} /></i>
        <i className="end"><Icon name="phone" size={18} /></i>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const start = user ? '/dashboard' : '/register';
  return (
    <div className="landing">
      <div className="hero-band">
        <header className="landing-nav">
          <Logo />
          <div className="row">
            {user ? (
              <Link className="btn btn-light" to="/dashboard">Open dashboard</Link>
            ) : (
              <>
                <Link className="btn btn-quiet" to="/login">Log in</Link>
                <Link className="btn btn-light" to="/register">Sign up</Link>
              </>
            )}
          </div>
        </header>

        <section className="hero">
          <div>
            <h1>Your whole class, one click apart</h1>
            <p>Start a room, share the code and talk face to face in your browser. Video, chat and attendance stay together.</p>
            <div className="row wrap hero-cta">
              <Link className="btn btn-light btn-lg" to={start}>Get started</Link>
              <Link className="btn btn-quiet btn-lg" to="/join">Join with a code</Link>
            </div>
          </div>
          <StagePreview />
        </section>
      </div>

      <section className="steps">
        <h2>From empty room to attendance report</h2>
        <ol>
          {STEPS.map(([title, text]) => (
            <li key={title}><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
      </section>

      <section className="features">
        <h2>What you get in every meeting</h2>
        <div className="bento">
          {FEATURES.map(([icon, title, text, kind]) => (
            <article className={`bento-item ${kind}`} key={title}>
              <span className="stat-icon"><Icon name={icon} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="closing">
        <h2>Ready for your next meeting?</h2>
        <Link className="btn btn-light btn-lg" to={start}>{user ? 'Open dashboard' : 'Create your account'}</Link>
      </section>
      <footer className="landing-footer">MeetLite, a MERN capstone project</footer>
    </div>
  );
}
