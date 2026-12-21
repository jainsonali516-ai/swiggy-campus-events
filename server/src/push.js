// Web Push notifications (the `web-push` package + VAPID keys from .env).
//
// How it works:
//  1. After placing an order, the student's browser asks for permission and creates a
//     "push subscription" (an address at Google/Mozilla/Apple's push service).
//  2. The browser sends that subscription to POST /api/push/subscribe; we save it.
//  3. When a vendor marks the order "ready", notifyOrderReady() sends a message to that
//     address. The service worker (client/public/sw.js) shows it, even if the tab is closed.
import webpush from 'web-push';
import { config } from './config.js';
import { db } from './db.js';

// No keys set (e.g. a fresh hosted demo)? Make a pair for this run. Subscriptions are
// saved in the same database, which resets on restart anyway, so this is safe.
if (!config.vapid.publicKey || !config.vapid.privateKey) {
  const keys = webpush.generateVAPIDKeys();
  config.vapid.publicKey = keys.publicKey;
  config.vapid.privateKey = keys.privateKey;
  console.log('[push] No VAPID keys in settings: generated a temporary pair for this run');
}
export const pushEnabled = Boolean(config.vapid.publicKey && config.vapid.privateKey);
if (pushEnabled) {
  webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
} else {
  console.warn('[push] VAPID keys missing in .env: push notifications are off (the in-app banner still works)');
}

export function saveSubscription(userId, orderId, sub) {
  db.prepare(`INSERT INTO push_subscriptions (user_id, order_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, order_id = excluded.order_id,
                p256dh = excluded.p256dh, auth = excluded.auth`)
    .run(userId, orderId ?? null, sub.endpoint, sub.keys.p256dh, sub.keys.auth);
}

// Sends to every device the student has subscribed. Returns how many succeeded.
export async function notifyOrderReady(order) {
  if (!pushEnabled) return 0;
  const subs = db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?').all(order.student_id);
  const payload = JSON.stringify({
    title: `Order #${order.order_no} is ready! 🎉`,
    body: `Go to ${order.stall_name} and show your order number.`,
    url: `/orders/${order.id}`,
    tag: `order-${order.id}`, // replaces an older notification for the same order
  });

  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 30 });
      sent++;
    } catch (err) {
      // 404/410 = the browser unsubscribed or the subscription expired: forget it
      if (err.statusCode === 404 || err.statusCode === 410) db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(s.id);
      else console.error(`[push] send failed (${err.statusCode || ''}): ${err.body || err.message}`);
    }
  }));
  console.log(`[push] order ${order.order_no} ready: sent to ${sent}/${subs.length} device(s)`);
  return sent;
}
