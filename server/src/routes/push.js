// /api/push/*: Web Push subscription.
import { Router } from 'express';
import { db } from '../db.js';
import { config } from '../config.js';
import { requireRole } from '../auth.js';
import { pushEnabled, saveSubscription } from '../push.js';

const router = Router();

// GET /api/push/public-key: the browser needs the VAPID *public* key to subscribe.
// (The private key never leaves the server.)
router.get('/public-key', (req, res) => {
  res.json({ enabled: pushEnabled, publicKey: pushEnabled ? config.vapid.publicKey : null });
});

// POST /api/push/subscribe  { subscription, order_id? }: students only
router.post('/subscribe', requireRole('student'), (req, res) => {
  const sub = req.body?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || !/^https:\/\//.test(sub.endpoint)) {
    return res.status(400).json({ error: 'Invalid push subscription' });
  }
  let orderId = Number(req.body?.order_id) || null;
  if (orderId && !db.prepare('SELECT 1 FROM orders WHERE id = ? AND student_id = ?').get(orderId, req.user.id)) orderId = null;
  saveSubscription(req.user.id, orderId, sub);
  res.status(201).json({ ok: true });
});

export default router;
