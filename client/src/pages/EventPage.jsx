// S2: Event home (public; this is what the event QR opens).
// Shows the event, the student's registration status (NEW-2), their active orders,
// filter chips and the list of APPROVED stalls.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import RegisterSheet from '../components/RegisterSheet.jsx';
import { ErrorBox, Card, Chip, EmptyState, Button } from '../components/ui.jsx';
import { FilterChips, Rating, StarPicker, StallTile, VegDot, WaitBadge } from '../components/food.jsx';
import { photoUrl } from '../lib/photos.js';

export function formatDates(start, end) {
  const f = (d, opts) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', opts);
  return `${f(start, { day: 'numeric' })}–${f(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

const STATUS_LABEL = { placed: 'Placed', preparing: 'Preparing', ready: 'Ready to collect', collected: 'Collected', rejected: 'Rejected' };

// Applies the filter chips to the stall list
function filterStalls(stalls, f) {
  let list = stalls.filter((s) => {
    if (f.veg && !s.has_veg) return false;
    if (f.nonveg && !s.has_nonveg) return false;
    if (f.available && (!s.is_open || s.available_count === 0)) return false;
    const from = f.veg ? s.min_veg_price : f.nonveg ? s.min_nonveg_price : s.min_price;
    if (f.under100 && !(from < 100)) return false;
    return true;
  });
  if (f.priceAsc) {
    const from = (s) => (f.veg ? s.min_veg_price : f.nonveg ? s.min_nonveg_price : s.min_price) ?? 99999;
    list = [...list].sort((a, b) => from(a) - from(b));
  }
  return list;
}

function LoadingList() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-card bg-surface" />)}
    </div>
  );
}

export default function EventPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({});
  const [showRegister, setShowRegister] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [toRate, setToRate] = useState([]); // collected orders the student hasn't reviewed yet

  const load = useCallback(() => {
    api(`/events/${slug}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [slug]);

  const loadMyOrders = useCallback(() => {
    if (user?.role !== 'student') return;
    api('/orders/mine').then((d) => {
      setMyOrders(d.orders.filter((o) => ['placed', 'preparing', 'ready'].includes(o.status)));
      setToRate(d.orders.filter((o) => o.status === 'collected' && !o.reviewed).slice(0, 3));
    }).catch(() => {});
  }, [user]);

  useEffect(() => { load(); }, [load, user]);
  useEffect(() => { loadMyOrders(); }, [loadMyOrders]);
  usePolling(() => { load(); loadMyOrders(); }, 5000); // open/closed + availability stay fresh

  const stalls = useMemo(() => (data ? filterStalls(data.stalls, filters) : []), [data, filters]);
  const vegParam = filters.veg ? '?veg=1' : filters.nonveg ? '?nonveg=1' : '';

  return (
    <AppShell width="wide">
      <div className="p-4 pb-10 md:p-8">
        {error && !data && <ErrorBox onRetry={load}>{error}</ErrorBox>}
        {!data && !error && <><div className="mb-4 h-36 animate-pulse rounded-card bg-surface" /><LoadingList /></>}

        {data && (
          <>
            {/* Event header */}
            <div className="relative overflow-hidden rounded-card bg-gradient-to-br from-brand to-[#ff8a4c] p-5 text-white md:p-8">
              <div className="absolute -right-6 -top-6 text-[110px] opacity-15 md:right-6 md:top-0 md:text-[180px]">🎪</div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-90">{formatDates(data.event.start_date, data.event.end_date)}</p>
              <h1 className="mt-1 text-[26px] font-extrabold leading-tight md:text-4xl">{data.event.name}</h1>
              <p className="mt-1 text-sm opacity-95">📍 {data.event.location}</p>
              <p className="mt-2 text-sm opacity-95">{data.event.description}</p>
            </div>

            <div className="md:mt-4 md:grid md:grid-cols-2 md:items-start md:gap-4">
            {/* Registration status (NEW-2) */}
            <div className="mt-3 md:mt-0">
              {!user && (
                <Card className="flex items-center justify-between gap-3 p-4">
                  <p className="text-sm"><span className="font-semibold">Going to the fest?</span><br /><span className="text-muted">Log in to register and order ahead.</span></p>
                  <Link to={`/login?next=/e/${slug}`} className="shrink-0 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Log in</Link>
                </Card>
              )}
              {user?.role === 'student' && !data.registered && (
                <Card className="flex items-center justify-between gap-3 border-brand/30 bg-brand-soft p-4">
                  <p className="text-sm"><span className="font-semibold">Register for this event</span><br /><span className="text-muted">Free, one tap. Needed to order.</span></p>
                  <Button onClick={() => setShowRegister(true)} className="shrink-0 !py-2 text-sm">Register</Button>
                </Card>
              )}
              {user?.role === 'student' && data.registered && (
                <div className="flex items-center gap-2 rounded-card border border-ok/30 bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-ok text-xs text-white">✓</span>
                  You're registered for this event
                </div>
              )}
            </div>

            {/* The student's active orders */}
            {myOrders.length > 0 && (
              <div className="mt-3 space-y-2 md:col-span-2 md:mt-0 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 lg:grid-cols-3">
                {myOrders.map((o) => (
                  <Link key={o.id} to={`/orders/${o.id}`} className={`flex items-center justify-between rounded-card border px-4 py-3 ${o.status === 'ready' ? 'border-ok bg-ok text-white' : 'border-line bg-white'}`}>
                    <span>
                      <span className="block text-xs font-semibold opacity-80">Your order · {o.stall_name}</span>
                      <span className="text-lg font-extrabold">#{o.order_no}</span>
                    </span>
                    <span className="text-sm font-bold">{STATUS_LABEL[o.status]} →</span>
                  </Link>
                ))}
              </div>
            )}

            {/* Reviews: rate collected orders right here */}
            {toRate.length > 0 && <RateBox orders={toRate} onDone={loadMyOrders} onRated={load} />}

            {/* NEW-3: entry to "Order from Swiggy" */}
            {(!user || user.role === 'student') && (
              <Link to="/swiggy" className="mt-3 flex items-center gap-3 rounded-card border border-line bg-white p-4 hover:shadow-md md:row-start-1 md:col-start-2 md:mt-0">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-2xl">🛵</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">Order from Swiggy</span>
                  <span className="block text-sm text-muted">Restaurants delivering near campus</span>
                </span>
                <span className="font-bold text-brand">→</span>
              </Link>
            )}

            </div>

            {/* Filters + stall list */}
            <div className="mt-6 flex items-end justify-between md:mt-8">
              <h2 className="text-lg font-extrabold md:text-2xl">Food stalls</h2>
              <span className="text-xs text-muted">{stalls.length} of {data.stalls.length} · best rated first</span>
            </div>
            <div className="mt-3"><FilterChips filters={filters} onChange={setFilters} /></div>

            <div className="mt-4 space-y-3 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 lg:grid-cols-3">
              {stalls.length === 0 && (
                <Card className="md:col-span-full">
                  <EmptyState icon="🔍" title="No stalls match these filters">
                    <button onClick={() => setFilters({})} className="font-semibold text-brand">Clear filters</button>
                  </EmptyState>
                </Card>
              )}
              {stalls.map((s) => {
                const from = filters.veg ? s.min_veg_price : filters.nonveg ? s.min_nonveg_price : s.min_price;
                return (
                  <Link key={s.id} to={`/e/${slug}/s/${s.id}${vegParam}`} className={`flex gap-3 rounded-card border border-line bg-white p-3 transition hover:shadow-md ${s.is_open ? '' : 'opacity-60'}`}>
                    <StallTile tag={s.tag} photo={s.cover_photo_id ? photoUrl(s.id, s.cover_photo_id) : null} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-[17px] font-extrabold">{s.name}</h3>
                        {s.is_open ? <Chip tone="green">Open</Chip> : <Chip tone="red">Closed</Chip>}
                      </div>
                      <p className="flex items-center gap-2 truncate text-sm text-muted"><Rating avg={s.avg_rating} count={s.review_count} />{s.tag}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        {s.society_name ? <Chip tone="orange">by {s.society_name}</Chip> : <Chip>Outside vendor</Chip>}
                        <span className="inline-flex items-center gap-1 text-muted">
                          {s.has_veg ? <VegDot veg size={12} /> : null}
                          {s.has_nonveg ? <VegDot veg={false} size={12} /> : null}
                          {s.has_veg && !s.has_nonveg ? 'Pure veg' : s.has_veg && s.has_nonveg ? 'Veg & non-veg' : s.has_nonveg ? 'Non-veg' : ''}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {from != null && <p className="text-sm font-semibold">From ₹{from}</p>}
                        {s.is_open ? <WaitBadge minutes={s.wait_minutes} queue={s.queue_count} /> : null}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </div>

      {data && (
        <RegisterSheet
          open={showRegister}
          onClose={() => setShowRegister(false)}
          event={data.event}
          onRegistered={() => { setShowRegister(false); load(); }}
        />
      )}
    </AppShell>
  );
}

// "Rate your food": one row per collected order without a review. Tap stars, write a short
// review (optional), then Submit. Ratings and written reviews show on the stall page.
function RateBox({ orders, onDone, onRated }) {
  const [draft, setDraft] = useState({}); // orderId -> { rating, comment }
  const [saved, setSaved] = useState({}); // orderId -> rating
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const set = (id, patch) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  async function submit(o) {
    const d = draft[o.id];
    setBusy(o.id); setError('');
    try {
      await api(`/orders/${o.id}/review`, { method: 'POST', body: { rating: d.rating, comment: d.comment || '' } });
      setSaved((s) => ({ ...s, [o.id]: d.rating }));
      onRated();
      setTimeout(onDone, 2500); // let them see "Thanks" before the row goes away
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  }

  return (
    <div className="mt-3 rounded-card border border-[#f5b400]/50 bg-[#fffbea] p-4 md:col-span-2 md:mt-0">
      <p className="font-extrabold">⭐ Rate and review your food</p>
      <p className="text-xs text-muted">Tap the stars, then write a short review. It helps other students pick the best stalls.</p>
      <ul className="mt-2 divide-y divide-[#f5b400]/20">
        {orders.map((o) => {
          const d = draft[o.id] || {};
          return (
            <li key={o.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm"><b>{o.stall_name}</b> <span className="text-muted">· #{o.order_no}</span></span>
                {saved[o.id]
                  ? <span className="text-sm font-semibold text-ok">Thanks for your review! {'★'.repeat(saved[o.id])}</span>
                  : <StarPicker value={d.rating || 0} onChange={(n) => set(o.id, { rating: n })} />}
              </div>
              {!saved[o.id] && d.rating > 0 && (
                <div className="mt-2 md:flex md:items-start md:gap-3">
                  <textarea rows={2} maxLength={200} value={d.comment || ''} onChange={(e) => set(o.id, { comment: e.target.value })}
                    placeholder={`Write a review of ${o.stall_name} (optional): taste, portion, waiting time…`}
                    className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand" />
                  <button onClick={() => submit(o)} disabled={busy === o.id}
                    className="mt-2 w-full shrink-0 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 md:mt-0 md:w-auto">
                    {busy === o.id ? 'Saving…' : 'Submit review'}
                  </button>
                </div>
              )}
              {!saved[o.id] && d.rating > 0 && <p className="mt-1 text-right text-[11px] text-faint">{(d.comment || '').length}/200</p>}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-1 text-sm text-nonveg">{error}</p>}
    </div>
  );
}
