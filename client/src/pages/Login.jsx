// S1: Log in / Sign up. Sign-up lets you choose Student or Stall owner (vendor).
// Organiser and Swiggy team accounts are seeded only, so they are not offered here.
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { Button, Input, ErrorBox } from '../components/ui.jsx';
import { useAuth, homePathFor } from '../lib/auth.jsx';

// One-tap demo logins: handy for the demo video. All use password demo1234.
const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@demo.in' },
  { label: 'Stall owner', email: 'vendor@demo.in' },
  { label: 'Organiser', email: 'organiser@demo.in' },
  { label: 'Swiggy team', email: 'swiggy@demo.in' },
];

export default function Login() {
  const { user, login, signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [mode, setMode] = useState(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: params.get('role') === 'vendor' ? 'vendor' : 'student' }); // ?role=vendor: link the organiser shares with vendors
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={targetFor(user)} replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // After login, go back to the page that asked for it (e.g. a stall QR),
  // but only if that page belongs to this role.
  function targetFor(u) {
    const allowed = next && !(next.startsWith('/vendor') && u.role !== 'vendor') && !(next.startsWith('/organiser') && u.role !== 'organiser')
      && !(next.startsWith('/partner') && u.role !== 'swiggy');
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
    <AppShell width="large">
      <div className="md:grid md:grid-cols-2">
      {/* Laptop only: welcome panel beside the form */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand to-[#ff8a4c] p-10 text-white md:flex md:flex-col md:justify-between">
        <div className="absolute -bottom-10 -right-10 text-[220px] opacity-15">🎪</div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider opacity-90">Campus Events</p>
          <h2 className="mt-3 text-4xl font-extrabold leading-tight">Skip the queue at your college fest.</h2>
          <p className="mt-3 text-lg opacity-95">Scan a QR code, order from any stall, and get a ping when your food is ready.</p>
        </div>
        <ul className="relative mt-10 space-y-3 text-[15px]">
          <li className="flex gap-3"><span className="text-xl">🎓</span><span><b>Students</b>: browse stalls, order ahead, collect with an order number</span></li>
          <li className="flex gap-3"><span className="text-xl">🧑‍🍳</span><span><b>Stall owners</b>: live order queue, sold-out switches, menu import from Swiggy</span></li>
          <li className="flex gap-3"><span className="text-xl">📋</span><span><b>Organisers</b>: run the fest: stall spaces, societies, QR codes, live stats</span></li>
          <li className="flex gap-3"><span className="text-xl">✅</span><span><b>Swiggy team</b>: checks every stall's food licence, handles the payment split</span></li>
        </ul>
      </div>
      <div className="px-5 pb-10 pt-8 md:px-12 md:py-12">
        <h1 className="text-[26px] font-extrabold leading-tight">
          {mode === 'login' ? 'Welcome back 👋' : 'Create your account'}
        </h1>
        <p className="mt-1 text-muted">Order ahead at campus fests and skip the queue.</p>
        <Link to="/how-it-works" className="mt-4 flex items-center justify-between rounded-xl bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">
          <span>👋 New here? See how it works and try each role</span><span>→</span>
        </Link>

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
      </div>
    </AppShell>
  );
}
