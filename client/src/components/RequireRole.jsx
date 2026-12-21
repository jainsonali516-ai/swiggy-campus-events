// <RequireRole role="vendor"> wraps pages that only one role may see.
// Not logged in -> login page (then back here). Wrong role -> friendly "can't open" screen.
// The backend checks roles too; this only decides what the browser shows.
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth, homePathFor, ROLE_LABEL } from '../lib/auth.jsx';
import AppShell from './AppShell.jsx';
import { FullPageSpinner } from './ui.jsx';

export default function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role !== role) {
    return (
      <AppShell>
      <div className="p-6 pt-16 text-center">
        <div className="mb-3 text-5xl">🚫</div>
        <h1 className="text-xl font-bold">You can't open this page</h1>
        <p className="mt-2 text-muted">
          This area is only for {ROLE_LABEL[role] || role} accounts. You're logged in as a {ROLE_LABEL[user.role] || user.role}.
        </p>
        <Link to={homePathFor(user.role)} className="mt-6 inline-block rounded-xl bg-brand px-5 py-3 font-semibold text-white">
          Go to my home
        </Link>
      </div>
      </AppShell>
    );
  }
  return children;
}
