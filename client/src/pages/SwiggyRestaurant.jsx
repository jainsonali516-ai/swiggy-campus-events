// NEW-3: a real Swiggy restaurant's menu (/swiggy/r/:id). ADD puts the dish in the
// team's REAL Swiggy cart. Dishes with customisations (sizes, add-ons) are not
// supported in the prototype and are shown greyed out.
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useSwiggyCart } from '../lib/useSwiggyCart.js';
import AppShell from '../components/AppShell.jsx';
import { Button, ErrorBox, Spinner } from '../components/ui.jsx';
import { BottomSheet, QtyStepper, VegDot } from '../components/food.jsx';
import { SwiggySourceLabel } from '../components/SwiggyImport.jsx';
import { SwiggyCartBar } from './SwiggyHome.jsx';

export default function SwiggyRestaurant() {
  const { id } = useParams();
  const cart = useSwiggyCart();
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  const load = useCallback(() => {
    setError('');
    api(`/swiggy/menu/${id}`).then(setMenu).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!menu) {
    return (
      <AppShell title="Order from Swiggy" width="wide">
        <div className="p-4 md:p-8">
          <Link to="/swiggy" className="text-sm font-semibold text-muted">← Restaurants</Link>
          {error ? <div className="mt-3"><ErrorBox onRetry={load}>{error}</ErrorBox></div>
            : <p className="mt-6 flex items-center justify-center gap-2 text-muted"><Spinner small /> Loading the menu from Swiggy…</p>}
        </div>
      </AppShell>
    );
  }

  const restaurant = { id: menu.restaurant.id, name: menu.restaurant.name };
  const cartHere = cart.cart?.restaurant?.id === restaurant.id;
  const categories = menu.categories
    .map((c) => ({ ...c, items: c.items.filter((i) => !vegOnly || i.is_veg) }))
    .filter((c) => c.items.length);

  return (
    <AppShell title="Order from Swiggy" width="wide">
      <div className="p-4 pb-2 md:p-8 md:pb-4">
        <Link to="/swiggy" className="text-sm font-semibold text-muted">← Restaurants</Link>
        <h1 className="mt-2 text-2xl font-extrabold leading-tight md:text-3xl">{menu.restaurant.name}</h1>
        <p className="text-sm text-muted">{menu.restaurant.cuisines?.join(', ')}{menu.restaurant.area ? ` · ${menu.restaurant.area}` : ''}</p>
        <div className="mt-2"><SwiggySourceLabel simulated={menu.simulated} notice={menu.notice} /></div>

        <button onClick={() => setVegOnly(!vegOnly)}
          className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${vegOnly ? 'border-ink bg-ink text-white' : 'border-line'}`}>
          <VegDot veg size={12} /> Veg only
        </button>
        {cart.error && <div className="mt-3"><ErrorBox>{cart.error}</ErrorBox></div>}

        {categories.map((c) => (
          <details key={c.title} open className="mt-4 md:mt-6">
            <summary className="cursor-pointer text-[15px] font-extrabold md:text-lg">{c.title} <span className="font-semibold text-faint">({c.items.length})</span></summary>
            <ul className="divide-y divide-line md:grid md:grid-cols-2 md:gap-x-10 md:divide-y-0">
              {c.items.map((it) => {
                const qty = cartHere ? cart.qtyOf(it.swiggy_id) : 0;
                const item = { menu_item_id: it.swiggy_id, name: it.name.trim(), price: it.price, is_veg: it.is_veg };
                const unavailable = !it.in_stock || it.has_options;
                return (
                  <li key={it.swiggy_id} className={`flex items-center justify-between gap-3 py-4 md:border-b md:border-line ${unavailable ? 'opacity-55' : ''}`}>
                    <div className="min-w-0">
                      <VegDot veg={it.is_veg} />
                      <p className="mt-1 font-bold leading-snug">{it.name.trim()}</p>
                      <p className="text-[15px] font-semibold">₹{it.price}</p>
                      {it.has_options && <p className="text-xs text-muted">Has size/add-on choices: not supported in this prototype</p>}
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      {it.image && <img src={it.image} alt="" loading="lazy" className="h-20 w-24 rounded-xl object-cover" />}
                      {cart.busyId === it.swiggy_id
                        ? <span className="flex h-9 w-24 items-center justify-center rounded-lg border border-line text-ok"><Spinner small /></span>
                        : <QtyStepper qty={qty} disabled={unavailable}
                            disabledLabel={!it.in_stock ? 'SOLD OUT' : 'NOT IN DEMO'}
                            onAdd={() => cart.setQty(restaurant, item, 1)}
                            onChange={(q) => cart.setQty(restaurant, item, q)} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
        ))}
      </div>
      <SwiggyCartBar cart={cart.cart} count={cart.count} />

      {/* Swiggy carts hold one restaurant at a time */}
      <BottomSheet open={Boolean(cart.conflict)} onClose={cart.cancelReplace}>
        <h2 className="text-xl font-extrabold">Replace Swiggy cart?</h2>
        <p className="mt-2 text-sm text-muted">{cart.conflict?.message} A Swiggy cart can only hold food from one restaurant.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={cart.cancelReplace}>Keep cart</Button>
          <Button loading={Boolean(cart.busyId)} onClick={cart.confirmReplace}>Replace</Button>
        </div>
      </BottomSheet>
    </AppShell>
  );
}
