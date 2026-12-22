// /api/stalls/*: public stall menu (opened from the event page or a stall QR).
import { Router } from 'express';
import { db, RATING_COLS, QUEUE_COLS, waitMinutes, photoIds } from '../db.js';
import { stallReviewSummary } from '../ai/reviewSummary.js';
import { slotsFor } from '../slots.js';

const router = Router();

// GET /api/stalls/:id/menu: stall header + its published menu.
// Sold-out items ARE included (with is_available = 0) so the page can show them disabled.
router.get('/:id/menu', (req, res) => {
  const stall = db.prepare(`
    SELECT s.id, s.name, s.tag, s.description, s.is_open, s.status, s.order_prefix, s.loyalty_on,
           so.name AS society_name, e.slug AS event_slug, e.name AS event_name, ${RATING_COLS('s')}, ${QUEUE_COLS('s')}
    FROM stalls s
    JOIN events e ON e.id = s.event_id
    LEFT JOIN societies so ON so.id = s.society_id AND so.status = 'approved'
    WHERE s.id = ?`).get(Number(req.params.id));

  // Pending/rejected stalls are invisible to students
  if (!stall || stall.status !== 'approved') return res.status(404).json({ error: 'Stall not found' });

  const items = db.prepare(`
    SELECT id, name, category, price, is_veg, is_available
    FROM menu_items WHERE stall_id = ? AND is_draft = 0
    ORDER BY category, id`).all(stall.id);

  // Latest written reviews, up to 20 (first name only, for privacy)
  const reviews = db.prepare(`SELECT rv.rating, rv.comment, rv.created_at, u.name AS student_name
    FROM reviews rv JOIN users u ON u.id = rv.student_id
    WHERE rv.stall_id = ? AND rv.comment IS NOT NULL ORDER BY rv.id DESC LIMIT 20`).all(stall.id)
    .map((r) => ({ ...r, student_name: r.student_name.split(' ')[0] }));

  delete stall.status;
  stall.wait_minutes = waitMinutes(stall.queue_count, stall.prep_minutes);
  stall.photo_ids = photoIds(stall.id);
  res.json({ stall, items, reviews });
});

// GET /api/stalls/:id/slots: pickup time slots for the next few hours, with how many orders each can still take
router.get('/:id/slots', (req, res) => {
  const stall = db.prepare('SELECT id, status, is_open, prep_minutes FROM stalls WHERE id = ?').get(Number(req.params.id));
  if (!stall || stall.status !== 'approved') return res.status(404).json({ error: 'Stall not found' });
  res.json({ open: Boolean(stall.is_open), ...slotsFor(stall) });
});

// GET /api/stalls/:id/summary: short summary of the student reviews (AI when configured, else basic)
router.get('/:id/summary', async (req, res, next) => {
  try {
    const stall = db.prepare('SELECT id, status FROM stalls WHERE id = ?').get(Number(req.params.id));
    if (!stall || stall.status !== 'approved') return res.status(404).json({ error: 'Stall not found' });
    res.json({ summary: await stallReviewSummary(stall.id) });
  } catch (err) { next(err); }
});

// GET /api/stalls/:id/photos/:photoId: a stall photo (public, so <img> tags can load it).
// Photos are meant to be seen: students see them on the stall page, the Swiggy team in its food checks.
router.get('/:id/photos/:photoId', (req, res) => {
  const photo = db.prepare('SELECT mime, data FROM stall_photos WHERE id = ? AND stall_id = ?')
    .get(Number(req.params.photoId), Number(req.params.id));
  if (!photo) return res.status(404).json({ error: 'Photo not found' });
  res.set('Content-Type', photo.mime);
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(Buffer.from(photo.data));
});

// GET /api/stalls/:id/board: PUBLIC live board. Only order numbers, no names or items.
router.get('/:id/board', (req, res) => {
  const stall = db.prepare(`SELECT s.id, s.name, s.tag, s.status, s.is_open, e.name AS event_name, e.slug AS event_slug
    FROM stalls s JOIN events e ON e.id = s.event_id WHERE s.id = ?`).get(Number(req.params.id));
  if (!stall || stall.status !== 'approved') return res.status(404).json({ error: 'Stall not found' });
  const numbers = (status) => db.prepare(`SELECT order_no FROM orders WHERE stall_id = ? AND status = ? ORDER BY updated_at ASC, id ASC`)
    .all(stall.id, status).map((o) => o.order_no);
  delete stall.status;
  // "Placed" orders are shown with "Preparing" so students see their number straight away
  res.json({
    stall,
    preparing: [...numbers('placed'), ...numbers('preparing')],
    ready: numbers('ready'),
    updated_at: new Date().toISOString(),
  });
});

export default router;
