// /api/events/*: event page data (public) + student event registration (NEW-2).
import { Router } from 'express';
import { db, RATING_COLS, QUEUE_COLS, waitMinutes } from '../db.js';
import { optionalAuth, requireRole } from '../auth.js';
import { publicFees } from '../fees.js';

const router = Router();

function findEvent(slug) {
  return db.prepare('SELECT id, name, slug, start_date, end_date, location, description FROM events WHERE slug = ?').get(slug);
}

// GET /api/events/current: the event students land on after login (the prototype has one)
router.get('/current', (req, res) => {
  const event = db.prepare('SELECT id, name, slug, start_date, end_date, location FROM events ORDER BY start_date DESC LIMIT 1').get();
  if (!event) return res.status(404).json({ error: 'No event has been set up yet' });
  res.json({ event });
});

// GET /api/events/:slug: event header + APPROVED stalls only (sorted by student rating) + "am I registered?"
router.get('/:slug', optionalAuth, (req, res) => {
  const event = findEvent(req.params.slug);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  // One row per approved stall, with a summary of its published menu
  const stalls = db.prepare(`
    SELECT s.id, s.name, s.tag, s.description, s.is_open, so.name AS society_name, ${RATING_COLS('s')}, ${QUEUE_COLS('s')},
           COUNT(m.id)                                          AS item_count,
           COALESCE(SUM(m.is_available), 0)                     AS available_count,
           COALESCE(MAX(m.is_veg = 1), 0)                       AS has_veg,
           COALESCE(MAX(m.is_veg = 0), 0)                       AS has_nonveg,
           MIN(m.price)                                         AS min_price,
           MIN(CASE WHEN m.is_veg = 1 THEN m.price END)         AS min_veg_price,
           MIN(CASE WHEN m.is_veg = 0 THEN m.price END)         AS min_nonveg_price
    FROM stalls s
    LEFT JOIN societies so ON so.id = s.society_id AND so.status = 'approved'
    LEFT JOIN menu_items m ON m.stall_id = s.id AND m.is_draft = 0
    WHERE s.event_id = ? AND s.status = 'approved'
    GROUP BY s.id
    -- Open stalls first, then the best student ratings (stalls with no reviews yet go last)
    ORDER BY s.is_open DESC, (review_count > 0) DESC, avg_rating DESC, review_count DESC, s.name`).all(event.id)
    .map((s) => ({ ...s, wait_minutes: waitMinutes(s.queue_count, s.prep_minutes) }));

  let registration = null;
  if (req.user?.role === 'student') {
    registration = db.prepare('SELECT id, roll_no, phone, created_at FROM event_registrations WHERE event_id = ? AND student_id = ?')
      .get(event.id, req.user.id) || null;
  }

  res.json({ event, stalls, registered: Boolean(registration), registration, fees: publicFees() });
});

// POST /api/events/:slug/register  { roll_no?, phone? }: one-tap registration (students only).
// Name and email come from the account. Registering twice just returns the same registration.
router.post('/:slug/register', requireRole('student'), (req, res) => {
  const event = findEvent(req.params.slug);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const roll = String(req.body?.roll_no || '').trim().slice(0, 30) || null;
  const phone = String(req.body?.phone || '').replace(/\s+/g, '').trim() || null;
  if (phone && !/^(\+91)?[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number (or leave it empty)', fields: { phone: 'Invalid mobile number' } });
  }

  db.prepare(`INSERT INTO event_registrations (event_id, student_id, roll_no, phone) VALUES (?, ?, ?, ?)
              ON CONFLICT (event_id, student_id) DO NOTHING`).run(event.id, req.user.id, roll, phone);
  const registration = db.prepare('SELECT id, roll_no, phone, created_at FROM event_registrations WHERE event_id = ? AND student_id = ?')
    .get(event.id, req.user.id);
  res.status(201).json({ registered: true, registration });
});

export default router;
