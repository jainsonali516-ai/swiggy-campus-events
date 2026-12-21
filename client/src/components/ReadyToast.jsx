// In-app fallback (PRD FR-18): while a student has the app open on ANY page,
// check their orders every 5 s and show a green toast for any order that is Ready
// and that they haven't seen yet. Works even if push notifications are denied.
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { usePolling } from '../lib/usePolling.js';

// Order ids whose "ready" the student has already seen (kept for this browser tab)
const SEEN_KEY = 'ce_ready_seen';
const getSeen = () => { try { return JSON.parse(sessionStorage.getItem(SEEN_KEY)) || []; } catch { return []; } };
const markSeen = (id) => sessionStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...getSeen(), id])]));

export default function ReadyToast() {
  const { user } = useAuth();
  const location = useLocation();
  const [toast, setToast] = useState(null);
  const isStudent = user?.role === 'student';

  const check = useCallback(() => {
    api('/orders/mine').then(({ orders }) => {
      const seen = getSeen();
      const ready = orders.find((o) => o.status === 'ready' && !seen.includes(o.id));
      if (ready) {
        setToast((current) => {
          if (current?.id !== ready.id) navigator.vibrate?.([200, 100, 200]);
          return ready;
        });
      }
    }).catch(() => {});
  }, []);

  useEffect(() => { if (isStudent) check(); }, [isStudent, check, location.pathname]); // check right away
  usePolling(check, 5000, isStudent);

  // Being on that order's page counts as "seen" (it has its own big banner)
  const onItsPage = toast && location.pathname === `/orders/${toast.id}`;
  useEffect(() => { if (onItsPage) { markSeen(toast.id); setToast(null); } }, [onItsPage, toast]);

  if (!toast || onItsPage) return null;
  const dismiss = () => { markSeen(toast.id); setToast(null); };

  return (
    <div className="fixed inset-x-0 top-3 z-[60] mx-auto w-[calc(100%-24px)] max-w-[456px] [animation:pop_.25s_ease-out]">
      <div className="flex items-center gap-3 rounded-2xl bg-ok p-3 pl-4 text-white shadow-xl">
        <span className="text-2xl">🎉</span>
        <Link to={`/orders/${toast.id}`} onClick={dismiss} className="flex-1">
          <span className="block font-extrabold">Order #{toast.order_no} is ready!</span>
          <span className="block text-sm opacity-90">Collect it at {toast.stall_name} →</span>
        </Link>
        <button onClick={dismiss} className="px-2 text-lg opacity-80" aria-label="Close">✕</button>
      </div>
    </div>
  );
}
