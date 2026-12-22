// S8: Vendor dashboard (vendor accounts only).
// Tab 1 "Orders": live queue (refreshes every 3 s) with Accept / Ready / Collected / Reject.
// Tab 2 "Menu": in stock / sold out switches (students see the change within ~5 s).
// Also: stall open/closed switch and a link to the public live board.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { usePolling } from '../lib/usePolling.js';
import { photoUrl, shrinkPhoto } from '../lib/photos.js';
import AppShell from '../components/AppShell.jsx';
import { Button, Card, Chip, EmptyState, ErrorBox, FullPageSpinner } from '../components/ui.jsx';
import { BottomSheet, Rating, ReviewSummary, VegDot, pickupTime } from '../components/food.jsx';
import { VendorLoyalty } from '../components/Loyalty.jsx';

const STATUS_TONE = { approved: 'green', pending: 'orange', rejected: 'red' };
const STEP_ICON = { approved: '✅', pending: '⏳', rejected: '❌' };
const REJECT_REASONS = ['Item ran out', 'Stall is closing', 'Too many orders right now'];

// On/off switch
export function Toggle({ on, onChange, label, disabled }) {
  return (
    <button
      role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-ok' : 'bg-[#d4d5d9]'} disabled:opacity-50`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function minutesAgo(sqlDate) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(sqlDate.replace(' ', 'T') + 'Z')) / 60000));
  return mins === 0 ? 'just now' : `${mins} min ago`;
}

// ---------- One order card in the queue ----------
function OrderCard({ order, onAction, busy, isNew }) {
  const actions = {
    placed: [{ label: 'Accept & prepare', to: 'preparing' }],
    preparing: [{ label: 'Mark ready', to: 'ready' }],
    ready: [{ label: 'Mark collected', to: 'collected' }],
  }[order.status] || [];
  const tone = { placed: 'border-brand', preparing: 'border-[#f5b400]', ready: 'border-ok' }[order.status];

  return (
    <Card className={`border-l-4 p-4 ${tone} ${isNew ? '[animation:pop_.35s_ease-out] ring-2 ring-brand/40' : ''}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-3xl font-extrabold leading-none tracking-tight">#{order.order_no}</p>
          <p className="mt-1 text-xs text-muted">{order.student_name} · {minutesAgo(order.created_at)}</p>
          {order.pickup_at && <p className="mt-1 inline-block rounded-md bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">🕒 Pickup at {pickupTime(order.pickup_at)}</p>}
          {order.discount + order.reward_discount > 0 && <p className="ml-1 mt-1 inline-block rounded-md bg-ok-soft px-2 py-0.5 text-xs font-bold text-ok">🎁 Loyal customer · −₹{order.discount + order.reward_discount}</p>}
        </div>
        <p className="text-lg font-extrabold">₹{order.total}</p>
      </div>
      <ul className="mt-3 space-y-0.5 text-[15px]">
        {order.items.map((it, i) => <li key={i}><b>{it.qty} ×</b> {it.name}</li>)}
      </ul>
      <div className="mt-4 flex gap-2">
        {order.status !== 'ready' && (
          <Button variant="danger" className="!px-3 !py-2.5 text-sm" disabled={busy} onClick={() => onAction(order, 'rejected')}>Reject</Button>
        )}
        {actions.map((a) => (
          <Button key={a.to} className={`flex-1 !py-2.5 ${a.to === 'ready' ? '!bg-ok' : ''}`} loading={busy} onClick={() => onAction(order, a.to)}>
            {a.label}
          </Button>
        ))}
      </div>
    </Card>
  );
}

// ---------- Orders tab ----------
function OrdersTab({ stall }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');
  const [newIds, setNewIds] = useState([]);
  const known = useRef(null); // order ids we have already seen

  const load = useCallback(() => {
    api(`/vendor/stalls/${stall.id}/orders`).then((d) => {
      const ids = d.active.map((o) => o.id);
      if (known.current) {
        const fresh = d.active.filter((o) => !known.current.has(o.id) && o.status === 'placed');
        if (fresh.length) {
          setNewIds(fresh.map((o) => o.id));
          setToast(`New order ${fresh.map((o) => '#' + o.order_no).join(', ')}`);
          navigator.vibrate?.(150);
          setTimeout(() => setToast(''), 4000);
        }
      }
      known.current = new Set([...(known.current || []), ...ids]);
      setData(d); setError('');
    }).catch((e) => setError(e.message));
  }, [stall.id]);
  useEffect(() => { known.current = null; setData(null); load(); }, [load]);
  usePolling(load, 3000);

  async function changeStatus(order, status, why) {
    if (status === 'rejected' && !why) { setRejecting(order); setReason(''); return; }
    setBusyId(order.id);
    try {
      await api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status, reason: why } });
      setRejecting(null);
      load();
    } catch (e) {
      setToast(e.message); setTimeout(() => setToast(''), 4000);
      load();
    } finally {
      setBusyId(null);
    }
  }

  if (!data && error) return <ErrorBox onRetry={load}>{error}</ErrorBox>;
  if (!data) return <FullPageSpinner />;

  // Orders booked for a later pickup time wait in "Scheduled" until 15 minutes before their slot
  const scheduled = data.active.filter((o) => o.status === 'placed' && !o.is_due);
  const groups = [
    ['New', data.active.filter((o) => o.status === 'placed' && o.is_due)],
    ['Preparing', data.active.filter((o) => o.status === 'preparing')],
    ['Ready for pickup', data.active.filter((o) => o.status === 'ready')],
  ];

  return (
    <>
      {toast && (
        <div className="fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white shadow-lg [animation:pop_.2s_ease-out]">{toast}</div>
      )}
      {error && <p className="mb-2 text-center text-xs text-muted">Connection problem, retrying…</p>}
      {data.active.length === 0 && (
        <Card className="mb-5"><EmptyState icon="🧑‍🍳" title="No active orders">New orders appear here automatically.</EmptyState></Card>
      )}
      <div className="md:grid md:grid-cols-3 md:items-start md:gap-5">
        {groups.map(([title, list]) => (
          <section key={title} className={`mb-5 ${list.length ? '' : 'hidden md:block'}`}>
            <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-muted">{title} <span className="text-faint">({list.length})</span></h2>
            <div className="space-y-3">
              {list.map((o) => <OrderCard key={o.id} order={o} busy={busyId === o.id} isNew={newIds.includes(o.id)} onAction={changeStatus} />)}
              {list.length === 0 && <p className="rounded-card border border-dashed border-line p-4 text-center text-sm text-faint">None</p>}
            </div>
          </section>
        ))}
      </div>

      {scheduled.length > 0 && (
        <section className="mb-5" data-testid="scheduled-orders">
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-muted">Scheduled for later <span className="text-faint">({scheduled.length})</span></h2>
          <p className="mb-2 text-xs text-muted">Students picked a pickup time. Each order moves to New 15 minutes before its time. You can also start one early.</p>
          <div className="grid gap-3 md:grid-cols-3">
            {scheduled.map((o) => <OrderCard key={o.id} order={o} busy={busyId === o.id} isNew={false} onAction={changeStatus} />)}
          </div>
        </section>
      )}

      {data.done.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-semibold text-muted">Completed & rejected ({data.done.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-card border border-line bg-white px-4 text-sm">
            {data.done.map((o) => (
              <li key={o.id} className="flex items-center justify-between py-2.5">
                <span><b>#{o.order_no}</b> <span className="text-muted">· ₹{o.total}</span></span>
                {o.status === 'collected' ? <Chip tone="green">Collected</Chip> : <span title={o.reject_reason}><Chip tone="red">Rejected</Chip></span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Reject with reason */}
      <BottomSheet open={Boolean(rejecting)} onClose={() => setRejecting(null)}>
        <h2 className="text-xl font-extrabold">Reject order #{rejecting?.order_no}?</h2>
        <p className="mt-1 text-sm text-muted">The student will see this reason.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {REJECT_REASONS.map((r) => (
            <button key={r} onClick={() => setReason(r)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${reason === r ? 'border-ink bg-ink text-white' : 'border-line'}`}>{r}</button>
          ))}
        </div>
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={140} placeholder="Or type a reason"
          className="mt-3 w-full rounded-xl border border-line px-3 py-3 outline-none focus:border-brand" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => setRejecting(null)}>Cancel</Button>
          <Button className="!bg-nonveg" disabled={!reason.trim()} loading={busyId === rejecting?.id}
            onClick={() => changeStatus(rejecting, 'rejected', reason.trim())}>Reject order</Button>
        </div>
      </BottomSheet>
    </>
  );
}

// ---------- Menu tab: sold-out switches ----------
function MenuTab({ stall }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/vendor/stalls/${stall.id}/items`).then((d) => { setItems(d.items); setError(''); }).catch((e) => setError(e.message));
  }, [stall.id]);
  useEffect(() => { load(); }, [load]);

  async function toggle(item, available) {
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, is_available: available ? 1 : 0 } : i))); // update screen right away
    try {
      await api(`/vendor/items/${item.id}/availability`, { method: 'PATCH', body: { is_available: available } });
    } catch (e) {
      setError(e.message); load(); // undo on failure
    }
  }

  if (!items && error) return <ErrorBox onRetry={load}>{error}</ErrorBox>;
  if (!items) return <FullPageSpinner />;
  if (!items.length) {
    return (
      <Card><EmptyState icon="📋" title="No published items yet">
        <Link to={`/vendor/menu/${stall.id}`} className="font-semibold text-brand">Add or import your menu →</Link>
      </EmptyState></Card>
    );
  }

  const soldOut = items.filter((i) => !i.is_available).length;
  return (
    <>
      <p className="mb-3 text-sm text-muted">Turn an item off when it runs out. Students see it as <b>Sold out</b> within a few seconds.</p>
      {error && <div className="mb-3"><ErrorBox>{error}</ErrorBox></div>}
      <Card className="divide-y divide-line px-4 md:grid md:grid-cols-2 md:gap-x-10 md:divide-y-0 md:px-6 md:py-2 lg:grid-cols-3">
        {items.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-3 py-3 md:border-b md:border-line">
            <div className="min-w-0">
              <div className="flex items-center gap-2"><VegDot veg={i.is_veg} size={12} /><span className={`truncate font-semibold ${i.is_available ? '' : 'text-faint line-through'}`}>{i.name}</span></div>
              <p className="text-sm text-muted">₹{i.price} · {i.is_available ? <span className="text-ok">In stock</span> : <span className="font-semibold text-nonveg">Sold out</span>}</p>
            </div>
            <Toggle on={Boolean(i.is_available)} onChange={(v) => toggle(i, v)} label={`${i.name} in stock`} />
          </div>
        ))}
      </Card>
      {soldOut > 0 && <p className="mt-2 text-center text-xs text-muted">{soldOut} item{soldOut > 1 ? 's' : ''} sold out</p>}
    </>
  );
}

// ---------- Page ----------
export default function VendorHome() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [stallId, setStallId] = useState(null);
  const [tab, setTab] = useState('orders');

  const load = useCallback(() => {
    api('/vendor/dashboard').then((d) => {
      setData(d);
      setStallId((id) => id ?? d.stalls[0]?.id ?? null);
    }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  usePolling(load, 10000); // picks up "approved" status and order counts

  const stall = data?.stalls.find((s) => s.id === stallId);

  async function setOpen(open) {
    setData((d) => ({ ...d, stalls: d.stalls.map((s) => (s.id === stall.id ? { ...s, is_open: open ? 1 : 0 } : s)) }));
    try { await api(`/vendor/stalls/${stall.id}/open`, { method: 'PATCH', body: { is_open: open } }); }
    catch (e) { setError(e.message); load(); }
  }

  return (
    <AppShell title="Stall dashboard" width="wide">
      <div className="p-4 pb-10 md:p-8">
        {error && !data && <ErrorBox onRetry={load}>{error}</ErrorBox>}
        {!data && !error && <FullPageSpinner />}

        {data && data.stalls.length === 0 && (
          <>
            <h1 className="mb-3 text-xl font-bold">Hi {user.name.split(' ')[0]} 👋</h1>
            <Card className="p-2">
              <EmptyState icon="🏪" title="You don't have a stall yet">
                Register your society (optional), create your stall, and import a menu from Swiggy.
              </EmptyState>
              <Link to="/vendor/setup" className="mx-2 mb-2 block rounded-xl bg-brand py-3 text-center font-semibold text-white">Set up your stall</Link>
            </Card>
          </>
        )}

        {stall && (
          <>
            {data.stalls.length > 1 && (
              <select value={stallId} onChange={(e) => setStallId(Number(e.target.value))} className="mb-3 w-full rounded-xl md:max-w-sm border border-line bg-white px-3 py-2 font-semibold">
                {data.stalls.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}

            {/* Stall header */}
            <Card className="p-4 md:p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-extrabold md:text-2xl">{stall.name}</h1>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    {stall.status === 'approved' && <Rating avg={stall.avg_rating} count={stall.review_count} />}
                    {stall.tag}{stall.society_name ? ` · by ${stall.society_name}` : ' · Outside vendor'}
                  </p>
                </div>
                <Chip tone={STATUS_TONE[stall.status]}>{stall.status === 'approved' ? 'Live' : stall.status}</Chip>
              </div>
              {stall.status === 'approved' ? (
                <>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-sm font-semibold">{stall.is_open ? 'Open: taking orders' : 'Closed: not taking orders'}</span>
                    <Toggle on={Boolean(stall.is_open)} onChange={setOpen} label="Stall open" />
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    Sales ₹{stall.food_total} · <b className="text-ink">you get ₹{stall.vendor_payout}</b> <span className="text-xs">(after 7% Swiggy + 3% organiser · illustrative figures)</span>
                  </p>
                  {stall.review_count >= 2 && <ReviewSummary stallId={stall.id} compact />}
                </>
              ) : (
                <div className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
                  <p className="font-semibold text-brand">
                    {stall.status === 'pending' ? 'Students can\'t see your stall yet. It needs two approvals:' : 'This stall was not approved:'}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    <li>{STEP_ICON[stall.organiser_status]} Organiser: a space at the fest</li>
                    <li>{STEP_ICON[stall.swiggy_status]} Swiggy team: food licence check{stall.fssai_no ? ` (FSSAI ${stall.fssai_no})` : ''}</li>
                  </ul>
                  {stall.swiggy_status === 'rejected' && stall.swiggy_note && <p className="mt-1.5 text-nonveg">Swiggy team: {stall.swiggy_note}</p>}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2 md:max-w-lg">
                <Link to={`/vendor/menu/${stall.id}`} className="rounded-xl border border-line py-2 text-center text-sm font-semibold">✏️ Edit menu</Link>
                <Link to="/vendor/setup" className="rounded-xl border border-line py-2 text-center text-sm font-semibold">🏛 Society / new stall</Link>
              </div>
              {stall.status === 'approved' && (
                <Link to={`/board/${stall.id}`} target="_blank" className="mt-3 block rounded-xl bg-surface py-2 text-center text-sm font-semibold md:max-w-lg">
                  📺 Open live board (for a screen at your stall) ↗
                </Link>
              )}
            </Card>

            <StallExtras stall={stall} onChange={load} />

            {/* Tabs */}
            <div className="mt-4 grid grid-cols-3 rounded-xl bg-surface p-1 text-sm font-semibold md:mt-6 md:max-w-lg">
              {[['orders', `Orders${stall.active_orders ? ` (${stall.active_orders})` : ''}`], ['menu', 'Menu & stock'], ['loyalty', '🎁 Loyalty']].map(([key, label]) => (
                <button key={key} onClick={() => setTab(key)}
                  className={`rounded-lg py-2 ${tab === key ? 'bg-white shadow-sm' : 'text-muted'}`}>{label}</button>
              ))}
            </div>
            <div className="mt-4">
              {tab === 'orders' ? <OrdersTab stall={stall} /> : tab === 'loyalty' ? <VendorLoyalty stall={stall} /> : <MenuTab stall={stall} />}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

// Stall photos (students and the Swiggy team see them) and "minutes per order" (used for students' wait times)
function StallExtras({ stall, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prep, setPrep] = useState(stall.prep_minutes);
  useEffect(() => { setPrep(stall.prep_minutes); }, [stall.id, stall.prep_minutes]);

  async function savePrep(m) {
    const v = Math.max(1, Math.min(60, m));
    setPrep(v); setError('');
    try { await api(`/vendor/stalls/${stall.id}/prep`, { method: 'PATCH', body: { prep_minutes: v } }); onChange(); }
    catch (e) { setError(e.message); setPrep(stall.prep_minutes); }
  }
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setError('');
    try {
      const image = await shrinkPhoto(file);
      await api(`/vendor/stalls/${stall.id}/photos`, { method: 'POST', body: { image } });
      onChange();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function remove(id) {
    setError('');
    try { await api(`/vendor/photos/${id}`, { method: 'DELETE' }); onChange(); }
    catch (err) { setError(err.message); }
  }

  const ids = stall.photo_ids || [];
  return (
    <Card className="mt-3 grid gap-4 p-4 md:grid-cols-2 md:p-6">
      <div>
        <h2 className="font-extrabold">📷 Stall photos <span className="text-sm font-semibold text-muted">({ids.length}/4)</span></h2>
        <p className="text-xs text-muted">Students see them on your stall. The Swiggy team uses them for the food check.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {ids.map((id) => (
            <div key={id} className="relative">
              <img src={photoUrl(stall.id, id)} alt="Your stall" className="h-20 w-28 rounded-xl border border-line object-cover" />
              <button onClick={() => remove(id)} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-xs font-bold text-white" aria-label="Remove photo">✕</button>
            </div>
          ))}
          {ids.length < 4 && (
            <label className={`grid h-20 w-28 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-brand/50 text-center text-xs font-semibold text-brand ${busy ? 'opacity-60' : ''}`}>
              {busy ? 'Uploading…' : <>＋ Add photo</>}
              <input type="file" accept="image/*" className="hidden" onChange={upload} disabled={busy} />
            </label>
          )}
        </div>
      </div>
      <div>
        <h2 className="font-extrabold">🕒 Minutes per order</h2>
        <p className="text-xs text-muted">About how long one order takes you. Students see their wait time from this and the number of orders ahead.</p>
        <div className="mt-2 flex items-center gap-3">
          <button onClick={() => savePrep(prep - 1)} className="h-9 w-9 rounded-lg border border-line text-lg font-bold" aria-label="One minute less">−</button>
          <span className="w-16 text-center text-xl font-extrabold">{prep} min</span>
          <button onClick={() => savePrep(prep + 1)} className="h-9 w-9 rounded-lg border border-line text-lg font-bold" aria-label="One minute more">＋</button>
        </div>
        {stall.status === 'approved' && (
          <p className="mt-2 text-sm text-muted">
            Right now: <b className="text-ink">{stall.queue_count} order{stall.queue_count === 1 ? '' : 's'} waiting</b> · a new order waits <b className="text-ink">about {stall.wait_minutes} min</b>
          </p>
        )}
      </div>
      {error && <div className="md:col-span-2"><ErrorBox>{error}</ErrorBox></div>}
    </Card>
  );
}
