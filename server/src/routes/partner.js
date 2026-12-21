// /api/partner/*: only "swiggy" accounts: the Swiggy partnerships team (seeded; nobody can sign up as one).
// In this concept, the college organiser runs the fest, and the Swiggy team:
//   1. checks every food stall (food licence / FSSAI number, hygiene) before it can sell
//   2. sees how the money from each order is split (SIMULATED: payments are demo only)
//   3. helps organisers find vendors: suggests Swiggy restaurant partners for missing stalls
// It does NOT manage the event, societies, students or QR codes: that stays with the organiser.
import { Router } from 'express';
import { db, RATING_COLS } from '../db.js';
import { requireRole } from '../auth.js';
import { decideStall } from '../stallApproval.js';
import { FEES } from '../fees.js';
import { CATEGORIES, EVENT_TYPES, loadPlan, findOnSwiggy, addLead } from '../eventPlan.js';

const router = Router();
router.use(requireRole('swiggy')); // every route below is for the Swiggy team only

const count = (sql, ...args) => db.prepare(sql).get(...args).n;
const PAID = `status != 'rejected'`; // rejected orders are refunded, so they don't count

// GET /api/partner/overview: headline numbers
router.get('/overview', (req, res) => {
  res.json({
    pendingChecks: count(`SELECT COUNT(*) AS n FROM stalls WHERE swiggy_status = 'pending' AND status != 'rejected'`),
    verifiedStalls: count(`SELECT COUNT(*) AS n FROM stalls WHERE swiggy_status = 'approved'`),
    liveStalls: count(`SELECT COUNT(*) AS n FROM stalls WHERE status = 'approved'`),
    orders: count(`SELECT COUNT(*) AS n FROM orders WHERE ${PAID}`),
    // vendor requests that the Swiggy team hasn't answered yet
    vendorRequests: count(`SELECT COUNT(*) AS n FROM event_plans p WHERE p.status = 'sent'
      AND NOT EXISTS (SELECT 1 FROM vendor_leads l WHERE l.event_id = p.event_id AND l.source = 'swiggy')`),
  });
});

// GET /api/partner/stalls: every stall with both approval halves, pending Swiggy checks first
router.get('/stalls', (req, res) => {
  const stalls = db.prepare(`
    SELECT s.id, s.name, s.tag, s.description, s.status, s.organiser_status, s.swiggy_status, s.swiggy_note,
           s.fssai_no, s.order_prefix, s.created_at,
           so.name AS society_name, u.name AS owner_name, u.email AS owner_email,
           (SELECT COUNT(*) FROM menu_items m WHERE m.stall_id = s.id AND m.is_draft = 0) AS published_items,
           (SELECT SUM(m.is_veg = 0) FROM menu_items m WHERE m.stall_id = s.id AND m.is_draft = 0) AS nonveg_items,
           (SELECT json_group_array(p.id) FROM stall_photos p WHERE p.stall_id = s.id) AS photo_ids_json
    FROM stalls s JOIN users u ON u.id = s.owner_id LEFT JOIN societies so ON so.id = s.society_id
    ORDER BY CASE WHEN s.swiggy_status = 'pending' AND s.status != 'rejected' THEN 0 WHEN s.status = 'pending' THEN 1
                  WHEN s.status = 'approved' THEN 2 ELSE 3 END, s.name`).all()
    .map(({ photo_ids_json, ...s }) => ({ ...s, photo_ids: JSON.parse(photo_ids_json || '[]') }));
  res.json({ stalls });
});

// POST /api/partner/stalls/:id/approve
// POST /api/partner/stalls/:id/reject  { reason }: the vendor sees the reason
router.post('/stalls/:id/approve', (req, res) => {
  const stall = db.prepare('SELECT fssai_no FROM stalls WHERE id = ?').get(Number(req.params.id));
  if (!stall) return res.status(404).json({ error: 'Not found' });
  if (!stall.fssai_no) return res.status(400).json({ error: 'This stall has no food licence number yet, so it can\'t be approved' });
  res.json(decideStall(Number(req.params.id), 'swiggy', 'approved'));
});

router.post('/stalls/:id/reject', (req, res) => {
  const reason = String(req.body?.reason || '').trim().slice(0, 140);
  if (!reason) return res.status(400).json({ error: 'Please give a reason. The stall owner will see it.' });
  const result = decideStall(Number(req.params.id), 'swiggy', 'rejected', reason);
  if (!result) return res.status(404).json({ error: 'Not found' });
  res.json(result);
});

// GET /api/partner/top-stalls: live stalls ranked by sales, with student ratings.
// Low ratings (below 3.5 with at least 3 reviews) are flagged for a food quality check.
router.get('/top-stalls', (req, res) => {
  const stalls = db.prepare(`
    SELECT s.id, s.name, s.tag, so.name AS society_name, ${RATING_COLS('s')},
           (SELECT COUNT(*) FROM orders o WHERE o.stall_id = s.id AND o.${PAID}) AS orders,
           (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.stall_id = s.id AND o.${PAID}) AS food_total,
           (SELECT COALESCE(SUM(o.platform_fee + o.swiggy_commission), 0) FROM orders o WHERE o.stall_id = s.id AND o.${PAID}) AS swiggy_earned,
           (SELECT rv.comment FROM reviews rv WHERE rv.stall_id = s.id AND rv.rating <= 2 AND rv.comment IS NOT NULL ORDER BY rv.id DESC LIMIT 1) AS latest_complaint
    FROM stalls s LEFT JOIN societies so ON so.id = s.society_id
    WHERE s.status = 'approved'
    ORDER BY food_total DESC, orders DESC, s.name`).all();
  res.json({
    stalls: stalls.map((s, i) => ({ ...s, rank: i + 1, needs_check: s.review_count >= 3 && s.avg_rating < 3.5 })),
  });
});

// GET /api/partner/payments: where the money from campus orders goes (SIMULATED)
router.get('/payments', (req, res) => {
  const totals = db.prepare(`
    SELECT COUNT(*) AS orders,
           COALESCE(SUM(total), 0) AS food_total,
           COALESCE(SUM(platform_fee), 0) AS platform_fees,
           COALESCE(SUM(swiggy_commission), 0) AS swiggy_commission,
           COALESCE(SUM(organiser_share), 0) AS organiser_share,
           COALESCE(SUM(vendor_payout), 0) AS vendor_payout
    FROM orders WHERE ${PAID}`).get();
  const perStall = db.prepare(`
    SELECT s.id, s.name, COUNT(o.id) AS orders,
           COALESCE(SUM(o.total), 0) AS food_total,
           COALESCE(SUM(o.platform_fee + o.swiggy_commission), 0) AS swiggy_earned,
           COALESCE(SUM(o.organiser_share), 0) AS organiser_share,
           COALESCE(SUM(o.vendor_payout), 0) AS vendor_payout
    FROM stalls s JOIN orders o ON o.stall_id = s.id AND o.${PAID}
    GROUP BY s.id ORDER BY food_total DESC`).all();
  const recent = db.prepare(`
    SELECT o.id, o.order_no, o.status, o.total, o.platform_fee, o.swiggy_commission, o.organiser_share, o.vendor_payout,
           o.created_at, s.name AS stall_name
    FROM orders o JOIN stalls s ON s.id = o.stall_id
    WHERE o.${PAID} ORDER BY o.id DESC LIMIT 15`).all();
  res.json({
    rates: { platform_fee: FEES.platformFee, swiggy_commission_pct: FEES.swiggyCommissionPct, organiser_share_pct: FEES.organiserSharePct },
    totals: { ...totals, student_paid: totals.food_total + totals.platform_fees, swiggy_earned: totals.platform_fees + totals.swiggy_commission },
    perStall,
    recent,
  });
});

// ---------------- Vendor requests: organisers asking for help finding vendors ----------------

// GET /api/partner/vendor-requests: every event whose organiser asked for help, with what's missing
router.get('/vendor-requests', (req, res) => {
  const events = db.prepare(`SELECT e.* FROM events e JOIN event_plans p ON p.event_id = e.id
    WHERE p.status = 'sent' ORDER BY p.sent_at DESC`).all();
  const types = Object.fromEntries(EVENT_TYPES.map((t) => [t.key, t.label]));
  res.json({
    categories: CATEGORIES.map(({ key, label, icon }) => ({ key, label, icon })),
    requests: events.map((e) => {
      const p = loadPlan(e.id);
      return { event: e, type_label: types[p.plan.event_type] || '', ...p };
    }),
  });
});

// GET /api/partner/vendor-requests/find?category=drinks: Swiggy restaurant search (read-only)
router.get('/vendor-requests/find', async (req, res) => {
  try { res.json(await findOnSwiggy(String(req.query.category || ''))); }
  catch (err) { res.status(err.status || 502).json({ error: err.message }); }
});

// POST /api/partner/vendor-requests/:eventId/leads  { category, name, detail?, restaurant_id?, note? }
// Suggests a vendor to the organiser. It is only a suggestion: nobody is contacted automatically.
router.post('/vendor-requests/:eventId/leads', (req, res) => {
  const eventId = Number(req.params.eventId);
  const sent = db.prepare(`SELECT 1 FROM event_plans WHERE event_id = ? AND status = 'sent'`).get(eventId);
  if (!sent) return res.status(404).json({ error: 'No vendor request for this event' });
  const r = addLead(eventId, req.user.id, 'swiggy', req.body);
  if (r.error) return res.status(400).json({ error: r.error });
  res.status(201).json(loadPlan(eventId));
});

export default router;
