// NEW-3: the Swiggy cart (/swiggy/cart). Items, quantities and the bill come straight from
// Swiggy (get_food_cart). "Place order" is a DEMO CHECKOUT: no real Swiggy order is placed.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useSwiggyCart } from '../lib/useSwiggyCart.js';
import AppShell from '../components/AppShell.jsx';
import { Button, Card, EmptyState, ErrorBox, FullPageSpinner } from '../components/ui.jsx';
import { BottomSheet, QtyStepper, VegDot } from '../components/food.jsx';
import { SwiggySourceLabel } from '../components/SwiggyImport.jsx';
import { SharedCartNote } from './SwiggyHome.jsx';

export default function SwiggyCart() {
  const cart = useSwiggyCart();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  async function demoCheckout() {
    setPlacing(true); setError('');
    try {
      const d = await api('/swiggy/demo-checkout', { method: 'POST' });
      navigate(`/swiggy/demo/${d.code}`, { replace: true });
    } catch (e) { setError(e.message); setConfirm(false); }
    finally { setPlacing(false); }
  }

  if (cart.loading) return <AppShell title="Swiggy cart" width="medium"><FullPageSpinner /></AppShell>;
  const c = cart.cart;

  if (!c?.items.length) {
    return (
      <AppShell title="Swiggy cart" width="medium">
        <div className="p-4 md:p-8">
          {cart.error && <ErrorBox onRetry={cart.refresh}>{cart.error}</ErrorBox>}
          <EmptyState icon="🛵" title="Your Swiggy cart is empty"><Link to="/swiggy" className="font-semibold text-brand">Browse restaurants</Link></EmptyState>
        </div>
      </AppShell>
    );
  }

  const restaurant = { id: c.restaurant.id, name: c.restaurant.name };
  const p = c.pricing;

  return (
    <AppShell title="Swiggy cart" width="medium">
      <div className="space-y-3 p-4 pb-36 md:p-8 md:pb-8">
        <Link to={`/swiggy/r/${c.restaurant.id}`} className="text-sm font-semibold text-muted">← Back to menu</Link>
        <div>
          <h1 className="text-2xl font-extrabold">Swiggy cart</h1>
          <p className="text-sm text-muted">from <b className="text-ink">{c.restaurant.name}</b> · delivered to the team's saved address</p>
        </div>
        <SwiggySourceLabel simulated={c.simulated} notice={c.simulated ? 'This cart is simulated (Swiggy not connected).' : ''} />

        <Card className="divide-y divide-line px-4">
          {c.items.map((i) => (
            <div key={i.menu_item_id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2"><VegDot veg={i.is_veg} size={12} /><span className="truncate font-semibold">{i.name}</span></div>
                <p className="text-sm font-bold">₹{i.total}</p>
              </div>
              <QtyStepper qty={i.quantity} onAdd={() => {}}
                onChange={(q) => cart.setQty(restaurant, { menu_item_id: i.menu_item_id, name: i.name, is_veg: i.is_veg, price: i.total / i.quantity }, q)} />
            </div>
          ))}
        </Card>

        {p && (
          <Card className="p-4 text-sm">
            <p className="mb-2 font-extrabold">Bill details <span className="font-semibold text-faint">{c.simulated ? '(simulated)' : '(from Swiggy)'}</span></p>
            <div className="flex justify-between"><span className="text-muted">Item total</span><span>₹{p.item_total}</span></div>
            <div className="mt-1 flex justify-between"><span className="text-muted">Delivery fee</span>
              <span>{p.delivery_strikeoff > p.delivery_charge && <s className="mr-1 text-faint">₹{p.delivery_strikeoff}</s>}{p.delivery_charge ? `₹${p.delivery_charge}` : <span className="text-ok">FREE</span>}</span></div>
            <div className="mt-1 flex justify-between"><span className="text-muted">Taxes & charges</span><span>₹{p.taxes_and_charges}</span></div>
            <div className="mt-3 flex justify-between border-t border-line pt-3 text-base font-extrabold"><span>To pay</span><span>₹{p.to_pay}</span></div>
          </Card>
        )}
        {(error || cart.error) && <ErrorBox>{error || cart.error}</ErrorBox>}
        <SharedCartNote simulated={c.simulated} />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-line bg-white p-4 md:sticky md:max-w-none md:rounded-b-card md:px-8">
        <Button className="w-full" onClick={() => setConfirm(true)} disabled={Boolean(cart.busyId)}>
          Place order · ₹{p?.to_pay ?? ''} <span className="font-semibold opacity-80">(Demo checkout)</span>
        </Button>
      </div>

      <BottomSheet open={confirm} onClose={() => !placing && setConfirm(false)}>
        <div className="mb-3 inline-flex items-center gap-1 rounded-full bg-[#fff6d6] px-2.5 py-1 text-xs font-bold text-[#8a6400]">
          ⚠ DEMO CHECKOUT · no real Swiggy order is placed
        </div>
        <h2 className="text-xl font-extrabold">Place this order?</h2>
        <p className="mt-1 text-sm text-muted">
          {c.simulated
            ? <>In this prototype the cart above uses saved Swiggy data, and checkout is simulated: no order is sent to {c.restaurant.name} and nothing is paid.</>
            : <>In this prototype the cart above is real (from Swiggy), but checkout is simulated: no order is sent to {c.restaurant.name},
          nothing is paid, and the Swiggy cart is cleared afterwards.</>}
        </p>
        <Button className="mt-5 w-full" loading={placing} onClick={demoCheckout}>Confirm demo order · ₹{p?.to_pay ?? ''}</Button>
      </BottomSheet>
    </AppShell>
  );
}
