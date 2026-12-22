// S4: Cart & checkout. Checks login + event registration (NEW-2), then a
// SIMULATED "Demo payment" (no money moves), then creates the order.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import RegisterSheet from '../components/RegisterSheet.jsx';
import { Button, Card, EmptyState, ErrorBox, Spinner } from '../components/ui.jsx';
import { BottomSheet, PickupPicker, QtyStepper, VegDot, WaitInfo, pickupTime } from '../components/food.jsx';
import { priceWithLoyalty, useLoyaltyCard } from '../components/Loyalty.jsx';

export default function CartPage() {
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const slug = cart.cart.stall?.event_slug;

  const [eventInfo, setEventInfo] = useState(null); // { event, registered }
  const [showRegister, setShowRegister] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [soldOutIds, setSoldOutIds] = useState([]);
  const [slots, setSlots] = useState(null); // pickup slots for this stall
  const [pickupAt, setPickupAt] = useState(null); // null = as soon as possible
  const [rewardId, setRewardId] = useState(null); // a loyalty reward to use on this order

  const loadEvent = useCallback(() => {
    if (!slug) return;
    api(`/events/${slug}`).then(setEventInfo).catch((e) => setError(e.message));
  }, [slug]);
  useEffect(() => { loadEvent(); }, [loadEvent, user]);
  usePolling(loadEvent, 8000); // keeps the queue and wait time fresh
  const stallId = cart.cart?.stall?.id;
  const loadSlots = useCallback(() => {
    if (!stallId) return;
    api(`/stalls/${stallId}/slots`).then((d) => setSlots(d.slots)).catch(() => {});
  }, [stallId]);
  useEffect(() => { loadSlots(); }, [loadSlots]);
  usePolling(loadSlots, 30000);
  const [loyalty, loadLoyalty] = useLoyaltyCard(stallId);

  async function placeOrder() {
    setPaying(true); setError('');
    await new Promise((r) => setTimeout(r, 1200)); // pretend the payment is processing
    try {
      const d = await api('/orders', {
        method: 'POST',
        body: { stall_id: cart.cart.stall.id, items: cart.lines.map((l) => ({ item_id: l.id, qty: l.qty })), pickup_at: pickupAt, reward_id: rewardId },
      });
      cart.clear();
      navigate(`/orders/${d.order.id}?new=1`, { replace: true });
    } catch (e) {
      setShowPay(false);
      setError(e.message);
      if (e.data?.code === 'SOLD_OUT') setSoldOutIds(e.data.sold_out_ids || []);
      if (e.data?.code === 'NOT_REGISTERED') loadEvent();
      if (e.data?.code === 'SLOT_FULL' || e.data?.code === 'BAD_SLOT') { setPickupAt(null); loadSlots(); }
      if (e.data?.code === 'REWARD_GONE') { setRewardId(null); loadLoyalty(); }
    } finally {
      setPaying(false);
    }
  }

  if (!cart.count) {
    return (
      <AppShell width="medium">
        <EmptyState icon="🛒" title="Your cart is empty">
          <Link to="/" className="font-semibold text-brand">Browse stalls</Link>
        </EmptyState>
      </AppShell>
    );
  }

  const isStudent = user?.role === 'student';
  const fee = eventInfo?.fees?.platform_fee ?? 3; // flat platform fee per order (kept by Swiggy, simulated)
  const price = priceWithLoyalty(loyalty, cart.total, rewardId); // loyalty discounts (the server checks them again)
  const toPay = price.total + fee;
  const registered = eventInfo?.registered;
  const live = eventInfo?.stalls?.find((s) => s.id === cart.cart.stall.id); // queue + wait time right now
  const hasSoldOut = cart.lines.some((l) => soldOutIds.includes(l.id));

  return (
    <AppShell width="medium">
      <div className="p-4 pb-40 md:p-8 md:pb-8">
        <Link to={`/e/${slug}/s/${cart.cart.stall.id}`} className="text-sm font-semibold text-muted">← Back to menu</Link>
        <h1 className="mt-2 text-2xl font-extrabold">Your cart</h1>
        <p className="text-sm text-muted">from <b className="text-ink">{cart.cart.stall.name}</b> · pick up at the stall</p>
        {live?.is_open && !pickupAt ? <div className="mt-3"><WaitInfo minutes={live.wait_minutes} queue={live.queue_count} prep={live.prep_minutes} stallName={live.name} /></div> : null}
        {live?.is_open ? <PickupPicker slots={slots} value={pickupAt} onChange={setPickupAt} waitMinutes={live.wait_minutes} /> : null}

        <Card className="mt-4 divide-y divide-line px-4">
          {cart.lines.map((l) => {
            const gone = soldOutIds.includes(l.id);
            return (
              <div key={l.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><VegDot veg={l.is_veg} size={12} /><span className="truncate font-semibold">{l.name}</span></div>
                  <p className="text-sm text-muted">₹{l.price} × {l.qty} = <b className="text-ink">₹{l.price * l.qty}</b></p>
                  {gone && (
                    <button onClick={() => { cart.setQty(l.id, 0); setSoldOutIds(soldOutIds.filter((x) => x !== l.id)); setError(''); }}
                      className="mt-1 text-xs font-bold text-nonveg underline">Sold out: remove</button>
                  )}
                </div>
                <QtyStepper qty={l.qty} onChange={(q) => cart.setQty(l.id, q)} onAdd={() => {}} />
              </div>
            );
          })}
        </Card>

        <Card className="mt-3 p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">Item total</span><span>₹{cart.total}</span></div>
          {price.discount > 0 && (
            <div className="mt-1 flex justify-between text-ok" data-testid="loyalty-discount"><span>🎁 {loyalty.tier.label} discount ({price.percent}%)</span><span>−₹{price.discount}</span></div>
          )}
          {price.rewardDiscount > 0 && (
            <div className="mt-1 flex justify-between text-ok"><span>🎁 Reward used</span><span>−₹{price.rewardDiscount}</span></div>
          )}
          <div className="mt-1 flex justify-between"><span className="text-muted">Platform fee</span><span>₹{fee}</span></div>
          <div className="mt-1 flex justify-between"><span className="text-muted">Pickup fee</span><span className="text-ok">FREE</span></div>
          <div className="mt-3 flex justify-between border-t border-line pt-3 text-base font-extrabold"><span>To pay</span><span>₹{toPay}</span></div>
        </Card>

        {loyalty?.rewards?.length > 0 && (
          <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-card border border-brand/40 bg-brand-soft p-3 text-sm" data-testid="use-reward">
            <input type="checkbox" className="h-5 w-5 accent-brand" checked={!!rewardId}
              onChange={(e) => setRewardId(e.target.checked ? loyalty.rewards[0].id : null)} />
            <span><b>Use my ₹{loyalty.rewards[0].amount} reward</b> (code {loyalty.rewards[0].code})<span className="block text-xs text-muted">Or keep it and show the code at the counter next time.</span></span>
          </label>
        )}
        {loyalty?.on && !loyalty.tier && loyalty.next_tier && (
          <p className="mt-3 text-xs text-muted">🎁 This order is a stamp on your loyalty card. {loyalty.next_tier.orders_to_go} more collected order{loyalty.next_tier.orders_to_go > 1 ? 's' : ''} here and you get {loyalty.next_tier.percent}% off.</p>
        )}

        {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
      </div>

      {/* Bottom action: log in -> register -> demo payment */}
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-line bg-white p-4 md:sticky md:max-w-none md:rounded-b-card md:px-8">
        {!user && (
          <Link to="/login?next=/cart" className="block rounded-xl bg-brand py-3 text-center font-semibold text-white">Log in to place order</Link>
        )}
        {user && !isStudent && <p className="text-center text-sm text-muted">Only student accounts can place orders.</p>}
        {isStudent && !eventInfo && <div className="flex justify-center py-2 text-brand"><Spinner /></div>}
        {isStudent && eventInfo && !registered && (
          <>
            <p className="mb-2 text-center text-sm text-muted">You need to register for <b className="text-ink">{eventInfo.event.name}</b> before ordering.</p>
            <Button className="w-full" onClick={() => setShowRegister(true)}>Register for this event</Button>
          </>
        )}
        {isStudent && registered && (
          <Button className="w-full" disabled={hasSoldOut} onClick={() => setShowPay(true)}>
            Pay ₹{toPay} · Demo payment
          </Button>
        )}
      </div>

      {eventInfo && (
        <RegisterSheet open={showRegister} onClose={() => setShowRegister(false)} event={eventInfo.event}
          onRegistered={() => { setShowRegister(false); loadEvent(); setError(''); }} />
      )}

      {/* SIMULATED payment screen */}
      <BottomSheet open={showPay} onClose={() => !paying && setShowPay(false)}>
        <div className="mb-3 inline-flex items-center gap-1 rounded-full bg-[#fff6d6] px-2.5 py-1 text-xs font-bold text-[#8a6400]">
          ⚠ DEMO PAYMENT · no real money is charged
        </div>
        <h2 className="text-xl font-extrabold">Pay {cart.cart.stall.name}</h2>
        <p className="text-3xl font-extrabold">₹{toPay}</p>
        <p className="mt-1 text-sm text-muted">Pickup: <b className="text-ink">{pickupAt ? pickupTime(pickupAt) : 'as soon as possible'}</b></p>
        <div className="mt-4 space-y-2">
          {['UPI (demo)', 'Card (demo)'].map((m, i) => (
            <div key={m} className={`flex items-center justify-between rounded-xl border p-3 text-sm font-semibold ${i === 0 ? 'border-brand bg-brand-soft' : 'border-line text-muted'}`}>
              {m}<span className={`h-4 w-4 rounded-full border-2 ${i === 0 ? 'border-brand bg-brand' : 'border-line'}`} />
            </div>
          ))}
        </div>
        <Button className="mt-5 w-full" loading={paying} onClick={placeOrder}>
          {paying ? 'Processing demo payment…' : `Pay ₹${toPay}`}
        </Button>
        <p className="mt-2 text-center text-xs text-faint">Prototype: payment is simulated.</p>
      </BottomSheet>
    </AppShell>
  );
}
