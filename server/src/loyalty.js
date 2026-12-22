// Loyalty card: one per student per stall. The stall owner turns it on (the stall pays for
// the discounts, to win repeat customers). Only orders COLLECTED through the app count, so
// going around the app means losing your stamps and your discount.
//
//   Frequency discount: after 3 collected orders at a stall you are a "Regular" (5% off every
//                       app order there); after 8 you are "Loyal" (10% off).
//   Stamp reward:       every 5th collected order earns a ₹30 reward code, valid 30 days.
//                       Use it in the app at checkout, or show the code at the stall counter
//                       (offline visit): the stall owner types it in and gives ₹30 off the bill.
//
// These are EXAMPLE settings for the prototype. Amounts are illustrative, like every other money figure here.
import { randomInt } from 'node:crypto';
import { db } from './db.js';

export const LOYALTY = {
  stampsPerReward: 5,
  rewardAmount: 30,     // ₹ off
  rewardValidDays: 30,
  tiers: [              // highest first
    { key: 'loyal', label: 'Loyal', min: 8, percent: 10 },
    { key: 'regular', label: 'Regular', min: 3, percent: 5 },
  ],
};

export const tierFor = (collected) => LOYALTY.tiers.find((t) => collected >= t.min) || null;
export const nextTierFor = (collected) => [...LOYALTY.tiers].reverse().find((t) => collected < t.min) || null;

export const collectedCount = (studentId, stallId) => db.prepare(
  `SELECT COUNT(*) AS n FROM orders WHERE student_id = ? AND stall_id = ? AND status = 'collected'`).get(studentId, stallId).n;

const ACTIVE = `status = 'active' AND expires_at > datetime('now')`;
export const activeRewards = (studentId, stallId) => db.prepare(
  `SELECT id, code, amount, expires_at, created_at FROM loyalty_rewards
   WHERE student_id = ? AND stall_id = ? AND ${ACTIVE} ORDER BY id`).all(studentId, stallId);

// The student's card at one stall, as the app shows it
export function cardFor(studentId, stall) {
  const collected = collectedCount(studentId, stall.id);
  const tier = tierFor(collected);
  const next = nextTierFor(collected);
  return {
    stall_id: stall.id,
    on: Boolean(stall.loyalty_on),
    collected,
    stamps: collected % LOYALTY.stampsPerReward,
    stamps_per_reward: LOYALTY.stampsPerReward,
    reward_amount: LOYALTY.rewardAmount,
    tier: tier && { key: tier.key, label: tier.label, percent: tier.percent },
    next_tier: next && { label: next.label, percent: next.percent, orders_to_go: next.min - collected },
    rewards: activeRewards(studentId, stall.id),
  };
}

// Discounts for a new app order. Prices come from the database; the reward must be the student's own.
// Returns { discount, reward_discount, total, reward } or { error }.
export function priceOrder({ studentId, stall, foodTotal, rewardId }) {
  const tier = stall.loyalty_on ? tierFor(collectedCount(studentId, stall.id)) : null;
  const discount = tier ? Math.round((foodTotal * tier.percent) / 100) : 0;
  let reward = null;
  let rewardDiscount = 0;
  if (rewardId) {
    reward = db.prepare(`SELECT * FROM loyalty_rewards WHERE id = ? AND student_id = ? AND stall_id = ? AND ${ACTIVE}`)
      .get(Number(rewardId), studentId, stall.id);
    if (!reward) return { error: 'That reward is used up or has expired. Please refresh.' };
    rewardDiscount = Math.min(reward.amount, foodTotal - discount);
  }
  return { discount, reward_discount: rewardDiscount, total: foodTotal - discount - rewardDiscount, reward, tier };
}

// Unambiguous letters and numbers (no 0/O, 1/I/L), easy to read out at a counter
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newCode() {
  for (;;) {
    let code = '';
    for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
    if (!db.prepare('SELECT 1 FROM loyalty_rewards WHERE code = ?').get(code)) return code;
  }
}

// Called when the vendor marks an order "collected". Every 5th collected order earns a reward
// (only while the stall runs the loyalty card). Returns the new reward or null.
export function stampCollected(order, stall) {
  if (!stall.loyalty_on) return null;
  const n = collectedCount(order.student_id, stall.id);
  if (n === 0 || n % LOYALTY.stampsPerReward !== 0) return null;
  const code = newCode();
  db.prepare(`INSERT INTO loyalty_rewards (code, student_id, stall_id, amount, earned_order_id, expires_at)
    VALUES (?, ?, ?, ?, ?, datetime('now', ?))`).run(code, order.student_id, stall.id, LOYALTY.rewardAmount, order.id,
    `+${LOYALTY.rewardValidDays} days`);
  return db.prepare('SELECT * FROM loyalty_rewards WHERE code = ?').get(code);
}

export const normaliseCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

// A reward code typed in at the counter, for a stall this vendor owns
export function findCounterReward(code, ownerId) {
  return db.prepare(`SELECT r.*, u.name AS student_name, s.name AS stall_name,
      (r.expires_at <= datetime('now')) AS expired
    FROM loyalty_rewards r JOIN stalls s ON s.id = r.stall_id JOIN users u ON u.id = r.student_id
    WHERE r.code = ? AND s.owner_id = ?`).get(normaliseCode(code), ownerId) || null;
}
