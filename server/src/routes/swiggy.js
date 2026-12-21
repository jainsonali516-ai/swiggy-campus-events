// /api/swiggy/*: Swiggy MCP features.
//   Vendors/organisers: restaurant search + menu (menu import, Phase 6)
//   Students (NEW-3 "Order from Swiggy"): search + menu + the team's REAL Swiggy cart,
//   then a DEMO checkout. No real Swiggy order is ever placed: place_food_order is not
//   on the allow-list (see swiggy/client.js), and nothing here tries to call it.
import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { getMenu, searchRestaurants, swiggyMode } from '../swiggy/service.js';
import { clearCart, getCart, setItemQuantity } from '../swiggy/cart.js';

const router = Router();

// Sends a Swiggy error as JSON with a friendly message
function fail(res, err) {
  console.warn('[swiggy]', err.message, err.cause ? `(cause: ${err.cause.code || ''} ${err.cause.message || err.cause})` : '');
  res.status(err.status || 502).json({
    error: err.status ? err.message : "Couldn't reach Swiggy right now. Please try again.",
    code: err.code, cart_restaurant: err.cartRestaurant,
  });
}

// GET /api/swiggy/status: "live" (real MCP calls) or "fallback" (cached, labelled simulated)
router.get('/status', requireAuth, (req, res) => res.json({ mode: swiggyMode() }));

// GET /api/swiggy/search?q=biryani: restaurant search (read-only)
router.get('/search', requireRole('vendor', 'organiser', 'student'), async (req, res) => {
  try { res.json(await searchRestaurants(req.query.q)); } catch (err) { fail(res, err); }
});

// GET /api/swiggy/menu/:restaurantId: a restaurant's full menu (read-only)
router.get('/menu/:restaurantId', requireRole('vendor', 'organiser', 'student'), async (req, res) => {
  try { res.json(await getMenu(req.params.restaurantId)); } catch (err) { fail(res, err); }
});

// ---------------- Students: the team's shared Swiggy cart ----------------

// GET /api/swiggy/cart: the cart exactly as Swiggy returns it (items + bill)
router.get('/cart', requireRole('student'), async (req, res) => {
  try { res.json(await getCart()); } catch (err) { fail(res, err); }
});

// PUT /api/swiggy/cart/items  { restaurant: {id, name}, item: {menu_item_id, name, price, is_veg}, quantity, replace? }
router.put('/cart/items', requireRole('student'), async (req, res) => {
  const { restaurant, item, quantity, replace } = req.body || {};
  if (!restaurant?.id || !item?.menu_item_id) return res.status(400).json({ error: 'Missing restaurant or item' });
  try { res.json(await setItemQuantity({ restaurant, item, quantity, replace: Boolean(replace) })); } catch (err) { fail(res, err); }
});

// DELETE /api/swiggy/cart: empty the Swiggy cart
router.delete('/cart', requireRole('student'), async (req, res) => {
  try { res.json(await clearCart()); } catch (err) { fail(res, err); }
});

// POST /api/swiggy/demo-checkout: DEMO ONLY.
// Saves a pretend order with a fake ID, then clears the Swiggy cart. NO real order is placed.
router.post('/demo-checkout', requireRole('student'), async (req, res) => {
  try {
    const cart = await getCart();
    if (!cart.items.length) return res.status(400).json({ error: 'The Swiggy cart is empty' });
    const code = `DEMO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const total = cart.pricing?.to_pay ?? cart.items.reduce((n, i) => n + i.total, 0);
    db.prepare(`INSERT INTO swiggy_demo_orders (demo_order_code, user_id, restaurant_name, items_json, total, is_simulated)
      VALUES (?, ?, ?, ?, ?, ?)`).run(code, req.user.id, cart.restaurant?.name || 'Swiggy restaurant',
      JSON.stringify({ items: cart.items, pricing: cart.pricing }), total, cart.simulated ? 1 : 0);
    await clearCart().catch((e) => console.warn('[swiggy] could not clear cart after demo:', e.message));
    res.status(201).json({ code });
  } catch (err) { fail(res, err); }
});

// Simulated tracking: the status moves forward on a timer (seconds after "checkout")
const TIMELINE = [
  { key: 'confirmed', label: 'Order confirmed', at: 0 },
  { key: 'preparing', label: 'Preparing', at: 15 },
  { key: 'out_for_delivery', label: 'Out for delivery', at: 35 },
  { key: 'delivered', label: 'Delivered', at: 60 },
];

// GET /api/swiggy/demo-orders/:code: the demo order + its simulated timeline
router.get('/demo-orders/:code', requireRole('student'), (req, res) => {
  const o = db.prepare('SELECT * FROM swiggy_demo_orders WHERE demo_order_code = ? AND user_id = ?').get(req.params.code, req.user.id);
  if (!o) return res.status(404).json({ error: 'Demo order not found' });
  const elapsed = (Date.now() - new Date(o.created_at.replace(' ', 'T') + 'Z').getTime()) / 1000;
  const reached = TIMELINE.filter((s) => elapsed >= s.at);
  const { items, pricing } = JSON.parse(o.items_json);
  res.json({
    demo: true,
    note: 'Demo checkout: no real Swiggy order was placed.',
    code: o.demo_order_code,
    restaurant_name: o.restaurant_name,
    items, pricing, total: o.total,
    simulated_cart: Boolean(o.is_simulated),
    status: reached[reached.length - 1].key,
    timeline: TIMELINE.map((s) => ({ ...s, done: elapsed >= s.at })),
    created_at: o.created_at,
  });
});

export default router;
