// S5 + S6: Order confirmation and live status (/orders/:id).
// Big order number, collection instructions, stepper Placed -> Preparing -> Ready -> Collected.
// Polls every 4 s, so a vendor tapping "Ready" shows here within ~5 s.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import { Card, ErrorBox, FullPageSpinner } from '../components/ui.jsx';
import NotifyCard from '../components/NotifyCard.jsx';
import { StarPicker, pickupTime } from '../components/food.jsx';
import { LoyaltyCard, RewardCode } from '../components/Loyalty.jsx';

const STEPS = [
  { key: 'placed', label: 'Order placed', sub: 'Waiting for the stall to accept' },
  { key: 'preparing', label: 'Preparing', sub: 'Your food is being made' },
  { key: 'ready', label: 'Ready to collect', sub: 'Show your order number at the stall' },
  { key: 'collected', label: 'Collected', sub: 'Enjoy your food!' },
];

function timeOf(sqlDate) {
  return new Date(sqlDate.replace(' ', 'T') + 'Z').toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export default function OrderPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const isNew = params.get('new') === '1';
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [justReady, setJustReady] = useState(false); // in-app "ready" banner when it changes while watching
  const lastStatus = useRef(null);

  const load = useCallback(() => {
    api(`/orders/${id}`)
      .then((d) => {
        if (lastStatus.current && lastStatus.current !== 'ready' && d.order.status === 'ready') {
          setJustReady(true);
          navigator.vibrate?.([200, 100, 200]);
        }
        lastStatus.current = d.order.status;
        setOrder(d.order); setError('');
      })
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const finished = order && ['collected', 'rejected'].includes(order.status);
  usePolling(load, 4000, !finished);

  if (!order && error) return <AppShell width="medium"><div className="p-4 md:p-8"><ErrorBox onRetry={load}>{error}</ErrorBox></div></AppShell>;
  if (!order) return <AppShell width="medium"><FullPageSpinner /></AppShell>;

  const stepIndex = STEPS.findIndex((s) => s.key === order.status);
  const ready = order.status === 'ready';
  const rejected = order.status === 'rejected';

  return (
    <AppShell width="medium">
      <div className="space-y-3 p-4 pb-10 md:p-8">
        <Link to={`/e/${order.event_slug}`} className="text-sm font-semibold text-muted">← Back to stalls</Link>

        {isNew && order.status === 'placed' && (
          <div className="flex items-center gap-2 rounded-card bg-ok-soft px-4 py-3 text-sm font-semibold text-ok [animation:pop_.3s_ease-out]">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-ok text-white">✓</span>
            Order placed · Demo payment of ₹{order.total + (order.platform_fee || 0)} successful
          </div>
        )}

        {/* READY banner (in-app; also the fallback when push notifications are off) */}
        {ready && (
          <div className="rounded-card bg-ok p-4 text-white [animation:pop_.3s_ease-out]">
            <p className="text-lg font-extrabold">🎉 Your order is ready!</p>
            <p className="text-sm opacity-95">Go to <b>{order.stall_name}</b> and show order number <b>#{order.order_no}</b>.</p>
            {justReady && <p className="mt-1 text-xs opacity-80">Updated just now</p>}
          </div>
        )}

        {rejected && (
          <div className="rounded-card border border-nonveg/30 bg-nonveg/5 p-4">
            <p className="font-extrabold text-nonveg">Sorry, the stall couldn't take this order</p>
            {order.reject_reason && <p className="mt-1 text-sm">Reason: <b>{order.reject_reason}</b></p>}
            <p className="mt-1 text-xs text-muted">This was a demo payment, so nothing was charged.</p>
          </div>
        )}

        <div className="space-y-3 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">
        <div className="space-y-3">
        {/* Big order number */}
        <Card className={`p-5 text-center ${ready ? 'border-ok' : ''}`}>
          <p className="text-xs font-bold uppercase tracking-widest text-muted">Your order number</p>
          <p className={`mt-1 text-6xl font-extrabold tracking-tight ${rejected ? 'text-faint line-through' : ready ? 'text-ok' : 'text-ink'}`}>
            #{order.order_no}
          </p>
          <p className="mt-2 text-sm text-muted">
            {rejected ? order.stall_name : <>Go to <b className="text-ink">{order.stall_name}</b> and show order number <b className="text-ink">#{order.order_no}</b> when it's ready.</>}
          </p>
          {order.pickup_at && !rejected && order.status !== 'collected' && (
            <div className="mx-auto mt-3 max-w-sm rounded-xl border border-brand/30 bg-brand-soft p-3 text-sm" data-testid="pickup-slot">
              <p className="font-semibold">🕒 Pickup at {pickupTime(order.pickup_at)}</p>
              <p className="text-muted">{order.is_due || order.status !== 'placed' ? 'The stall is making your order for this time.' : 'The stall starts making it about 15 minutes before. Come to the stall then.'}</p>
            </div>
          )}
          {order.wait_minutes != null && (
            <div className="mx-auto mt-3 max-w-sm rounded-xl bg-surface p-3 text-sm">
              <p className="font-semibold">
                {order.orders_ahead === 0 ? 'Your order is next in line' : `${order.orders_ahead} order${order.orders_ahead === 1 ? '' : 's'} before yours`}
              </p>
              <p className="text-muted">Ready in <b className="text-ink">about {order.wait_minutes} min</b>. We'll tell you when it's ready.</p>
            </div>
          )}
        </Card>

        {/* Ask for notification permission AFTER the order is placed (FR-17) */}
        {!finished && !ready && <NotifyCard order={order} />}
        </div>
        <div className="space-y-3">

        {/* Status stepper */}
        {!rejected && (
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-extrabold">Order status</h2>
              {!finished && <span className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-ok" />Live</span>}
            </div>
            <ol>
              {STEPS.map((s, i) => {
                const done = i < stepIndex || order.status === 'collected';
                const current = i === stepIndex && order.status !== 'collected';
                return (
                  <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < STEPS.length - 1 && <span className={`absolute left-[11px] top-6 h-[calc(100%-20px)] w-0.5 ${i < stepIndex ? 'bg-ok' : 'bg-line'}`} />}
                    <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      done ? 'bg-ok text-white' : current ? `${ready ? 'bg-ok' : 'bg-brand'} text-white [animation:pulse-ring_1.4s_infinite]` : 'border-2 border-line bg-white text-faint'}`}>
                      {done ? '✓' : i + 1}
                    </span>
                    <span>
                      <span className={`block font-bold ${done || current ? 'text-ink' : 'text-faint'}`}>{s.label}</span>
                      {current && <span className="block text-sm text-muted">{s.sub}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>
        )}

        {/* Items */}
        <Card className="p-4 text-sm">
          <h2 className="mb-2 font-extrabold">Items</h2>
          {order.items.map((it) => (
            <div key={it.item_id ?? it.name} className="flex justify-between py-0.5">
              <span>{it.qty} × {it.name}</span><span>₹{it.price * it.qty}</span>
            </div>
          ))}
          {order.discount > 0 && (
            <div className="mt-1 flex justify-between text-ok"><span>🎁 Loyalty discount</span><span>−₹{order.discount}</span></div>
          )}
          {order.reward_discount > 0 && (
            <div className="mt-1 flex justify-between text-ok"><span>🎁 Reward used</span><span>−₹{order.reward_discount}</span></div>
          )}
          {order.platform_fee > 0 && (
            <div className="mt-1 flex justify-between text-muted"><span>Platform fee</span><span>₹{order.platform_fee}</span></div>
          )}
          <div className="mt-2 flex justify-between border-t border-line pt-2 font-extrabold">
            <span>Total paid <span className="font-semibold text-faint">(Demo payment)</span></span><span>₹{order.total + (order.platform_fee || 0)}</span>
          </div>
          <p className="mt-2 text-xs text-faint">Placed at {timeOf(order.created_at)}</p>
        </Card>

        {order.status === 'collected' && order.reward_earned && (
          <Card className="p-4" data-testid="reward-earned">
            <p className="font-extrabold">🎉 Your loyalty card is full: you earned ₹{order.reward_earned.amount} off!</p>
            <p className="mb-2 text-sm text-muted">Use it on your next app order here, or show this code at the {order.stall_name} counter.</p>
            {order.reward_earned.status === 'active' ? <RewardCode reward={order.reward_earned} stallName={order.stall_name} /> : <p className="text-sm text-muted">Code {order.reward_earned.code}: already used.</p>}
          </Card>
        )}
        {order.status === 'collected' && <ReviewCard order={order} onSaved={load} />}
        {order.status === 'collected' && order.loyalty?.on && <LoyaltyCard card={order.loyalty} stallName={order.stall_name} showCodes={false} />}

        {!finished && (
          <Link to={`/board/${order.stall_id}`} className="block rounded-card border border-line bg-white py-3 text-center text-sm font-semibold">
            📺 See {order.stall_name}'s live board
          </Link>
        )}
        </div>
        </div>

        {error && <p className="text-center text-xs text-muted">Connection problem, retrying…</p>}
      </div>
    </AppShell>
  );
}

// After collecting: rate the food (1-5 stars + optional comment). Once per order.
// Ratings decide the order of stalls on the event page.
function ReviewCard({ order, onSaved }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (order.review) {
    return (
      <Card className="p-4 text-sm">
        <p className="font-extrabold">Thanks for your review!</p>
        <p className="mt-1"><span className="text-lg text-[#f5b400]">{'★'.repeat(order.review.rating)}</span><span className="text-lg text-line">{'★'.repeat(5 - order.review.rating)}</span>
          {order.review.comment && <span className="text-muted"> "{order.review.comment}"</span>}</p>
      </Card>
    );
  }
  async function save() {
    setBusy(true); setError('');
    try { await api(`/orders/${order.id}/review`, { method: 'POST', body: { rating, comment } }); await onSaved(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return (
    <Card className="border-brand/40 p-4">
      <p className="font-extrabold">How was your food from {order.stall_name}?</p>
      <p className="text-xs text-muted">Your rating helps other students pick a stall.</p>
      <div className="mt-2"><StarPicker value={rating} onChange={setRating} /></div>
      {rating > 0 && (
        <>
          <textarea rows={2} maxLength={200} value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="Write a review (optional): taste, portion, waiting time…" className="mt-2 w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
          {error && <p className="mt-1 text-sm text-nonveg">{error}</p>}
          <button onClick={save} disabled={busy} className="mt-2 w-full rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-60">
            {busy ? 'Saving…' : 'Submit review'}
          </button>
        </>
      )}
    </Card>
  );
}
