// Pickup time slots: a student can order now ("As soon as possible") or pick a 15-minute slot later.
//
// Times are stored in UTC as SQLite text ("YYYY-MM-DD HH:MM:SS"), like created_at.
// India is UTC+5:30, so 15-minute steps in UTC are also :00, :15, :30, :45 in India.
//
// Each slot takes only as many orders as the stall can make in 15 minutes
// (15 / minutes per order, at least 1), so the stall is never overloaded.
import { db } from './db.js';

export const SLOT_MINUTES = 15;
export const LEAD_MINUTES = 20; // the earliest slot is at least this far away
export const HORIZON_HOURS = 6; // slots offered up to this far ahead
// A scheduled order joins the stall's live queue this many minutes before its pickup time
export const DUE_MINUTES = 15;

export const toSql = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

export const slotCapacity = (prepMinutes) => Math.max(1, Math.floor(SLOT_MINUTES / prepMinutes));

// List of { at, left, full } for a stall, from the earliest slot onwards
export function slotsFor(stall, now = new Date()) {
  const step = SLOT_MINUTES * 60 * 1000;
  const first = Math.ceil((now.getTime() + LEAD_MINUTES * 60 * 1000) / step) * step;
  const count = (HORIZON_HOURS * 60) / SLOT_MINUTES;
  const cap = slotCapacity(stall.prep_minutes);
  const booked = new Map(
    db.prepare(`SELECT pickup_at, COUNT(*) AS n FROM orders
      WHERE stall_id = ? AND pickup_at >= ? AND status != 'rejected' GROUP BY pickup_at`)
      .all(stall.id, toSql(new Date(first))).map((r) => [r.pickup_at, r.n]),
  );
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = toSql(new Date(first + i * step));
    const left = Math.max(0, cap - (booked.get(at) || 0));
    out.push({ at, left, full: left === 0 });
  }
  return { capacity: cap, slots: out };
}
