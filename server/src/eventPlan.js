// Event planning: the organiser says what kind of event it is and which food stalls it needs,
// sees which are still missing, and gets vendor leads (from their own Swiggy search, or
// suggested by the Swiggy team). Leads are only suggestions: nobody is contacted automatically.
import { db } from './db.js';
import { searchRestaurants } from './swiggy/service.js';

// Stall categories. `search` is what we look up on Swiggy; `match` recognises a stall's tag
// (or a restaurant's cuisines) as this category.
export const CATEGORIES = [
  { key: 'snacks', label: 'Snacks & chai', icon: '☕', search: 'chai', match: /snack|chai|maggi|vada|tea|coffee/i },
  { key: 'chaat', label: 'Chaat & street food', icon: '🥙', search: 'chaat', match: /chaat|street|pav bhaji|pani ?puri/i },
  { key: 'meals', label: 'Biryani & meals', icon: '🍛', search: 'biryani', match: /biryani|meal|thali|north indian|hyderabadi|lucknowi/i },
  { key: 'chinese', label: 'Momos & Chinese', icon: '🥟', search: 'momos', match: /momo|chinese|noodle|tibetan/i },
  { key: 'south', label: 'South Indian', icon: '🫓', search: 'dosa', match: /south indian|dosa|idli/i },
  { key: 'rolls', label: 'Rolls & wraps', icon: '🌯', search: 'rolls', match: /roll|wrap|frank|kathi/i },
  { key: 'pizza', label: 'Pizza & burgers', icon: '🍕', search: 'pizza', match: /pizza|burger|fast food/i },
  { key: 'drinks', label: 'Juices & shakes', icon: '🥤', search: 'shakes', match: /shake|juice|lassi|beverage/i },
  { key: 'desserts', label: 'Desserts & ice cream', icon: '🍨', search: 'desserts', match: /dessert|ice cream|sweet|bakery/i },
  { key: 'healthy', label: 'Healthy & salads', icon: '🥗', search: 'salad', match: /salad|healthy/i },
];
const CAT = new Map(CATEGORIES.map((c) => [c.key, c]));

// Event types, each with a suggested starting mix of stalls (the organiser changes it freely)
export const EVENT_TYPES = [
  { key: 'cultural', label: 'Cultural fest', icon: '🎭', mix: { snacks: 2, chaat: 1, meals: 1, chinese: 1, south: 1, rolls: 1, drinks: 1, desserts: 1 } },
  { key: 'tech', label: 'Tech fest / hackathon', icon: '💻', mix: { snacks: 2, meals: 1, pizza: 1, rolls: 1, drinks: 1 } },
  { key: 'sports', label: 'Sports meet', icon: '🏏', mix: { drinks: 2, snacks: 1, healthy: 1, rolls: 1 } },
  { key: 'night', label: 'Freshers / farewell night', icon: '🎶', mix: { chaat: 1, chinese: 1, pizza: 1, drinks: 1, desserts: 1 } },
  { key: 'food', label: 'Food fest', icon: '🍽️', mix: { snacks: 1, chaat: 2, meals: 2, chinese: 2, south: 1, rolls: 1, pizza: 1, drinks: 1, desserts: 2 } },
  { key: 'seminar', label: 'Workshop / seminar', icon: '🎤', mix: { snacks: 1, meals: 1 } },
  { key: 'other', label: 'Something else', icon: '✨', mix: {} },
];
const TYPE = new Map(EVENT_TYPES.map((t) => [t.key, t]));

export const categoryOf = (text) => CATEGORIES.find((c) => c.match.test(text || ''))?.key || null;

// Which plan category a stall fills: the organiser's choice ("counts as"), otherwise guessed from its tag or name
export const stallCategory = (s) => (s.category && CAT.has(s.category) ? s.category : categoryOf(s.tag) || categoryOf(s.name));

// What the event already has per category:
//   approved  - live stalls          pending - stalls waiting for approval
//   confirmed - vendors the organiser has confirmed who haven't set up their stall in the app yet
// Once a confirmed vendor's stall is linked, the stall is counted instead (never both).
export function haveByCategory(eventId) {
  const detail = Object.fromEntries(CATEGORIES.map((c) => [c.key, { approved: 0, pending: 0, confirmed: 0 }]));
  const stalls = db.prepare(`SELECT name, tag, category, status FROM stalls WHERE event_id = ? AND status IN ('approved','pending')`).all(eventId);
  for (const s of stalls) {
    const k = stallCategory(s);
    if (k) detail[k][s.status] += 1;
  }
  const confirmed = db.prepare(`SELECT category FROM vendor_leads WHERE event_id = ? AND status = 'confirmed' AND stall_id IS NULL`).all(eventId);
  for (const l of confirmed) if (detail[l.category]) detail[l.category].confirmed += 1;
  const have = Object.fromEntries(Object.entries(detail).map(([k, d]) => [k, d.approved + d.pending + d.confirmed]));
  return { have, detail };
}

// Stalls an organiser can link a confirmed vendor to (this event, not rejected)
export const eventStalls = (eventId) => db.prepare(`SELECT id, name, tag, category, status FROM stalls
  WHERE event_id = ? AND status != 'rejected' ORDER BY name`).all(eventId).map((s) => ({ ...s, counts_as: stallCategory(s) }));

export function loadPlan(eventId) {
  const row = db.prepare('SELECT * FROM event_plans WHERE event_id = ?').get(eventId);
  const plan = row
    ? { ...row, needs: JSON.parse(row.needs) }
    : { event_id: eventId, event_type: null, footfall: null, budget: null, wants_sponsors: 0, notes: '', needs: {}, status: 'draft', sent_at: null };
  const { have, detail } = haveByCategory(eventId);
  const gaps = CATEGORIES.filter((c) => (plan.needs[c.key] || 0) > have[c.key])
    .map((c) => ({ key: c.key, label: c.label, need: plan.needs[c.key], have: have[c.key], missing: plan.needs[c.key] - have[c.key] }));
  const leads = db.prepare(`SELECT l.*, u.name AS added_by, st.name AS stall_name, st.status AS stall_status
    FROM vendor_leads l JOIN users u ON u.id = l.created_by LEFT JOIN stalls st ON st.id = l.stall_id
    WHERE l.event_id = ? ORDER BY l.id DESC`).all(eventId);
  return { plan, have, have_detail: detail, gaps, leads };
}

// Validates and saves { event_type, footfall, notes, needs: { key: count } }
export function savePlan(eventId, body) {
  const errors = {};
  const type = body?.event_type ? String(body.event_type) : null;
  if (type && !TYPE.has(type)) errors.event_type = 'Pick an event type';
  let footfall = body?.footfall === '' || body?.footfall == null ? null : Number(body.footfall);
  if (footfall !== null && (!Number.isInteger(footfall) || footfall < 10 || footfall > 100000)) errors.footfall = 'Enter a number of people between 10 and 100000';
  const notes = String(body?.notes || '').trim().slice(0, 300);
  const budget = body?.budget === '' || body?.budget == null ? null : Number(body.budget);
  if (budget !== null && (!Number.isInteger(budget) || budget < 0 || budget > 10000000)) errors.budget = 'Enter a budget in ₹ from 0 to 1,00,00,000';
  const wantsSponsors = body?.wants_sponsors ? 1 : 0;
  const needs = {};
  for (const [k, v] of Object.entries(body?.needs || {})) {
    const n = Number(v);
    if (!CAT.has(k)) continue;
    if (!Number.isInteger(n) || n < 0 || n > 20) { errors.needs = 'Each stall count must be 0 to 20'; break; }
    if (n > 0) needs[k] = n;
  }
  if (Object.keys(errors).length) return { errors };
  db.prepare(`INSERT INTO event_plans (event_id, event_type, footfall, budget, wants_sponsors, notes, needs) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (event_id) DO UPDATE SET event_type = excluded.event_type, footfall = excluded.footfall, budget = excluded.budget,
    wants_sponsors = excluded.wants_sponsors, notes = excluded.notes, needs = excluded.needs, updated_at = datetime('now')`)
    .run(eventId, type, footfall, budget, wantsSponsors, notes, JSON.stringify(needs));
  return { ok: true };
}

// Swiggy restaurant search for one category (read-only search tool only).
// With cached (simulated) data, only real matches are shown, never unrelated restaurants.
export async function findOnSwiggy(categoryKey) {
  const cat = CAT.get(categoryKey);
  if (!cat) throw Object.assign(new Error('Unknown stall type'), { status: 400 });
  const r = await searchRestaurants(cat.search);
  let restaurants = (r.restaurants || []).filter((x) => !x.is_ad);
  if (r.simulated) {
    restaurants = restaurants.filter((x) => cat.match.test([x.name, ...(x.cuisines || [])].join(' ')) || x.name.toLowerCase().includes(cat.search));
  }
  const notice = r.simulated
    ? `Simulated Swiggy data: cached Swiggy results${restaurants.length ? '' : `, and none of them are ${cat.label.toLowerCase()}`}. Connect Swiggy for live results near the college.`
    : null;
  return { simulated: Boolean(r.simulated), notice, category: cat.key, restaurants: restaurants.slice(0, 8) };
}

// Organiser: change a vendor's status. Leaving "confirmed" removes the link to their stall.
export function setLeadStatus(eventId, leadId, status) {
  if (!['shortlisted', 'contacted', 'confirmed', 'dismissed'].includes(status)) return { status: 400, error: 'Invalid status' };
  const lead = db.prepare('SELECT id FROM vendor_leads WHERE id = ? AND event_id = ?').get(Number(leadId), eventId);
  if (!lead) return { status: 404, error: 'Vendor not found' };
  db.prepare(`UPDATE vendor_leads SET status = ?, stall_id = CASE WHEN ? = 'confirmed' THEN stall_id ELSE NULL END WHERE id = ?`)
    .run(status, status, lead.id);
  return { ok: true };
}

// Organiser: "this confirmed vendor's stall in the app is ..." (stall_id null = not set up yet).
// The stall then counts for the vendor's category, even if its tag says something else.
export function linkLeadStall(eventId, leadId, stallId) {
  const lead = db.prepare('SELECT * FROM vendor_leads WHERE id = ? AND event_id = ?').get(Number(leadId), eventId);
  if (!lead) return { status: 404, error: 'Vendor not found' };
  if (lead.status !== 'confirmed') return { status: 409, error: 'Confirm the vendor first' };
  if (stallId == null || stallId === '') {
    db.prepare('UPDATE vendor_leads SET stall_id = NULL WHERE id = ?').run(lead.id);
    return { ok: true };
  }
  const stall = db.prepare(`SELECT id FROM stalls WHERE id = ? AND event_id = ? AND status != 'rejected'`).get(Number(stallId), eventId);
  if (!stall) return { status: 400, error: 'Pick a stall from this event' };
  db.prepare('UPDATE vendor_leads SET stall_id = NULL WHERE stall_id = ? AND id != ?').run(stall.id, lead.id); // one vendor per stall
  db.prepare('UPDATE vendor_leads SET stall_id = ? WHERE id = ?').run(stall.id, lead.id);
  db.prepare('UPDATE stalls SET category = ? WHERE id = ?').run(lead.category, stall.id);
  return { ok: true };
}

// Organiser: which plan category a stall counts as (null = guess from its tag)
export function setStallCategory(stallId, category) {
  if (category != null && category !== '' && !CAT.has(String(category))) return { status: 400, error: 'Pick a stall type' };
  const stall = db.prepare('SELECT id FROM stalls WHERE id = ?').get(Number(stallId));
  if (!stall) return { status: 404, error: 'Stall not found' };
  db.prepare('UPDATE stalls SET category = ? WHERE id = ?').run(category ? String(category) : null, stall.id);
  return { ok: true };
}

// Adds a vendor lead. source: 'organiser' (shortlisted by the organiser) or 'swiggy' (suggested by the Swiggy team)
export function addLead(eventId, userId, source, body) {
  const category = String(body?.category || '');
  const name = String(body?.name || '').trim().slice(0, 80);
  if (!CAT.has(category)) return { error: 'Pick a stall type' };
  if (name.length < 2) return { error: 'Enter the vendor name' };
  const restaurantId = body?.restaurant_id ? String(body.restaurant_id).slice(0, 30) : null;
  if (restaurantId && db.prepare('SELECT 1 FROM vendor_leads WHERE event_id = ? AND restaurant_id = ? AND category = ?').get(eventId, restaurantId, category)) {
    return { error: 'This restaurant is already on the list' };
  }
  const id = Number(db.prepare(`INSERT INTO vendor_leads (event_id, category, source, name, detail, restaurant_id, note, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(eventId, category, source, name,
      String(body?.detail || '').trim().slice(0, 150), restaurantId, String(body?.note || '').trim().slice(0, 200),
      source === 'swiggy' ? 'suggested' : 'shortlisted', userId).lastInsertRowid);
  return { id };
}
