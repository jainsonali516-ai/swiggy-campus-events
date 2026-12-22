// /api/organiser/*: only organiser accounts (seeded; nobody can sign up as one).
// Event form, approvals (societies NEW-1 + stalls), registrations (NEW-2), stats, QR codes,
// and the one-time "Connect Swiggy" step (S11).
import http from 'node:http';
import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { db } from '../db.js';
import { config } from '../config.js';
import { requireRole } from '../auth.js';
import * as oauth from '../swiggy/oauth.js';
import { callTool } from '../swiggy/client.js';
import { swiggyMode } from '../swiggy/service.js';
import { decideStall } from '../stallApproval.js';
import { CATEGORIES, EVENT_TYPES, loadPlan, savePlan, findOnSwiggy, addLead, setLeadStatus, linkLeadStall, setStallCategory, eventStalls, stallCategory } from '../eventPlan.js';

const router = Router();
router.use(requireRole('organiser')); // every route below is organiser-only

const currentEvent = () => db.prepare('SELECT * FROM events ORDER BY start_date DESC LIMIT 1').get();
const count = (sql, ...args) => db.prepare(sql).get(...args).n;

// GET /api/organiser/overview: headline numbers
router.get('/overview', (req, res) => {
  res.json({
    // Stalls still waiting for the ORGANISER's decision (the Swiggy team checks food separately)
    pendingStalls: count(`SELECT COUNT(*) AS n FROM stalls WHERE organiser_status = 'pending' AND status != 'rejected'`),
    approvedStalls: count(`SELECT COUNT(*) AS n FROM stalls WHERE status = 'approved'`),
    pendingSocieties: count(`SELECT COUNT(*) AS n FROM societies WHERE status = 'pending'`),
    registrations: count('SELECT COUNT(*) AS n FROM event_registrations'),
    orders: count('SELECT COUNT(*) AS n FROM orders'),
  });
});

// ---------------- Event (FR-26) ----------------

router.get('/event', (req, res) => res.json({ event: currentEvent() || null }));

// PUT /api/organiser/event  { name, start_date, end_date, location, description }
// Creates the event if there is none, otherwise edits it. (The slug stays the same once
// created, so printed QR codes keep working.)
router.put('/event', (req, res) => {
  const b = req.body || {};
  const f = {
    name: String(b.name || '').trim().slice(0, 80),
    start_date: String(b.start_date || ''), end_date: String(b.end_date || ''),
    location: String(b.location || '').trim().slice(0, 150),
    description: String(b.description || '').trim().slice(0, 300),
  };
  const errors = {};
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (f.name.length < 3) errors.name = 'Enter the event name';
  if (!isDate(f.start_date)) errors.start_date = 'Pick a start date';
  if (!isDate(f.end_date)) errors.end_date = 'Pick an end date';
  else if (isDate(f.start_date) && f.end_date < f.start_date) errors.end_date = 'End date is before the start date';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  const existing = currentEvent();
  if (existing) {
    db.prepare('UPDATE events SET name = ?, start_date = ?, end_date = ?, location = ?, description = ? WHERE id = ?')
      .run(f.name, f.start_date, f.end_date, f.location, f.description, existing.id);
  } else {
    const slug = f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'event';
    db.prepare('INSERT INTO events (name, slug, start_date, end_date, location, description) VALUES (?, ?, ?, ?, ?, ?)')
      .run(f.name, slug, f.start_date, f.end_date, f.location, f.description);
  }
  res.json({ event: currentEvent() });
});

// ---------------- Plan & vendors: event type, stalls needed, finding vendors ----------------

const needEvent = (res) => { const e = currentEvent(); if (!e) res.status(404).json({ error: 'Create the event first (Event tab)' }); return e; };

// GET /api/organiser/plan: the plan, stalls already there per type, what's missing, vendor leads
router.get('/plan', (req, res) => {
  const e = needEvent(res); if (!e) return;
  res.json({ event: e, categories: CATEGORIES.map(({ key, label, icon }) => ({ key, label, icon })), event_types: EVENT_TYPES, stalls: eventStalls(e.id), ...loadPlan(e.id) });
});

// PUT /api/organiser/plan  { event_type, footfall, notes, needs: { snacks: 2, ... } }
router.put('/plan', (req, res) => {
  const e = needEvent(res); if (!e) return;
  const r = savePlan(e.id, req.body);
  if (r.errors) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: r.errors });
  res.json(loadPlan(e.id));
});

// POST /api/organiser/plan/send: ask the Swiggy team to help find vendors for the missing stalls
router.post('/plan/send', (req, res) => {
  const e = needEvent(res); if (!e) return;
  const { plan, gaps } = loadPlan(e.id);
  if (!plan.event_type) return res.status(400).json({ error: 'Pick the type of event first' });
  if (!gaps.length) return res.status(400).json({ error: 'Every stall you need is already covered. Add more stalls to the plan first.' });
  db.prepare(`UPDATE event_plans SET status = 'sent', sent_at = datetime('now') WHERE event_id = ?`).run(e.id);
  res.json(loadPlan(e.id));
});

// GET /api/organiser/plan/find?category=drinks: Swiggy restaurants for one stall type (read-only search)
router.get('/plan/find', async (req, res) => {
  try { res.json(await findOnSwiggy(String(req.query.category || ''))); }
  catch (err) { res.status(err.status || 502).json({ error: err.message }); }
});

// POST /api/organiser/leads  { category, name, detail?, restaurant_id?, note? }: add to the shortlist
router.post('/leads', (req, res) => {
  const e = needEvent(res); if (!e) return;
  const r = addLead(e.id, req.user.id, 'organiser', req.body);
  if (r.error) return res.status(400).json({ error: r.error });
  res.status(201).json(loadPlan(e.id));
});

// PATCH /api/organiser/leads/:id  { status: 'shortlisted' | 'contacted' | 'confirmed' | 'dismissed' }
// confirmed = the organiser wants this vendor: it counts towards "Have" straight away.
router.patch('/leads/:id', (req, res) => {
  const e = needEvent(res); if (!e) return;
  const r = setLeadStatus(e.id, req.params.id, String(req.body?.status || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ stalls: eventStalls(e.id), ...loadPlan(e.id) });
});

// PATCH /api/organiser/leads/:id/stall  { stall_id | null }: link a confirmed vendor to their stall in the app
router.patch('/leads/:id/stall', (req, res) => {
  const e = needEvent(res); if (!e) return;
  const r = linkLeadStall(e.id, req.params.id, req.body?.stall_id ?? null);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ stalls: eventStalls(e.id), ...loadPlan(e.id) });
});

// PATCH /api/organiser/stalls/:id/category  { category | null }: which planned stall type this stall fills
router.patch('/stalls/:id/category', (req, res) => {
  const r = setStallCategory(req.params.id, req.body?.category ?? null);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true });
});

// ---------------- Approvals: societies (NEW-1) and stalls (FR-27) ----------------

router.get('/societies', (req, res) => {
  const societies = db.prepare(`
    SELECT so.*, u.name AS owner_name, u.email AS owner_email,
           (SELECT COUNT(*) FROM stalls s WHERE s.society_id = so.id) AS stall_count
    FROM societies so JOIN users u ON u.id = so.owner_id
    ORDER BY CASE so.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, so.id DESC`).all();
  res.json({ societies });
});

router.get('/stalls', (req, res) => {
  const stalls = db.prepare(`
    SELECT s.id, s.name, s.tag, s.category, s.description, s.status, s.organiser_status, s.swiggy_status, s.swiggy_note, s.fssai_no,
           s.is_open, s.order_prefix, s.created_at,
           so.name AS society_name, so.status AS society_status, u.name AS owner_name, u.email AS owner_email,
           (SELECT COUNT(*) FROM menu_items m WHERE m.stall_id = s.id AND m.is_draft = 0) AS published_items,
           (SELECT COUNT(*) FROM menu_items m WHERE m.stall_id = s.id AND m.is_draft = 1) AS draft_items,
           (SELECT COUNT(*) FROM menu_items m WHERE m.stall_id = s.id AND m.source = 'swiggy_import') AS imported_items
    FROM stalls s JOIN users u ON u.id = s.owner_id LEFT JOIN societies so ON so.id = s.society_id
    ORDER BY CASE WHEN s.organiser_status = 'pending' AND s.status != 'rejected' THEN 0 WHEN s.status = 'pending' THEN 1
                  WHEN s.status = 'approved' THEN 2 ELSE 3 END, s.name`).all()
    .map((s) => ({ ...s, counts_as: stallCategory(s) }));
  res.json({ stalls, categories: CATEGORIES.map(({ key, label, icon }) => ({ key, label, icon })) });
});

// POST /api/organiser/societies/:id/approve | reject
for (const action of ['approve', 'reject']) {
  router.post(`/societies/:id/${action}`, (req, res) => {
    const status = action === 'approve' ? 'approved' : 'rejected';
    const result = db.prepare('UPDATE societies SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Not found' });
    res.json({ id: Number(req.params.id), status });
  });

  // POST /api/organiser/stalls/:id/approve | reject: the ORGANISER's half of the approval.
  // The stall goes live only when the Swiggy team has also approved it (see stallApproval.js).
  router.post(`/stalls/:id/${action}`, (req, res) => {
    const result = decideStall(Number(req.params.id), 'organiser', action === 'approve' ? 'approved' : 'rejected');
    if (!result) return res.status(404).json({ error: 'Not found' });
    res.json(result);
  });
}

// ---------------- Registrations (NEW-2) ----------------

router.get('/registrations', (req, res) => {
  const event = currentEvent();
  if (!event) return res.json({ count: 0, registrations: [] });
  const registrations = db.prepare(`
    SELECT r.id, r.roll_no, r.phone, r.created_at, u.name, u.email,
           (SELECT COUNT(*) FROM orders o JOIN stalls s ON s.id = o.stall_id WHERE o.student_id = u.id AND s.event_id = r.event_id) AS orders
    FROM event_registrations r JOIN users u ON u.id = r.student_id
    WHERE r.event_id = ? ORDER BY r.id DESC`).all(event.id);
  res.json({ count: registrations.length, registrations });
});

// ---------------- Stats (FR-29) ----------------

router.get('/stats', (req, res) => {
  const byStatus = Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all().map((r) => [r.status, r.n]));
  const perStall = db.prepare(`
    SELECT s.id, s.name, COUNT(o.id) AS orders,
           COALESCE(SUM(CASE WHEN o.status != 'rejected' THEN o.total END), 0) AS revenue,
           COALESCE(SUM(CASE WHEN o.status != 'rejected' THEN o.organiser_share END), 0) AS organiser_share,
           SUM(o.status IN ('placed','preparing','ready')) AS active
    FROM stalls s LEFT JOIN orders o ON o.stall_id = s.id
    WHERE s.status = 'approved' GROUP BY s.id ORDER BY orders DESC, s.name`).all();
  res.json({
    totalOrders: count('SELECT COUNT(*) AS n FROM orders'),
    revenue: count(`SELECT COALESCE(SUM(total), 0) AS n FROM orders WHERE status != 'rejected'`),
    // The fest committee's share of every order (simulated, see fees.js)
    organiserEarnings: count(`SELECT COALESCE(SUM(organiser_share), 0) AS n FROM orders WHERE status != 'rejected'`),
    registrations: count('SELECT COUNT(*) AS n FROM event_registrations'),
    byStatus,
    perStall,
  });
});

// ---------------- QR codes (FR-28) ----------------
// Links use PUBLIC_APP_URL from .env. Set it to your HTTPS tunnel URL for phones.

router.get('/qr-codes', async (req, res) => {
  const event = currentEvent();
  if (!event) return res.json({ base: config.publicAppUrl, codes: [] });
  const base = config.publicAppUrl.replace(/\/$/, '');
  const stalls = db.prepare(`SELECT id, name FROM stalls WHERE event_id = ? AND status = 'approved' ORDER BY name`).all(event.id);
  const targets = [
    { kind: 'event', label: event.name, url: `${base}/e/${event.slug}` },
    ...stalls.map((s) => ({ kind: 'stall', id: s.id, label: s.name, url: `${base}/e/${event.slug}/s/${s.id}`, board: `${base}/board/${s.id}` })),
  ];
  const codes = await Promise.all(targets.map(async (t) => ({
    ...t, image: await QRCode.toDataURL(t.url, { width: 512, margin: 2, color: { dark: '#02060c', light: '#ffffff' } }),
  })));
  res.json({ base, codes });
});

// ---------------- Connect Swiggy (S11, FR-25) ----------------
// One-time OAuth sign-in for the team's Swiggy account. The token is stored server-side
// only. Swiggy allows the redirect http://localhost/callback, so during sign-in we listen
// briefly on that address (port 80), then send the browser back to the app.

let pending = null; // { server, state, verifier, clientId, meta, redirectUri, userId, timer }

function stopPending() {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending.server.close();
  pending = null;
}

router.get('/swiggy', (req, res) => {
  const conn = oauth.getConnection();
  res.json({
    mode: swiggyMode(),
    connected: Boolean(conn?.access_token),
    force_fallback: config.swiggy.forceFallback,
    expires_at: conn?.expires_at || null,
    has_address: Boolean(conn?.address_id),
    updated_at: conn?.updated_at || null,
    connecting: Boolean(pending),
  });
});

router.post('/swiggy/connect', async (req, res) => {
  if (config.swiggy.forceFallback) {
    return res.status(400).json({ error: 'Swiggy sign-in is turned off on this hosted demo. It uses saved Swiggy menus. Run the app on the team laptop to use live Swiggy.' });
  }
  try {
    stopPending();
    const redirectUri = config.swiggy.redirectUri;
    const redirect = new URL(redirectUri);
    const meta = await oauth.discover();
    const clientId = await oauth.registerClient(meta, redirectUri);
    const { verifier, challenge } = oauth.makePkce();
    const state = crypto.randomBytes(12).toString('hex');
    const back = (q) => `${config.publicAppUrl.replace(/\/$/, '')}/organiser?tab=swiggy&${q}`;

    const server = http.createServer(async (cbReq, cbRes) => {
      const u = new URL(cbReq.url, redirectUri);
      if (u.pathname !== redirect.pathname) { cbRes.writeHead(404).end(); return; }
      const p = pending;
      let result = 'connected=1';
      try {
        if (u.searchParams.get('error')) throw new Error(u.searchParams.get('error_description') || u.searchParams.get('error'));
        if (!p || u.searchParams.get('state') !== p.state) throw new Error('Sign-in expired, please try again');
        const tokens = await oauth.exchangeCode(p.meta, { code: u.searchParams.get('code'), verifier: p.verifier, redirectUri: p.redirectUri, clientId: p.clientId });
        oauth.saveTokens(tokens, { clientId: p.clientId, connectedBy: p.userId });
        // Read-only: find the saved delivery address the menu/cart tools need
        const { data } = await callTool('get_addresses', {});
        const addressId = data?.resolution?.defaultAddressId || data?.addresses?.[0]?.id;
        if (addressId) oauth.saveAddressId(addressId);
        else result = 'connected=1&no_address=1';
      } catch (err) {
        result = `error=${encodeURIComponent(err.message)}`;
      }
      cbRes.writeHead(302, { Location: back(result) }).end();
      stopPending();
    });

    await new Promise((resolve, reject) => {
      server.once('error', (err) => reject(Object.assign(new Error(`Can't listen on ${redirectUri} (${err.code}). Is something else using port ${redirect.port || 80}?`), { status: 500 })));
      server.listen(Number(redirect.port || 80), resolve);
    });
    pending = { server, state, verifier, clientId, meta, redirectUri, userId: req.user.id, timer: setTimeout(stopPending, 5 * 60 * 1000) };
    res.json({ authorize_url: oauth.buildAuthorizeUrl(meta, { clientId, redirectUri, challenge, state }) });
  } catch (err) {
    stopPending();
    res.status(err.status || 502).json({ error: err.message });
  }
});

router.post('/swiggy/disconnect', (req, res) => {
  stopPending();
  oauth.clearConnection();
  res.json({ connected: false });
});

export default router;
