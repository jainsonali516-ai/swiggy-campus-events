// /api/orders/*: placing and viewing campus orders. (Vendor status changes arrive in Phase 4.)
import { Router } from 'express';
import { db, transaction, waitMinutes, DUE } from '../db.js';
import { slotsFor } from '../slots.js';
import { requireAuth, requireRole } from '../auth.js';
import { notifyOrderReady } from '../push.js';
import { splitFor } from '../fees.js';
import { priceOrder, stampCollected, cardFor } from '../loyalty.js';

const router = Router();

// Loads one order with its items and stall, in the shape the frontend uses.
export function loadOrder(id) {
  const order = db.prepare(`
    SELECT o.id, o.order_no, o.status, o.total, o.discount, o.reward_discount, o.platform_fee, o.reject_reason, o.pickup_at, o.created_at, o.updated_at,
           ${DUE('o')} AS is_due,
           o.student_id, o.stall_id, s.name AS stall_name, s.owner_id AS stall_owner_id,
           e.slug AS event_slug, e.name AS event_name
    FROM orders o JOIN stalls s ON s.id = o.stall_id JOIN events e ON e.id = s.event_id
    WHERE o.id = ?`).get(id);
  if (!order) return null;
  order.items = db.prepare('SELECT item_id, name_snapshot AS name, price_snapshot AS price, qty FROM order_items WHERE order_id = ?').all(id);
  order.review = db.prepare('SELECT rating, comment, created_at FROM reviews WHERE order_id = ?').get(id) || null;
  // While the order is waiting: how many orders at this stall are ahead of it, and about how long until it's ready
  // (An order booked for a later pickup slot joins the queue 15 minutes before its slot.)
  order.is_due = Boolean(order.is_due);
  if ((order.status === 'placed' || order.status === 'preparing') && (order.is_due || order.status === 'preparing')) {
    order.orders_ahead = db.prepare(`SELECT COUNT(*) AS n FROM orders q
      WHERE q.stall_id = ? AND q.status IN ('placed','preparing') AND ${DUE('q')} AND q.id < ?`).get(order.stall_id, order.id).n;
    const prep = db.prepare('SELECT prep_minutes FROM stalls WHERE id = ?').get(order.stall_id).prep_minutes;
    order.prep_minutes = prep;
    order.wait_minutes = waitMinutes(order.orders_ahead, prep);
  }
  return order;
}

// POST /api/orders  { stall_id, items: [{ item_id, qty }], pickup_at?, reward_id? }
// pickup_at: one of the slots from GET /api/stalls/:id/slots, or empty for "as soon as possible".
// Loyalty (loyalty.js): the Regular/Loyal discount is applied here on the server; reward_id uses
// one of the student's own ₹30 rewards for this stall.
// Payment is SIMULATED ("Demo payment"): nothing is charged.
router.post('/', requireRole('student'), (req, res) => {
  const stallId = Number(req.body?.stall_id);
  const lines = Array.isArray(req.body?.items) ? req.body.items : [];

  const stall = db.prepare('SELECT * FROM stalls WHERE id = ?').get(stallId);
  if (!stall || stall.status !== 'approved') return res.status(404).json({ error: 'This stall is not available' });
  if (!stall.is_open) return res.status(409).json({ error: `${stall.name} is closed right now`, code: 'STALL_CLOSED' });

  // NEW-2: only students registered for this event can order (checked here, on the server)
  const registered = db.prepare('SELECT 1 FROM event_registrations WHERE event_id = ? AND student_id = ?').get(stall.event_id, req.user.id);
  if (!registered) {
    return res.status(403).json({ error: 'Please register for this event before ordering', code: 'NOT_REGISTERED' });
  }

  // Validate the cart: 1-20 of each item, items must belong to this stall
  if (lines.length === 0) return res.status(400).json({ error: 'Your cart is empty' });
  const qtyById = new Map();
  for (const l of lines) {
    const id = Number(l?.item_id);
    const qty = Number(l?.qty);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return res.status(400).json({ error: 'Invalid quantity in cart' });
    }
    qtyById.set(id, (qtyById.get(id) || 0) + qty);
  }
  const ids = [...qtyById.keys()];
  const menu = db.prepare(`SELECT * FROM menu_items WHERE stall_id = ? AND is_draft = 0 AND id IN (${ids.map(() => '?').join(',')})`)
    .all(stallId, ...ids);
  if (menu.length !== ids.length) {
    return res.status(400).json({ error: 'Some items are no longer on this menu. Please refresh.', code: 'ITEM_MISSING' });
  }

  // Item sold out between "add to cart" and checkout -> block the order and say which
  const soldOut = menu.filter((m) => !m.is_available);
  if (soldOut.length) {
    return res.status(409).json({
      error: `Sorry, ${soldOut.map((m) => m.name).join(', ')} just sold out. Remove ${soldOut.length > 1 ? 'them' : 'it'} to continue.`,
      code: 'SOLD_OUT',
      sold_out_ids: soldOut.map((m) => m.id),
    });
  }

  // Pickup slot (optional): must be one of the offered slots and still have room
  const pickupAt = req.body?.pickup_at ? String(req.body.pickup_at) : null;
  if (pickupAt) {
    const slot = slotsFor(stall).slots.find((x) => x.at === pickupAt);
    if (!slot) return res.status(400).json({ error: 'That pickup time is no longer available. Please pick another.', code: 'BAD_SLOT' });
    if (slot.full) return res.status(409).json({ error: 'That pickup time just filled up. Please pick another.', code: 'SLOT_FULL' });
  }

  // Prices always come from the database, never from the browser
  const foodTotal = menu.reduce((sum, m) => sum + m.price * qtyById.get(m.id), 0);
  const price = priceOrder({ studentId: req.user.id, stall, foodTotal, rewardId: req.body?.reward_id });
  if (price.error) return res.status(409).json({ error: price.error, code: 'REWARD_GONE' });
  const total = price.total; // what the student pays for the food, after loyalty discounts

  const orderId = transaction(() => {
    const seq = db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM orders WHERE stall_id = ?').get(stallId).n;
    const orderNo = `${stall.order_prefix}-${String(seq).padStart(3, '0')}`; // e.g. A-014
    // Money split (simulated): platform fee + Swiggy commission, organiser share, vendor payout
    const split = splitFor(total);
    const id = Number(db.prepare(`INSERT INTO orders (stall_id, student_id, seq, order_no, status, total,
        platform_fee, swiggy_commission, organiser_share, vendor_payout, pickup_at, discount, reward_discount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(stallId, req.user.id, seq, orderNo, 'placed', total,
        split.platform_fee, split.swiggy_commission, split.organiser_share, split.vendor_payout, pickupAt,
        price.discount, price.reward_discount).lastInsertRowid);
    if (price.reward) {
      const used = db.prepare(`UPDATE loyalty_rewards SET status = 'used', used_where = 'app', used_order_id = ?, used_at = datetime('now')
        WHERE id = ? AND status = 'active'`).run(id, price.reward.id);
      if (used.changes !== 1) throw Object.assign(new Error('That reward was just used. Please refresh.'), { status: 409 });
    }
    const insItem = db.prepare('INSERT INTO order_items (order_id, item_id, name_snapshot, price_snapshot, qty) VALUES (?, ?, ?, ?, ?)');
    for (const m of menu) insItem.run(id, m.id, m.name, m.price, qtyById.get(m.id)); // snapshot name + price
    return id;
  });

  res.status(201).json({ order: loadOrder(orderId), payment: { simulated: true, label: 'Demo payment' } });
});

// Which status changes a vendor may make (anything else is refused)
const NEXT = {
  placed: ['preparing', 'rejected'],
  preparing: ['ready', 'rejected'],
  ready: ['collected'],
  collected: [],
  rejected: [],
};

// PATCH /api/orders/:id/status  { status, reason? }: vendor of THIS stall only.
// Reject needs a reason (the student sees it). Going to "ready" sends a push notification.
router.patch('/:id/status', requireRole('vendor'), async (req, res) => {
  const order = db.prepare(`SELECT o.*, s.owner_id FROM orders o JOIN stalls s ON s.id = o.stall_id WHERE o.id = ?`)
    .get(Number(req.params.id));
  if (!order || order.owner_id !== req.user.id) return res.status(404).json({ error: 'Order not found' });

  const status = req.body?.status;
  if (!NEXT[order.status]?.includes(status)) {
    return res.status(409).json({ error: `Can't change an order from "${order.status}" to "${status}"`, current: order.status });
  }
  const reason = String(req.body?.reason || '').trim().slice(0, 140);
  if (status === 'rejected' && !reason) return res.status(400).json({ error: 'Please give a reason for rejecting' });

  transaction(() => {
    db.prepare(`UPDATE orders SET status = ?, reject_reason = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(status, status === 'rejected' ? reason : null, order.id);
    // Loyalty: a rejected order gives back the reward used on it; a collected order is a stamp
    if (status === 'rejected') {
      db.prepare(`UPDATE loyalty_rewards SET status = 'active', used_where = NULL, used_order_id = NULL, used_at = NULL
        WHERE used_order_id = ?`).run(order.id);
    }
    if (status === 'collected') stampCollected(order, db.prepare('SELECT * FROM stalls WHERE id = ?').get(order.stall_id));
  });
  const updated = loadOrder(order.id);
  delete updated.stall_owner_id;

  if (status === 'ready') {
    notifyOrderReady(updated).catch((err) => console.error('[push] failed:', err.message)); // don't make the vendor wait
  }
  res.json({ order: updated });
});

// POST /api/orders/:id/review  { rating: 1-5, comment? }: the student who placed the order,
// only after collecting it, once per order. Ratings are shown on the stall list and stall page.
router.post('/:id/review', requireRole('student'), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND student_id = ?').get(Number(req.params.id), req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.status !== 'collected') return res.status(409).json({ error: 'You can review an order after you collect it' });
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Pick 1 to 5 stars' });
  const comment = String(req.body?.comment || '').trim().slice(0, 200) || null;
  if (db.prepare('SELECT 1 FROM reviews WHERE order_id = ?').get(order.id)) {
    return res.status(409).json({ error: 'You already reviewed this order' });
  }
  db.prepare('INSERT INTO reviews (order_id, stall_id, student_id, rating, comment) VALUES (?, ?, ?, ?, ?)')
    .run(order.id, order.stall_id, req.user.id, rating, comment);
  res.status(201).json({ review: db.prepare('SELECT rating, comment, created_at FROM reviews WHERE order_id = ?').get(order.id) });
});

// GET /api/orders/mine: the student's own orders, newest first
router.get('/mine', requireRole('student'), (req, res) => {
  const orders = db.prepare(`
    SELECT o.id, o.order_no, o.status, o.total, o.platform_fee, o.created_at, s.name AS stall_name,
           EXISTS (SELECT 1 FROM reviews rv WHERE rv.order_id = o.id) AS reviewed
    FROM orders o JOIN stalls s ON s.id = o.stall_id
    WHERE o.student_id = ? ORDER BY o.id DESC LIMIT 20`).all(req.user.id);
  res.json({ orders });
});

// GET /api/orders/:id: visible to the student who placed it, the stall's vendor, and organisers
router.get('/:id', requireAuth, (req, res) => {
  const order = loadOrder(Number(req.params.id));
  const u = req.user;
  const allowed = order && (
    (u.role === 'student' && order.student_id === u.id) ||
    (u.role === 'vendor' && order.stall_owner_id === u.id) ||
    u.role === 'organiser'
  );
  if (!allowed) return res.status(404).json({ error: 'Order not found' });
  delete order.stall_owner_id;
  if (u.role === 'student') {
    // Loyalty card at this stall, and the reward this order earned (if it was a 5th stamp)
    const stall = db.prepare('SELECT id, loyalty_on FROM stalls WHERE id = ?').get(order.stall_id);
    order.loyalty = cardFor(u.id, stall);
    order.reward_earned = db.prepare(`SELECT code, amount, status, expires_at FROM loyalty_rewards WHERE earned_order_id = ?`).get(order.id) || null;
  }
  res.json({ order });
});

export default router;
