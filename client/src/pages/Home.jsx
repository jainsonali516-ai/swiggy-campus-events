// "/" decides where to go:
//   not logged in -> /how-it-works (explains the prototype, with one-tap demo logins), vendor -> /vendor, organiser -> /organiser,
//   student -> the current event page (/e/<slug>)
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth, homePathFor } from '../lib/auth.jsx';
import AppShell from '../components/AppShell.jsx';
import { FullPageSpinner, ErrorBox } from '../components/ui.jsx';

export default function Home() {
  const { user, loading } = useAuth();
  const [slug, setSlug] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role !== 'student') return;
    api('/events/current').then((d) => setSlug(d.event.slug)).catch((e) => setError(e.message));
  }, [user]);

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/how-it-works" replace />;
  if (user.role !== 'student') return <Navigate to={homePathFor(user.role)} replace />;
  if (slug) return <Navigate to={`/e/${slug}`} replace />;
  if (error) return <AppShell><div className="p-4"><ErrorBox>{error}</ErrorBox></div></AppShell>;
  return <FullPageSpinner />;
}
