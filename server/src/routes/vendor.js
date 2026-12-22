// /api/vendor/*: only vendor accounts. A vendor only ever sees and changes their OWN stall.
import { Router } from 'express';
import { db, RATING_COLS, QUEUE_COLS, DUE, waitMinutes, photoIds } from '../db.js';
import { requireRole } from '../auth.js';
import { LOYALTY, findCounterReward } from '../loyalty.js';

const router = Router();
router.use(requireRole('vendor')); // every route below is vendor-only

// Returns the stall if this vendor owns it, otherwise null
export function ownStall(stallId, userId) {
  return db.prepare('SELECT * FROM stalls WHERE id = ? AND owner_id = ?').get(Number(stallId), userId) || null;
}

// GET /api/vendor/dashboard: the vendor's stall(s) and society
router.get('/dashboard', (req, res) => {
  const stalls = db.prepare(`
    SELECT s.id, s.name, s.tag, s.status, s.organiser_status, s.swiggy_status, s.swiggy_note, s.fssai_no,
           s.is_open, s.order_prefix, s.loyalty_on, so.name AS society_name, e.slug AS event_slug, ${RATING_COLS('s')}, ${QUEUE_COLS('s')},
           (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.stall_id = s.id AND o.status != 'rejected') AS food_total,
           (SELECT COALESCE(SUM(o.vendor_payout), 0) FROM orders o WHERE o.stall_id = s.id AND o.status != 'rejected') AS vendor_payout,
           (SELECT COUNT(*) FROM orders o WHERE o.stall_id = s.id AND o.status IN ('placed','preparing','ready')) AS active_orders,
           (SELECT COUNT(*) FROM menu_items m WHERE m.stall_id = s.id AND m.is_draft = 0) AS menu_items
    FROM stalls s
    JOIN events e ON e.id = s.event_id
    LEFT JOIN societies so ON so.id = s.society_id
    WHERE s.owner_id = ? ORDER BY s.id`).all(req.user.id)
    .map((s) => ({ ...s, wait_minutes: waitMinutes(s.queue_count, s.prep_minutes), photo_ids: photoIds(s.id) }));
  const societies = db.prepare('SELECT id, name, status FROM societies WHERE owner_id = ?').all(req.user.id);
  res.json({ stalls, societies });
});

// GET /api/vendor/stalls/:id/orders: active orders (oldest first, so the queue is fair)
// plus the 20 most recently finished ones
router.get('/stalls/:id/orders', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });

  const withItems = (orders) => {
    const items = db.prepare('SELECT name_snapshot AS name, qty FROM order_items WHERE order_id = ?');
    return orders.map((o) => ({ ...o, items: items.all(o.id) }));
  };
  const cols = `o.id, o.order_no, o.status, o.total, o.reject_reason, o.discount, o.reward_discount, o.pickup_at, ${DUE('o')} AS is_due, o.created_at, o.updated_at, u.name AS student_name`;
  const active = db.prepare(`SELECT ${cols} FROM orders o JOIN users u ON u.id = o.student_id
    WHERE o.stall_id = ? AND o.status IN ('placed','preparing','ready') ORDER BY o.id ASC`).all(stall.id);
  const done = db.prepare(`SELECT ${cols} FROM orders o JOIN users u ON u.id = o.student_id
    WHERE o.stall_id = ? AND o.status IN ('collected','rejected') ORDER BY o.updated_at DESC, o.id DESC LIMIT 20`).all(stall.id);
  res.json({ active: withItems(active).map((o) => ({ ...o, is_due: Boolean(o.is_due) })), done: withItems(done) });
});

// GET /api/vendor/stalls/:id/items: the stall's published menu (for the availability toggles)
router.get('/stalls/:id/items', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const items = db.prepare('SELECT id, name, category, price, is_veg, is_available FROM menu_items WHERE stall_id = ? AND is_draft = 0 ORDER BY category, id')
    .all(stall.id);
  res.json({ items });
});

// PATCH /api/vendor/items/:id/availability  { is_available: true|false }: sold-out toggle
router.patch('/items/:id/availability', (req, res) => {
  const item = db.prepare(`SELECT m.* FROM menu_items m JOIN stalls s ON s.id = m.stall_id
    WHERE m.id = ? AND s.owner_id = ?`).get(Number(req.params.id), req.user.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const value = req.body?.is_available ? 1 : 0;
  db.prepare('UPDATE menu_items SET is_available = ? WHERE id = ?').run(value, item.id);
  res.json({ item: { ...item, is_available: value } });
});

// PATCH /api/vendor/stalls/:id/open  { is_open: true|false }: open/closed toggle
router.patch('/stalls/:id/open', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const value = req.body?.is_open ? 1 : 0;
  db.prepare('UPDATE stalls SET is_open = ? WHERE id = ?').run(value, stall.id);
  res.json({ is_open: value });
});

// PATCH /api/vendor/stalls/:id/prep  { prep_minutes }: how long one order takes (1-60 min).
// Students see the wait time worked out from this and the number of orders ahead.
router.patch('/stalls/:id/prep', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const m = Number(req.body?.prep_minutes);
  if (!Number.isInteger(m) || m < 1 || m > 60) return res.status(400).json({ error: 'Minutes per order must be a whole number from 1 to 60' });
  db.prepare('UPDATE stalls SET prep_minutes = ? WHERE id = ?').run(m, stall.id);
  res.json({ prep_minutes: m });
});

// ---------- Loyalty card (see loyalty.js) ----------
// GET /api/vendor/stalls/:id/loyalty: is it on, the rules, and how it's going
router.get('/stalls/:id/loyalty', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const perStudent = db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE stall_id = ? AND status = 'collected' GROUP BY student_id`).all(stall.id);
  const minTier = Math.min(...LOYALTY.tiers.map((t) => t.min));
  const r = db.prepare(`SELECT
      SUM(status = 'active' AND expires_at > datetime('now')) AS active,
      SUM(used_where = 'app') AS used_app, SUM(used_where = 'counter') AS used_counter, COUNT(*) AS issued
    FROM loyalty_rewards WHERE stall_id = ?`).get(stall.id);
  const d = db.prepare(`SELECT COALESCE(SUM(discount + reward_discount), 0) AS given,
      SUM(discount + reward_discount > 0) AS orders FROM orders WHERE stall_id = ? AND status != 'rejected'`).get(stall.id);
  res.json({
    on: Boolean(stall.loyalty_on),
    rules: LOYALTY,
    stats: {
      customers: perStudent.length,
      repeat_customers: perStudent.filter((p) => p.n >= 2).length,
      regulars: perStudent.filter((p) => p.n >= minTier).length,
      rewards_issued: r.issued || 0, rewards_active: r.active || 0,
      used_in_app: r.used_app || 0, used_at_counter: r.used_counter || 0,
      discount_given: d.given, discounted_orders: d.orders || 0,
    },
  });
});

// PATCH /api/vendor/stalls/:id/loyalty  { on }: start or stop the loyalty card.
// Stopping ends the Regular/Loyal discount and new rewards; codes already earned still work until they expire.
router.patch('/stalls/:id/loyalty', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const on = req.body?.on ? 1 : 0;
  db.prepare('UPDATE stalls SET loyalty_on = ? WHERE id = ?').run(on, stall.id);
  res.json({ on: Boolean(on) });
});

// Offline visit: the student shows a reward code at the counter.
// POST /api/vendor/loyalty/check  { code }: what the code is worth (only codes for this vendor's stalls)
const showReward = (r) => ({ code: r.code, amount: r.amount, status: r.status, used_where: r.used_where, used_at: r.used_at,
  expires_at: r.expires_at, expired: Boolean(r.expired), stall_name: r.stall_name, student_name: r.student_name.split(' ')[0] });
router.post('/loyalty/check', (req, res) => {
  const r = findCounterReward(req.body?.code, req.user.id);
  if (!r) return res.status(404).json({ error: 'No reward with this code at your stall. Check the letters and try again.' });
  res.json({ reward: showReward(r) });
});

// POST /api/vendor/loyalty/redeem  { code }: give the discount at the counter and mark the code used
router.post('/loyalty/redeem', (req, res) => {
  const r = findCounterReward(req.body?.code, req.user.id);
  if (!r) return res.status(404).json({ error: 'No reward with this code at your stall. Check the letters and try again.' });
  if (r.status !== 'active') return res.status(409).json({ error: 'This reward was already used', reward: showReward(r) });
  if (r.expired) return res.status(409).json({ error: 'This reward has expired', reward: showReward(r) });
  const done = db.prepare(`UPDATE loyalty_rewards SET status = 'used', used_where = 'counter', used_at = datetime('now')
    WHERE id = ? AND status = 'active'`).run(r.id);
  if (done.changes !== 1) return res.status(409).json({ error: 'This reward was already used' });
  res.json({ reward: showReward(findCounterReward(r.code, req.user.id)) });
});

// POST /api/vendor/stalls/:id/photos  { image: "data:image/jpeg;base64,..." }: add a stall photo.
// The app shrinks photos on the phone before sending, so each is small. Up to 4 photos per stall.
const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;
router.post('/stalls/:id/photos', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const count = db.prepare('SELECT COUNT(*) AS n FROM stall_photos WHERE stall_id = ?').get(stall.id).n;
  if (count >= MAX_PHOTOS) return res.status(409).json({ error: `You can add up to ${MAX_PHOTOS} photos. Remove one first.` });
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || ''));
  if (!m) return res.status(400).json({ error: 'Please choose a JPG, PNG or WebP photo' });
  const data = Buffer.from(m[2], 'base64');
  if (data.length === 0 || data.length > MAX_PHOTO_BYTES) return res.status(413).json({ error: 'This photo is too large. Please choose a smaller one.' });
  const info = db.prepare('INSERT INTO stall_photos (stall_id, mime, data) VALUES (?, ?, ?)').run(stall.id, m[1], data);
  res.status(201).json({ id: Number(info.lastInsertRowid), photo_ids: photoIds(stall.id) });
});

// DELETE /api/vendor/photos/:id: remove one of your own stall's photos
router.delete('/photos/:id', (req, res) => {
  const photo = db.prepare(`SELECT p.id, p.stall_id FROM stall_photos p JOIN stalls s ON s.id = p.stall_id
    WHERE p.id = ? AND s.owner_id = ?`).get(Number(req.params.id), req.user.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found' });
  db.prepare('DELETE FROM stall_photos WHERE id = ?').run(photo.id);
  res.json({ photo_ids: photoIds(photo.stall_id) });
});

// =====================================================================
// Onboarding (Phase 6): society registration (NEW-1), stall creation,
// menu editing, and importing a Swiggy menu as DRAFTS.
// =====================================================================

const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/vendor/societies: register a college society/club. Starts as "pending".
router.post('/societies', (req, res) => {
  const b = req.body || {};
  const f = {
    name: text(b.name, 80), college: text(b.college, 120), contact_name: text(b.contact_name, 80),
    contact_email: text(b.contact_email, 120).toLowerCase(), phone: text(b.phone, 15).replace(/\s+/g, ''),
    description: text(b.description, 300),
  };
  const errors = {};
  if (f.name.length < 2) errors.name = 'Enter the society name';
  if (f.college.length < 2) errors.college = 'Enter the college name';
  if (f.contact_name.length < 2) errors.contact_name = 'Enter a contact person';
  if (!EMAIL_RE.test(f.contact_email)) errors.contact_email = 'Enter a valid email';
  if (!/^(\+91)?[6-9]\d{9}$/.test(f.phone)) errors.phone = 'Enter a 10-digit mobile number';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  const id = Number(db.prepare(`INSERT INTO societies (name, college, contact_name, contact_email, phone, description, owner_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`).run(f.name, f.college, f.contact_name, f.contact_email, f.phone, f.description, req.user.id).lastInsertRowid);
  res.status(201).json({ society: db.prepare('SELECT * FROM societies WHERE id = ?').get(id) });
});

// GET /api/vendor/societies: the vendor's own societies (with status)
router.get('/societies', (req, res) => {
  res.json({ societies: db.prepare('SELECT * FROM societies WHERE owner_id = ? ORDER BY id DESC').all(req.user.id) });
});

// Next unused order-number letter for this event: A, B, ... Z, then AA, AB, ...
function nextPrefix(eventId) {
  const used = new Set(db.prepare('SELECT order_prefix FROM stalls WHERE event_id = ?').all(eventId).map((r) => r.order_prefix));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const a of ['', ...letters]) for (const b of letters) if (!used.has(a + b)) return a + b;
  return `S${Date.now() % 1000}`;
}

// POST /api/vendor/stalls  { name, tag, description, fssai_no, society_id|null }: starts as "pending".
// It needs two approvals: the organiser (a place at the fest) and the Swiggy team (food licence check).
router.post('/stalls', (req, res) => {
  const event = db.prepare('SELECT id FROM events ORDER BY start_date DESC LIMIT 1').get();
  if (!event) return res.status(400).json({ error: 'No event is open for stalls yet' });
  const name = text(req.body?.name, 60);
  const tag = text(req.body?.tag, 40);
  const description = text(req.body?.description, 200);
  const fssai = text(req.body?.fssai_no, 20).replace(/\s+/g, '');
  const errors = {};
  if (!/^\d{14}$/.test(fssai)) errors.fssai_no = 'Enter your 14-digit FSSAI food licence number';
  if (name.length < 2) errors.name = 'Enter your stall name';
  if (tag.length < 2) errors.tag = 'Enter the type of food, e.g. "Momos"';

  // Optional society link: must be this vendor's own APPROVED society
  let societyId = req.body?.society_id ? Number(req.body.society_id) : null;
  if (societyId) {
    const soc = db.prepare('SELECT * FROM societies WHERE id = ? AND owner_id = ?').get(societyId, req.user.id);
    if (!soc) errors.society_id = 'Society not found';
    else if (soc.status !== 'approved') errors.society_id = 'This society is not approved yet. Choose "Outside vendor" for now.';
  }
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  const id = Number(db.prepare(`INSERT INTO stalls (event_id, owner_id, society_id, name, tag, description, fssai_no, order_prefix, status, is_open)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1)`).run(event.id, req.user.id, societyId, name, tag, description, fssai, nextPrefix(event.id)).lastInsertRowid);
  res.status(201).json({ stall: db.prepare('SELECT * FROM stalls WHERE id = ?').get(id) });
});

// GET /api/vendor/stalls/:id/menu: every item INCLUDING drafts (for the menu editor)
router.get('/stalls/:id/menu', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const items = db.prepare('SELECT * FROM menu_items WHERE stall_id = ? ORDER BY is_draft DESC, category, id').all(stall.id);
  res.json({ stall: { id: stall.id, name: stall.name, status: stall.status }, items });
});

function validItem(b, { requirePrice }) {
  const f = {
    name: text(b?.name, 80),
    category: text(b?.category, 60) || 'Menu',
    price: Math.round(Number(b?.price)),
    is_veg: b?.is_veg ? 1 : 0,
  };
  const errors = {};
  if (f.name.length < 2) errors.name = 'Enter the item name';
  if (requirePrice && (!Number.isFinite(f.price) || f.price < 1 || f.price > 5000)) errors.price = 'Set a price between ₹1 and ₹5000';
  if (!Number.isFinite(f.price) || f.price < 0) f.price = 0;
  return { f, errors };
}

// POST /api/vendor/stalls/:id/items: manual add. Always works, even without Swiggy (FR-24).
router.post('/stalls/:id/items', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const { f, errors } = validItem(req.body, { requirePrice: true });
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });
  const id = Number(db.prepare(`INSERT INTO menu_items (stall_id, name, category, price, is_veg, is_available, is_draft, source)
    VALUES (?, ?, ?, ?, ?, 1, 0, 'manual')`).run(stall.id, f.name, f.category, f.price, f.is_veg).lastInsertRowid);
  res.status(201).json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) });
});

// POST /api/vendor/stalls/:id/import  { items: [{ name, category, is_veg, reference_price }] }
// Swiggy items arrive as DRAFTS with price 0: the vendor must set their OWN price before
// publishing (FR-23). Swiggy's price is only kept on screen as a reference.
router.post('/stalls/:id/import', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 60) : [];
  if (!items.length) return res.status(400).json({ error: 'Pick at least one item to import' });
  const ins = db.prepare(`INSERT INTO menu_items (stall_id, name, category, price, is_veg, is_available, is_draft, source, swiggy_ref_price)
    VALUES (?, ?, ?, 0, ?, 1, 1, 'swiggy_import', ?)`);
  let count = 0;
  for (const it of items) {
    const name = text(it?.name, 80);
    if (name.length < 2) continue;
    const ref = Math.round(Number(it?.reference_price));
    ins.run(stall.id, name, text(it?.category, 60) || 'Menu', it?.is_veg ? 1 : 0, ref > 0 ? ref : null);
    count++;
  }
  res.status(201).json({ imported: count });
});

// PATCH /api/vendor/items/:id  { name, category, price, is_veg }: edit an item (draft or published)
router.patch('/items/:id', (req, res) => {
  const item = db.prepare('SELECT m.* FROM menu_items m JOIN stalls s ON s.id = m.stall_id WHERE m.id = ? AND s.owner_id = ?')
    .get(Number(req.params.id), req.user.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const { f, errors } = validItem({ ...item, ...req.body }, { requirePrice: !item.is_draft });
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });
  db.prepare('UPDATE menu_items SET name = ?, category = ?, price = ?, is_veg = ? WHERE id = ?').run(f.name, f.category, f.price, f.is_veg, item.id);
  res.json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(item.id) });
});

// DELETE /api/vendor/items/:id (past orders keep their snapshot of name + price)
router.delete('/items/:id', (req, res) => {
  const item = db.prepare('SELECT m.id FROM menu_items m JOIN stalls s ON s.id = m.stall_id WHERE m.id = ? AND s.owner_id = ?')
    .get(Number(req.params.id), req.user.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(item.id);
  res.json({ ok: true });
});

// POST /api/vendor/stalls/:id/publish: publish all drafts. Every draft needs a price first.
router.post('/stalls/:id/publish', (req, res) => {
  const stall = ownStall(req.params.id, req.user.id);
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  const drafts = db.prepare('SELECT id, name, price FROM menu_items WHERE stall_id = ? AND is_draft = 1').all(stall.id);
  if (!drafts.length) return res.status(400).json({ error: 'There are no drafts to publish' });
  const missing = drafts.filter((d) => !(d.price >= 1));
  if (missing.length) {
    return res.status(400).json({
      error: `Set your own price for ${missing.length} item${missing.length > 1 ? 's' : ''} before publishing`,
      missing_price_ids: missing.map((d) => d.id),
    });
  }
  db.prepare('UPDATE menu_items SET is_draft = 0 WHERE stall_id = ? AND is_draft = 1').run(stall.id);
  res.json({ published: drafts.length });
});

export default router;
