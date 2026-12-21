// A stall needs TWO approvals before students can see it:
//   organiser_status: the college organiser gives it a place at the fest
//   swiggy_status:    the Swiggy team checks the food licence (FSSAI) and hygiene
// stalls.status is the combined result, which every student-facing query uses:
//   both approved -> 'approved' (live), either rejected -> 'rejected', otherwise 'pending'.
import { db } from './db.js';

export function combinedStatus(organiserStatus, swiggyStatus) {
  if (organiserStatus === 'rejected' || swiggyStatus === 'rejected') return 'rejected';
  if (organiserStatus === 'approved' && swiggyStatus === 'approved') return 'approved';
  return 'pending';
}

// side: 'organiser' | 'swiggy'; decision: 'approved' | 'rejected'
export function decideStall(stallId, side, decision, note = null) {
  const stall = db.prepare('SELECT * FROM stalls WHERE id = ?').get(stallId);
  if (!stall) return null;
  const organiser = side === 'organiser' ? decision : stall.organiser_status;
  const swiggy = side === 'swiggy' ? decision : stall.swiggy_status;
  const status = combinedStatus(organiser, swiggy);
  const swiggyNote = side === 'swiggy' ? (decision === 'rejected' ? note : null) : stall.swiggy_note;
  db.prepare('UPDATE stalls SET organiser_status = ?, swiggy_status = ?, status = ?, swiggy_note = ? WHERE id = ?')
    .run(organiser, swiggy, status, swiggyNote, stall.id);
  return { id: stall.id, organiser_status: organiser, swiggy_status: swiggy, status, swiggy_note: swiggyNote };
}
