// S1: Log in / Sign up. Sign-up lets you choose Student or Stall owner (vendor).
// Organiser accounts are seeded only, so they are not offered here.
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { Button, Input, ErrorBox } from '../components/ui.jsx';
import { useAuth, homePathFor } from '../lib/auth.jsx';

// One-tap demo logins: handy for the demo video. All use password demo1234.
const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@demo.in' },
  { label: 'Stall owner', email: 'vendor@demo.in' },
  { label: 'Organiser', email: 'organiser@demo.in' },
];

export default function Login() {
  const { user, login, signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [mode, setMode] = useState(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'student' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={targetFor(user)} replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // After login, go back to the page that asked for it (e.g. a stall QR),
  // but only if that page belongs to this role.
  function targetFor(u) {
    const allowed = next && !(next.startsWith('/vendor') && u.role !== 'vendor') && !(next.startsWith('/organiser') && u.role !== 'organiser');
    return allowed ? next : homePathFor(u.role);
  }
  const goHome = (u) => navigate(targetFor(u), { replace: true });

  async function submit(e) {
    e.preventDefault();
    setError(''); setFieldErrors({});

    // Quick checks in the browser; the server checks again
    const errs = {};
    if (mode === 'signup' && form.name.trim().length < 2) errs.name = 'Please enter your name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Please enter a valid email';
    if (form.password.length < 6) errs.password = 'At least 6 characters';
    if (Object.keys(errs).length) return setFieldErrors(errs);

    setBusy(true);
    try {
      const u = mode === 'login' ? await login(form.email, form.password) : await signup(form);
      goHome(u);
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin(email) {
    setError(''); setBusy(true);
    try { goHome(await login(email, 'demo1234')); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <AppShell>
      <div className="px-5 pb-10 pt-8">
        <h1 className="text-[26px] font-extrabold leading-tight">
          {mode === 'login' ? 'Welcome back 👋' : 'Create your account'}
        </h1>
        <p className="mt-1 text-muted">Order ahead at campus fests and skip the queue.</p>

        {/* Log in / Sign up switch */}
        <div className="mt-6 grid grid-cols-2 rounded-xl bg-surface p-1 text-sm font-semibold">
          {['login', 'signup'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setError(''); setFieldErrors({}); }}
              className={`rounded-lg py-2 transition ${mode === m ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
            >
              {m === 'login' ? 'Log in' : 'Sign up'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          {mode === 'signup' && (
            <>
              <div>
                <span className="mb-1 block text-sm font-semibold">I am a…</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'student', title: 'Student', sub: 'Order food', icon: '🎓' },
                    { value: 'vendor', title: 'Stall owner', sub: 'Sell at the fest', icon: '🧑‍🍳' },
                  ].map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setForm({ ...form, role: r.value })}
                      className={`rounded-xl border p-3 text-left transition ${
                        form.role === r.value ? 'border-brand bg-brand-soft' : 'border-line bg-white'
                      }`}
                    >
                      <div className="text-xl">{r.icon}</div>
                      <div className="mt-1 font-semibold">{r.title}</div>
                      <div className="text-xs text-muted">{r.sub}</div>
                    </button>
                  ))}
                </div>
                {fieldErrors.role && <span className="mt-1 block text-sm text-nonveg">{fieldErrors.role}</span>}
              </div>
              <Input label="Full name" value={form.name} onChange={set('name')} error={fieldErrors.name} autoComplete="name" />
            </>
          )}
          <Input label="Email" type="email" value={form.email} onChange={set('email')} error={fieldErrors.email} autoComplete="email" />
          <Input
            label="Password" type="password" value={form.password} onChange={set('password')} error={fieldErrors.password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />

          {error && <ErrorBox>{error}</ErrorBox>}

          <Button type="submit" loading={busy} className="w-full">
            {mode === 'login' ? 'Log in' : 'Create account'}
          </Button>
        </form>

        {/* Demo shortcuts */}
        <div className="mt-8 rounded-card border border-dashed border-line p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-faint">Demo accounts (password demo1234)</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                onClick={() => demoLogin(a.email)}
                disabled={busy}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold hover:border-brand hover:text-brand"
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
