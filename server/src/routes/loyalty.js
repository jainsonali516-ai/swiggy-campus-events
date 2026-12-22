// /api/loyalty/*: a student's own loyalty cards (see loyalty.js for the rules).
import { Router } from 'express';
import { db } from '../db.js';
import { requireRole } from '../auth.js';
import { LOYALTY, cardFor } from '../loyalty.js';

const router = Router();
router.use(requireRole('student')); // students only, and only their own cards

// GET /api/loyalty/stall/:id: my card at one stall (stamps, discount level, rewards I can use)
router.get('/stall/:id', (req, res) => {
  const stall = db.prepare(`SELECT id, loyalty_on FROM stalls WHERE id = ? AND status = 'approved'`).get(Number(req.params.id));
  if (!stall) return res.status(404).json({ error: 'Stall not found' });
  res.json({ card: cardFor(req.user.id, stall) });
});

// GET /api/loyalty/mine: all my cards (stalls I've ordered from or have rewards at) + used rewards
router.get('/mine', (req, res) => {
  const stalls = db.prepare(`SELECT s.id, s.name, s.tag, s.loyalty_on, e.slug AS event_slug FROM stalls s JOIN events e ON e.id = s.event_id
    WHERE s.status = 'approved' AND (s.id IN (SELECT stall_id FROM orders WHERE student_id = ? AND status = 'collected')
       OR s.id IN (SELECT stall_id FROM loyalty_rewards WHERE student_id = ?)
       OR s.loyalty_on = 1)
    ORDER BY s.id`).all(req.user.id, req.user.id);
  const cards = stalls.map((s) => ({ ...cardFor(req.user.id, s), stall_name: s.name, tag: s.tag, event_slug: s.event_slug }))
    .filter((c) => c.on || c.collected > 0 || c.rewards.length)
    .sort((a, b) => b.rewards.length - a.rewards.length || b.collected - a.collected);
  const used = db.prepare(`SELECT r.code, r.amount, r.used_where, r.used_at, s.name AS stall_name
    FROM loyalty_rewards r JOIN stalls s ON s.id = r.stall_id
    WHERE r.student_id = ? AND r.status = 'used' ORDER BY r.used_at DESC LIMIT 20`).all(req.user.id);
  res.json({ cards, used, rules: LOYALTY });
});

export default router;
