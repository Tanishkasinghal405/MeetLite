import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { validateAuth } from '../utils/validators.js';
import AuthShell from '../components/AuthShell.jsx';
import { Alert, Field } from '../components/ui.jsx';

const ROLE_OPTIONS = [
  ['participant', 'Participant', 'Join meetings with a code'],
  ['host', 'Host', 'Create meetings and view attendance'],
];

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'participant' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    const found = validateAuth(form, true);
    if (form.confirm !== form.password) found.confirm = 'Passwords do not match';
    setErrors(found);
    setError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { confirm, ...payload } = form;
      await register(payload);
      toast.success('Account created');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="It takes less than a minute."
      footer={<>Already registered? <Link to="/login" state={location.state}>Log in</Link></>}>
      <form onSubmit={submit} noValidate>
        <Alert>{error}</Alert>
        <Field label="Full name" error={errors.name}>
          <input name="name" autoComplete="name" maxLength={60} value={form.name} onChange={change} />
        </Field>
        <Field label="Email" error={errors.email}>
          <input name="email" type="email" autoComplete="email" value={form.email} onChange={change} />
        </Field>
        <Field label="Password" error={errors.password}>
          <input name="password" type="password" autoComplete="new-password" value={form.password} onChange={change} />
        </Field>
        <Field label="Confirm password" error={errors.confirm}>
          <input name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={change} />
        </Field>
        <fieldset className="role-picker">
          <legend>I want to join as</legend>
          {ROLE_OPTIONS.map(([value, title, hint]) => (
            <label key={value} className={form.role === value ? 'selected' : ''}>
              <input type="radio" name="role" value={value} checked={form.role === value} onChange={change} />
              <strong>{title}</strong>
              <small>{hint}</small>
            </label>
          ))}
        </fieldset>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}
