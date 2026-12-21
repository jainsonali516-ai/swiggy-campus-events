// Page frame used by every screen: phone-width column, top bar, "Concept prototype" label.
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, homePathFor } from '../lib/auth.jsx';

export default function AppShell({ children, title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="mx-auto flex min-h-full max-w-[480px] flex-col bg-white shadow-[0_0_0_1px_var(--color-line)]">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white/95 px-4 py-3 backdrop-blur">
        <Link to={user ? homePathFor(user.role) : '/'} className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm font-extrabold text-white">CE</span>
          <span className="leading-tight">
            <span className="block text-[15px] font-extrabold">{title || 'Campus Events'}</span>
            <span className="block text-[11px] font-medium text-faint">Concept prototype · not an official Swiggy app</span>
          </span>
        </Link>
        {user ? (
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted hover:bg-surface"
            title={`${user.name} (${user.role})`}
          >
            Log out
          </button>
        ) : (
          <Link to="/login" className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">Log in</Link>
        )}
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
