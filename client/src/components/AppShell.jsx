// Page frame used by every screen: top bar, "Concept prototype" label, and a content area.
// Phones: one full-width column (same on every page).
// Laptops: a full-width top bar, and the page content as a white panel whose width
// depends on the page: width="wide" (lists, dashboards), "medium" (cart, order status)
// or "narrow" (login, simple forms).
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, homePathFor, ROLE_LABEL } from '../lib/auth.jsx';

const WIDTHS = {
  narrow: 'md:max-w-[520px]',
  medium: 'md:max-w-3xl',
  large: 'md:max-w-5xl md:overflow-hidden',
  wide: 'md:max-w-6xl',
};

export default function AppShell({ children, title, width = 'narrow' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const w = WIDTHS[width] || WIDTHS.narrow;

  return (
    <div className="flex min-h-full flex-col bg-white md:bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-6">
          <Link to={user ? homePathFor(user.role) : '/'} className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm font-extrabold text-white">CE</span>
            <span className="leading-tight">
              <span className="block text-[15px] font-extrabold">{title || 'Campus Events'}</span>
              <span className="block text-[11px] font-medium text-faint">Concept prototype · not an official Swiggy app</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-2 md:gap-3">
            {user?.role === 'student' && (
              <Link to="/rewards" title="My rewards" data-testid="rewards-link" className="whitespace-nowrap text-xs font-semibold text-brand hover:underline md:text-sm">
                <span className="grid h-7 w-7 place-items-center rounded-full border border-brand/40 md:hidden">🎁</span>
                <span className="hidden md:inline">🎁 Rewards</span>
              </Link>
            )}
            <Link to="/how-it-works" title="How it works" className="whitespace-nowrap text-xs font-semibold text-brand hover:underline md:text-sm">
              <span className="grid h-7 w-7 place-items-center rounded-full border border-brand/40 md:hidden">?</span>
              <span className="hidden md:inline">How it works</span>
            </Link>
            {user && <span className="hidden text-sm text-muted md:inline">{user.name} · <span className="capitalize">{ROLE_LABEL[user.role] || user.role}</span></span>}
            {user ? (
              <button
                onClick={() => { logout(); navigate('/login'); }}
                className="whitespace-nowrap rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted hover:bg-surface"
                title={`${user.name} (${user.role})`}
              >
                Log out
              </button>
            ) : (
              <Link to="/login" className="whitespace-nowrap rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">Log in</Link>
            )}
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full max-w-[480px] flex-1 bg-white md:my-6 md:flex-none md:rounded-card md:border md:border-line md:shadow-sm ${w}`}>
        {children}
      </main>
    </div>
  );
}
