// Seed script: wipes the database and fills it with demo data.
//   npm run seed
//
// Creates: 1 event (3-day fest), 3 approved societies + 1 pending,
// 8 stalls (7 approved, 1 pending), Indian campus menus, demo accounts,
// some event registrations, orders and student reviews, so every screen has data.
// All of this is SIMULATED seed data.
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { db, transaction, SCHEMA } from './db.js';
import { splitFor } from './fees.js';

// Keep an existing Swiggy connection, so you don't have to sign in to Swiggy
// again after every re-seed.
const savedSwiggy = db.prepare('SELECT * FROM swiggy_connection WHERE id = 1').get() || null;

// Empty the database IN PLACE (drop every table, then recreate them). We don't
// delete the file, because a running server would keep using the old deleted file.
db.exec('PRAGMA foreign_keys = OFF');
const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).all();
for (const t of tables) db.exec(`DROP TABLE IF EXISTS "${t.name}"`);
db.exec('PRAGMA foreign_keys = ON');
db.exec(SCHEMA);

const DEMO_PASSWORD = 'demo1234';
const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);

const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
const user = (name, email, role) => Number(insertUser.run(name, email, hash, role).lastInsertRowid);

transaction(() => {
  // ---------- Accounts ----------
  const organiser = user('Priya Menon (Organiser)', 'organiser@demo.in', 'organiser');
  user('Riya Kapoor (Swiggy team)', 'swiggy@demo.in', 'swiggy'); // checks stalls' food licences, sees the money split
  const student = user('Aarav Sharma', 'student@demo.in', 'student'); // NOT registered: shows the register step
  const vendor = user('Rohan Kulkarni', 'vendor@demo.in', 'vendor');  // owns "Maggi & Chai Point" (Dance Club)
  const vendors = {
    chaat: user('Sneha Patil', 'chaat@demo.in', 'vendor'),
    momo: user('Tenzin Dorjee', 'momo@demo.in', 'vendor'),
    biryani: user('Imran Qureshi', 'biryani@demo.in', 'vendor'),
    dosa: user('Lakshmi Iyer', 'dosa@demo.in', 'vendor'),
    rolls: user('Kabir Mehta', 'rolls@demo.in', 'vendor'),
    shakes: user('Neha Joshi', 'shakes@demo.in', 'vendor'),
    pizza: user('Arjun Nair', 'pizza@demo.in', 'vendor'),
  };
  const otherStudents = [
    ['Ishita Verma', 'ishita@demo.in', 'CS21-034'], ['Vivaan Reddy', 'vivaan@demo.in', 'ME22-011'],
    ['Ananya Gupta', 'ananya@demo.in', 'EC21-078'], ['Kunal Deshmukh', 'kunal@demo.in', null],
    ['Meera Pillai', 'meera@demo.in', 'BBA23-005'], ['Siddharth Rao', 'sid@demo.in', 'CS23-102'],
    ['Diya Banerjee', 'diya@demo.in', null], ['Yash Agarwal', 'yash@demo.in', 'IT22-047'],
  ].map(([name, email, roll]) => ({ id: user(name, email, 'student'), roll }));

  // ---------- Event: a 3-day college fest running now ----------
  const eventId = Number(db.prepare(
    `INSERT INTO events (name, slug, start_date, end_date, location, description) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    "Utsav '26: Annual College Fest", 'utsav-2026', '2026-12-20', '2026-12-22',
    'Main Lawns, Riverside College of Engineering, New Delhi',
    'Three days of music, dance and food. Order ahead and skip the queue.'
  ).lastInsertRowid);

  // ---------- Societies (NEW-1) ----------
  const insSociety = db.prepare(`INSERT INTO societies
    (name, college, contact_name, contact_email, phone, description, owner_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const college = 'Riverside College of Engineering';
  const soc = (name, contact, email, phone, desc, owner, status) =>
    Number(insSociety.run(name, college, contact, email, phone, desc, owner, status).lastInsertRowid);
  const danceClub = soc('Dance Club', 'Rohan Kulkarni', 'dance@demo.in', '9800000001', 'Western and folk dance crew; runs a fundraiser stall every fest.', vendor, 'approved');
  const rotaract = soc('Rotaract Club', 'Sneha Patil', 'rotaract@demo.in', '9800000002', 'Community service club. Stall profits go to the village school drive.', vendors.chaat, 'approved');
  const ecell = soc('E-Cell', 'Kabir Mehta', 'ecell@demo.in', '9800000003', 'Entrepreneurship Cell: students run a real food business for 3 days.', vendors.rolls, 'approved');
  soc('Music Society', 'Arjun Nair', 'music@demo.in', '9800000004', 'Band and acoustic nights. New this year.', vendors.pizza, 'pending'); // for the approval demo

  // ---------- Stalls + menus ----------
  const insStall = db.prepare(`INSERT INTO stalls
    (event_id, owner_id, society_id, name, tag, description, fssai_no, order_prefix, status, organiser_status, swiggy_status, is_open)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insItem = db.prepare(`INSERT INTO menu_items
    (stall_id, name, category, price, is_veg, is_available) VALUES (?, ?, ?, ?, ?, ?)`);

  // item rows: [name, category, price, isVeg, isAvailable]
  const stalls = [
    { owner: vendor, society: danceClub, name: 'Maggi & Chai Point', tag: 'Snacks & Chai', prefix: 'A',
      desc: 'Hostel-style Maggi, cutting chai and vada pav.', items: [
        ['Masala Maggi', 'Maggi', 50, 1, 1], ['Cheese Maggi', 'Maggi', 70, 1, 1], ['Egg Maggi', 'Maggi', 70, 0, 1],
        ['Vada Pav', 'Snacks', 25, 1, 1], ['Bun Maska', 'Snacks', 30, 1, 1], ['Cutting Chai', 'Beverages', 15, 1, 1],
        ['Cold Coffee', 'Beverages', 60, 1, 0]] },
    { owner: vendors.chaat, society: rotaract, name: 'Chaat Corner', tag: 'Chaat', prefix: 'B',
      desc: 'Mumbai-style chaat, made fresh.', items: [
        ['Pani Puri (6 pcs)', 'Chaat', 40, 1, 1], ['Sev Puri', 'Chaat', 50, 1, 1], ['Dahi Papdi Chaat', 'Chaat', 60, 1, 1],
        ['Bhel Puri', 'Chaat', 40, 1, 1], ['Ragda Pattice', 'Chaat', 60, 1, 1], ['Masala Lemonade', 'Beverages', 30, 1, 1]] },
    { owner: vendors.momo, society: null, name: 'Momo Mania', tag: 'Momos', prefix: 'C',
      desc: 'Steamed, fried and kurkure momos with red chutney.', items: [
        ['Veg Steamed Momos', 'Steamed', 70, 1, 1], ['Paneer Steamed Momos', 'Steamed', 90, 1, 1],
        ['Chicken Steamed Momos', 'Steamed', 90, 0, 1], ['Chicken Fried Momos', 'Fried', 110, 0, 1],
        ['Kurkure Chicken Momos', 'Fried', 130, 0, 0]] },
    { owner: vendors.biryani, society: null, name: 'Biryani Baithak', tag: 'Biryani', prefix: 'D',
      desc: 'Hyderabadi dum biryani in handi portions.', items: [
        ['Chicken Dum Biryani', 'Biryani', 160, 0, 1], ['Veg Dum Biryani', 'Biryani', 120, 1, 1],
        ['Egg Biryani', 'Biryani', 130, 0, 1], ['Chicken 65', 'Starters', 140, 0, 1], ['Boondi Raita', 'Sides', 30, 1, 1]] },
    { owner: vendors.dosa, society: null, name: 'Dosa Junction', tag: 'South Indian', prefix: 'E',
      desc: 'Crispy dosas and filter coffee.', items: [
        ['Masala Dosa', 'Dosa', 70, 1, 1], ['Plain Dosa', 'Dosa', 50, 1, 1], ['Mysore Masala Dosa', 'Dosa', 90, 1, 0],
        ['Idli Vada (2+1)', 'Tiffin', 50, 1, 1], ['Filter Coffee', 'Beverages', 25, 1, 1]] },
    { owner: vendors.rolls, society: ecell, name: 'Frankie Express', tag: 'Rolls', prefix: 'F',
      desc: 'Kathi rolls and frankies, wrapped to go.', items: [
        ['Aloo Frankie', 'Veg Rolls', 60, 1, 1], ['Paneer Tikka Roll', 'Veg Rolls', 90, 1, 1],
        ['Egg Roll', 'Non-veg Rolls', 70, 0, 1], ['Chicken Tikka Roll', 'Non-veg Rolls', 110, 0, 1]] },
    { owner: vendors.shakes, society: null, name: 'Shake It Up', tag: 'Shakes & Desserts', prefix: 'G',
      desc: 'Thick shakes, lassi and brownies.', items: [
        ['Mango Lassi', 'Lassi', 60, 1, 1], ['Oreo Shake', 'Shakes', 90, 1, 1], ['KitKat Shake', 'Shakes', 100, 1, 1],
        ['Cold Coffee', 'Shakes', 70, 1, 1], ['Chocolate Brownie', 'Desserts', 60, 1, 1]] },
    // Pending stall: needs BOTH the organiser and the Swiggy team to approve it (the demo). Hidden from students.
    { owner: vendors.pizza, society: null, name: 'Slice of Heaven', tag: 'Pizza', prefix: 'H', status: 'pending',
      desc: 'Wood-fired style pizza slices.', items: [
        ['Margherita Slice', 'Pizza', 99, 1, 1], ['Paneer Tikka Slice', 'Pizza', 129, 1, 1], ['Chicken Tikka Slice', 'Pizza', 149, 0, 1]] },
  ];

  const stallIds = {};
  stalls.forEach((s, n) => {
    const status = s.status || 'approved'; // seeded stalls: both halves match the final status
    // Made-up 14-digit FSSAI licence numbers (demo data, not real licences)
    const fssai = `1002${6000004213 + n * 7319}`;
    const id = Number(insStall.run(eventId, s.owner, s.society, s.name, s.tag, s.desc, fssai, s.prefix, status, status, status, 1).lastInsertRowid);
    stallIds[s.prefix] = id;
    for (const [name, cat, price, veg, avail] of s.items) insItem.run(id, name, cat, price, veg, avail);
  });

  // Minutes each stall takes per order (the stall owner can change this). Used for wait times.
  const PREP = { A: 3, B: 3, C: 5, D: 4, E: 6, F: 4, G: 3, H: 5 };
  for (const [prefix, m] of Object.entries(PREP)) db.prepare('UPDATE stalls SET prep_minutes = ? WHERE order_prefix = ?').run(m, prefix);

  // ---------- Event registrations (NEW-2). The main demo student is left unregistered. ----------
  const insReg = db.prepare('INSERT INTO event_registrations (event_id, student_id, roll_no, phone) VALUES (?, ?, ?, ?)');
  otherStudents.forEach((s, i) => insReg.run(eventId, s.id, s.roll, i % 3 === 0 ? `98765432${10 + i}` : null));
  // The organiser's plan for the fest (draft: not yet sent to the Swiggy team), so the
  // "Plan & vendors" tab shows what's missing: 2 snack stalls wanted but 1 there, and no dessert stall.
  db.prepare('INSERT INTO event_plans (event_id, event_type, budget, wants_sponsors, notes, needs) VALUES (?, ?, ?, ?, ?, ?)').run(eventId, 'cultural', 30000, 1, // sample budget
    'Main stage evening shows, food area near the parking lot',
    JSON.stringify({ snacks: 2, chaat: 1, meals: 1, chinese: 1, south: 1, rolls: 1, drinks: 1, desserts: 1 }));

  // ---------- Some orders, so the live board and stats are not empty ----------
  // SEED_TODAY_ORDERS=false skips today's sample orders (an empty live board for recording a demo).
  // Past orders stay: they carry the student reviews and Ishita's loyalty stamps.
  const todayOrders = process.env.SEED_TODAY_ORDERS !== 'false';
  const insOrder = db.prepare(`INSERT INTO orders (stall_id, student_id, seq, order_no, status, total,
      platform_fee, swiggy_commission, organiser_share, vendor_payout, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`);
  const insOI = db.prepare('INSERT INTO order_items (order_id, item_id, name_snapshot, price_snapshot, qty) VALUES (?, ?, ?, ?, ?)');
  const itemsOf = (stallId) => db.prepare('SELECT * FROM menu_items WHERE stall_id = ? AND is_available = 1').all(stallId);

  // ---------- Yesterday: collected orders WITH student reviews (ratings for the stall list) ----------
  // [stall prefix, [rating, comment|null], ...]. Shake It Up gets low ratings, so the Swiggy
  // team's "Top stalls" tab shows a food quality warning in the demo.
  const insReview = db.prepare('INSERT INTO reviews (order_id, stall_id, student_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, datetime(\'now\', ?))');
  const pastReviews = [
    ['A', [5, 'Best cutting chai on campus!'], [4, 'Masala Maggi just like the hostel, quick too'], [5, 'Cheese Maggi was perfect after the dance show'], [4, null]],
    ['B', [4, 'Pani puri was super fresh'], [5, 'Sev puri had the perfect crunch'], [4, 'Good chaat, a bit spicy for me']],
    ['C', [4, 'Chicken momos were hot and juicy'], [3, 'Tasty but the portion was small'], [4, null]],
    ['D', [5, 'Huge portion, tasted like Hyderabad'], [5, 'Best biryani at the fest, got it in 10 minutes'], [4, 'Raita was a nice touch'], [5, 'Ordered from the queue line, collected without waiting!'], [4, 'Worth the price']],
    ['E', [4, 'Crispy dosa, good chutney'], [4, 'Filter coffee was strong, loved it']],
    ['F', [3, 'Roll was okay, a little dry'], [4, 'Paneer tikka roll was good']],
    ['G', [3, 'Oreo shake was fine'], [2, 'Shake was watery and not cold'], [3, null], [2, 'Waited 20 minutes for a lassi']],
  ];
  const seqByStall = {};
  let k = 0;
  for (const [prefix, ...reviews] of pastReviews) {
    const stallId = stallIds[prefix];
    const menu = itemsOf(stallId);
    for (const [rating, comment] of reviews) {
      const seq = (seqByStall[prefix] = (seqByStall[prefix] || 0) + 1);
      const m = menu[k % menu.length];
      const studentId = otherStudents[k % otherStudents.length].id;
      const ago = `-${26 - (k % 6)} hours`;
      const sp = splitFor(m.price);
      const orderId = Number(insOrder.run(stallId, studentId, seq, `${prefix}-${String(seq).padStart(3, '0')}`, 'collected', m.price,
        sp.platform_fee, sp.swiggy_commission, sp.organiser_share, sp.vendor_payout, ago, ago).lastInsertRowid);
      insOI.run(orderId, m.id, m.name, m.price, 1);
      insReview.run(orderId, stallId, studentId, rating, comment, ago);
      k++;
    }
  }

  // ---------- Loyalty card (loyalty.js): every approved stall runs it in the demo ----------
  db.prepare(`UPDATE stalls SET loyalty_on = 1 WHERE status = 'approved'`).run();
  // Ishita is a regular at Maggi & Chai Point: 9 collected app orders in all (with the 2 above/below),
  // so she is "Loyal" (10% off), has 4 of 5 stamps, and a ₹30 reward from her 5th order to use.
  {
    const ishita = otherStudents[0].id;
    const stallId = stallIds.A;
    const menu = itemsOf(stallId);
    for (let j = 0; j < (todayOrders ? 7 : 8); j++) { // one more when today's sample order of hers is skipped
      const seq = (seqByStall.A = (seqByStall.A || 0) + 1);
      const m = menu[j % menu.length];
      const ago = `-${3 * 24 - j * 7} hours`;
      const sp = splitFor(m.price);
      const orderId = Number(insOrder.run(stallId, ishita, seq, `A-${String(seq).padStart(3, '0')}`, 'collected', m.price,
        sp.platform_fee, sp.swiggy_commission, sp.organiser_share, sp.vendor_payout, ago, ago).lastInsertRowid);
      insOI.run(orderId, m.id, m.name, m.price, 1);
    }
    const fifth = db.prepare(`SELECT id, created_at FROM orders WHERE student_id = ? AND stall_id = ? AND status = 'collected'
      ORDER BY created_at, id LIMIT 1 OFFSET 4`).get(ishita, stallId);
    db.prepare(`INSERT INTO loyalty_rewards (code, student_id, stall_id, amount, earned_order_id, expires_at, created_at)
      VALUES ('CHAI30', ?, ?, 30, ?, datetime(?, '+30 days'), ?)`).run(ishita, stallId, fifth.id, fifth.created_at, fifth.created_at);
  }

  // ---------- Today ----------
  // [stall prefix, status, minutes ago]
  const sampleOrders = [
    ['A', 'collected', 95], ['A', 'collected', 80], ['A', 'ready', 9], ['A', 'preparing', 5], ['A', 'placed', 2],
    ['B', 'collected', 70], ['B', 'ready', 6], ['B', 'preparing', 3],
    ['C', 'collected', 60], ['C', 'preparing', 4],
    ['D', 'collected', 50], ['D', 'collected', 40], ['D', 'ready', 8],
    ['E', 'preparing', 7], ['F', 'collected', 30], ['G', 'placed', 1],
  ];
  if (todayOrders) sampleOrders.forEach(([prefix, status, minsAgo], i) => {
    const stallId = stallIds[prefix];
    const seq = (seqByStall[prefix] = (seqByStall[prefix] || 0) + 1);
    const menu = itemsOf(stallId);
    const picks = [menu[i % menu.length], menu[(i + 2) % menu.length]];
    const lines = picks.map((m, k) => ({ m, qty: k === 0 ? 1 + (i % 2) : 1 }));
    const total = lines.reduce((sum, l) => sum + l.m.price * l.qty, 0);
    const studentId = otherStudents[i % otherStudents.length].id;
    const orderNo = `${prefix}-${String(seq).padStart(3, '0')}`;
    const ago = `-${minsAgo} minutes`;
    const sp = splitFor(total);
    const orderId = Number(insOrder.run(stallId, studentId, seq, orderNo, status, total,
      sp.platform_fee, sp.swiggy_commission, sp.organiser_share, sp.vendor_payout, ago, ago).lastInsertRowid);
    for (const l of lines) insOI.run(orderId, l.m.id, l.m.name, l.m.price, l.qty);
  });

  // Restore the Swiggy connection kept from the previous database, if any
  if (savedSwiggy) {
    db.prepare(`INSERT INTO swiggy_connection (id, client_id, access_token, refresh_token, expires_at, address_id, connected_by)
                VALUES (1, ?, ?, ?, ?, ?, ?)`).run(savedSwiggy.client_id, savedSwiggy.access_token,
      savedSwiggy.refresh_token, savedSwiggy.expires_at, savedSwiggy.address_id, organiser);
  }
});

const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
console.log('Seeded database at', config.dbFile);
console.log(`  users ${count('users')}, events ${count('events')}, societies ${count('societies')}, stalls ${count('stalls')},`
  + ` menu items ${count('menu_items')}, registrations ${count('event_registrations')}, orders ${count('orders')}, reviews ${count('reviews')}`);
console.log(`\nDemo logins (password for all: ${DEMO_PASSWORD})`);
console.log('  organiser@demo.in   organiser');
console.log('  swiggy@demo.in      Swiggy team (food licence checks + money split)');
console.log('  student@demo.in     student (not yet registered for the event)');
console.log('  vendor@demo.in      vendor (Maggi & Chai Point, Dance Club)');
console.log('  ishita@demo.in      student, a "Loyal" regular at Maggi & Chai Point (reward code CHAI30)');
console.log(`\nEvent page: ${config.publicAppUrl}/e/utsav-2026`);
