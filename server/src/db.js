// SQLite database: one file at server/data/campus.db.
// Uses Node's built-in `node:sqlite` module, so there is nothing native to install.
//
// Tables follow PRD section 9.2, plus the team's NEW tables:
//   societies (NEW-1), event_registrations (NEW-2), swiggy_demo_orders (NEW-3).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });

export const db = new DatabaseSync(config.dbFile);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student','vendor','organiser','swiggy')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  start_date  TEXT NOT NULL,          -- YYYY-MM-DD
  end_date    TEXT NOT NULL,
  location    TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- NEW-1: college societies/clubs, registered by a vendor account, approved by an organiser
CREATE TABLE IF NOT EXISTS societies (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  college       TEXT NOT NULL,
  contact_name  TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  phone         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  owner_id      INTEGER NOT NULL REFERENCES users(id),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stalls (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id      INTEGER NOT NULL REFERENCES events(id),
  owner_id      INTEGER NOT NULL REFERENCES users(id),
  society_id    INTEGER REFERENCES societies(id),      -- NULL = outside vendor
  name          TEXT NOT NULL,
  tag           TEXT NOT NULL DEFAULT '',              -- cuisine, e.g. "Chaat"
  description   TEXT NOT NULL DEFAULT '',
  order_prefix  TEXT NOT NULL,                         -- letter used in order numbers, e.g. "A" in A-014
  -- status is the FINAL result: 'approved' (live for students) only when BOTH the organiser
  -- and the Swiggy team approve; 'rejected' if either rejects. See stallApproval.js.
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  organiser_status TEXT NOT NULL DEFAULT 'pending' CHECK (organiser_status IN ('pending','approved','rejected')),  -- space at the fest
  swiggy_status    TEXT NOT NULL DEFAULT 'pending' CHECK (swiggy_status IN ('pending','approved','rejected')),     -- food licence + hygiene check
  fssai_no      TEXT,                                  -- food licence number given by the vendor (demo data)
  swiggy_note   TEXT,                                  -- reason shown to the vendor if the Swiggy team rejects
  is_open       INTEGER NOT NULL DEFAULT 1,
  prep_minutes  INTEGER NOT NULL DEFAULT 4,            -- the stall owner's estimate: minutes to make one order
  loyalty_on    INTEGER NOT NULL DEFAULT 0,            -- 1 = the stall runs the loyalty card (see loyalty.js)
  category      TEXT,                                  -- plan category it fills, set by the organiser ("counts as"); NULL = guessed from the tag
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS menu_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id      INTEGER NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT '',
  price         INTEGER NOT NULL CHECK (price >= 0),   -- whole rupees
  is_veg        INTEGER NOT NULL DEFAULT 1,
  is_available  INTEGER NOT NULL DEFAULT 1,
  is_draft      INTEGER NOT NULL DEFAULT 0,            -- 1 = imported from Swiggy, not yet published
  source        TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','swiggy_import')),
  swiggy_ref_price INTEGER,                            -- Swiggy's price, shown to the vendor as a hint only
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id      INTEGER NOT NULL REFERENCES stalls(id),
  student_id    INTEGER NOT NULL REFERENCES users(id),
  seq           INTEGER NOT NULL,                      -- 14 in A-014
  order_no      TEXT NOT NULL,                         -- "A-014"
  status        TEXT NOT NULL DEFAULT 'placed'
                CHECK (status IN ('placed','preparing','ready','collected','rejected')),
  total         INTEGER NOT NULL,                      -- food total (what the stall's menu prices add up to)
  -- Money split (SIMULATED, see fees.js). Student pays total + platform_fee.
  platform_fee     INTEGER NOT NULL DEFAULT 0,         -- paid by the student, kept by Swiggy
  swiggy_commission INTEGER NOT NULL DEFAULT 0,        -- % of food total, kept by Swiggy
  organiser_share  INTEGER NOT NULL DEFAULT 0,         -- % of food total, goes to the fest committee
  vendor_payout    INTEGER NOT NULL DEFAULT 0,         -- the rest, goes to the stall
  reject_reason TEXT,
  pickup_at     TEXT,                                  -- chosen pickup slot (UTC); NULL = as soon as possible
  -- Loyalty (see loyalty.js). total is AFTER these: food price - discount - reward_discount.
  discount        INTEGER NOT NULL DEFAULT 0,          -- frequency discount (Regular 5% / Loyal 10%)
  reward_discount INTEGER NOT NULL DEFAULT 0,          -- a ₹30 stamp reward used on this order
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (stall_id, seq)                               -- unique per stall (a stall belongs to one event)
);

-- Name and price are copied ("snapshotted") so later menu edits don't change past orders
CREATE TABLE IF NOT EXISTS order_items (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id       INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id        INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
  name_snapshot  TEXT NOT NULL,
  price_snapshot INTEGER NOT NULL,
  qty            INTEGER NOT NULL CHECK (qty > 0)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  order_id   INTEGER REFERENCES orders(id),
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- NEW-2: a student must be registered for the event to place an order
CREATE TABLE IF NOT EXISTS event_registrations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id   INTEGER NOT NULL REFERENCES events(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  roll_no    TEXT,
  phone      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, student_id)
);

-- Student reviews: one per COLLECTED order, 1-5 stars + optional comment.
-- Stall ratings (shown to students, used to sort the stall list) are the average of these.
CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL UNIQUE REFERENCES orders(id),
  stall_id   INTEGER NOT NULL REFERENCES stalls(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row only (id = 1): the team's single Swiggy connection. Server-side only.
CREATE TABLE IF NOT EXISTS swiggy_connection (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  client_id     TEXT,
  access_token  TEXT,
  refresh_token TEXT,
  expires_at    INTEGER,          -- unix ms
  address_id    TEXT,             -- saved delivery address used for menu/cart calls
  connected_by  INTEGER REFERENCES users(id),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- NEW-3: demo checkout for "Order from Swiggy". NOT a real Swiggy order.
CREATE TABLE IF NOT EXISTS swiggy_demo_orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  demo_order_code TEXT NOT NULL UNIQUE,   -- fake ID shown to the user
  user_id         INTEGER NOT NULL REFERENCES users(id),
  restaurant_name TEXT NOT NULL,
  items_json      TEXT NOT NULL,
  total           INTEGER NOT NULL,
  is_simulated    INTEGER NOT NULL DEFAULT 0,  -- 1 if cart came from cached/simulated data
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Photos of a stall, uploaded by its owner. Students and the Swiggy team see them.
-- Stored in the database (small, resized JPEGs) so the demo needs no file storage.
CREATE TABLE IF NOT EXISTS stall_photos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id   INTEGER NOT NULL REFERENCES stalls(id),
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Saved review summaries (one per stall), made again only when new reviews arrive. See ai/reviewSummary.js
CREATE TABLE IF NOT EXISTS review_summaries (
  stall_id     INTEGER PRIMARY KEY REFERENCES stalls(id),
  review_count INTEGER NOT NULL,
  source       TEXT NOT NULL CHECK (source IN ('ai','basic')),
  body         TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Event planning: the organiser's event type and the stalls it needs (one per event). See eventPlan.js
CREATE TABLE IF NOT EXISTS event_plans (
  event_id   INTEGER PRIMARY KEY REFERENCES events(id),
  event_type TEXT,
  footfall   INTEGER,                                  -- expected number of people
  budget     INTEGER,                                  -- food / vendor budget in ₹ (optional)
  wants_sponsors INTEGER NOT NULL DEFAULT 0,           -- 1 = the society is also looking for sponsors
  notes      TEXT NOT NULL DEFAULT '',
  needs      TEXT NOT NULL DEFAULT '{}',               -- JSON { category: number of stalls wanted }
  status     TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent')), -- sent = asked Swiggy for help
  sent_at    TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Possible vendors for an event: suggested by the Swiggy team or shortlisted by the organiser.
-- Only leads: the app never contacts a restaurant.
CREATE TABLE IF NOT EXISTS vendor_leads (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id      INTEGER NOT NULL REFERENCES events(id),
  category      TEXT NOT NULL,
  source        TEXT NOT NULL CHECK (source IN ('swiggy','organiser')),
  name          TEXT NOT NULL,
  detail        TEXT NOT NULL DEFAULT '',              -- cuisines, area, rating
  restaurant_id TEXT,                                  -- Swiggy restaurant id, when found through Swiggy search
  note          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL CHECK (status IN ('suggested','shortlisted','contacted','confirmed','dismissed')), -- confirmed = organiser wants this vendor
  stall_id      INTEGER REFERENCES stalls(id),         -- the vendor's stall in the app, once they've registered (linked by the organiser)
  created_by    INTEGER NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Loyalty rewards: earned with every 5th collected order at a stall. Used once, in the app
-- (used_where 'app') or shown at the stall counter on an offline visit (used_where 'counter').
CREATE TABLE IF NOT EXISTS loyalty_rewards (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT NOT NULL UNIQUE,                -- 6 characters, e.g. "K7M2QX"
  student_id      INTEGER NOT NULL REFERENCES users(id),
  stall_id        INTEGER NOT NULL REFERENCES stalls(id),
  amount          INTEGER NOT NULL,                    -- ₹ off
  earned_order_id INTEGER REFERENCES orders(id),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','used')),
  used_where      TEXT CHECK (used_where IN ('app','counter')),
  used_order_id   INTEGER REFERENCES orders(id),
  used_at         TEXT,
  expires_at      TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

db.exec(SCHEMA);

// A database made by an older version of the app is missing the new columns.
const stallCols = db.prepare('PRAGMA table_info(stalls)').all().map((c) => c.name);
// Columns added later are added in place, so an existing demo database keeps working.
if (stallCols.length && !stallCols.includes('prep_minutes')) {
  db.exec('ALTER TABLE stalls ADD COLUMN prep_minutes INTEGER NOT NULL DEFAULT 4');
}
const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
if (orderCols.length && !orderCols.includes('pickup_at')) {
  db.exec('ALTER TABLE orders ADD COLUMN pickup_at TEXT');
}
if (stallCols.length && !stallCols.includes('loyalty_on')) {
  db.exec('ALTER TABLE stalls ADD COLUMN loyalty_on INTEGER NOT NULL DEFAULT 0');
}
if (stallCols.length && !stallCols.includes('category')) {
  db.exec('ALTER TABLE stalls ADD COLUMN category TEXT');
}
const planCols = db.prepare('PRAGMA table_info(event_plans)').all().map((c) => c.name);
if (planCols.length && !planCols.includes('budget')) {
  db.exec('ALTER TABLE event_plans ADD COLUMN budget INTEGER');
  db.exec('ALTER TABLE event_plans ADD COLUMN wants_sponsors INTEGER NOT NULL DEFAULT 0');
}
const leadCols = db.prepare('PRAGMA table_info(vendor_leads)').all().map((c) => c.name);
if (leadCols.length && !leadCols.includes('stall_id')) {
  db.exec('ALTER TABLE vendor_leads ADD COLUMN stall_id INTEGER REFERENCES stalls(id)');
  console.error('\n*** Vendor "confirmed" status needs a fresh database. Run:  npm run seed  ***\n');
}
if (orderCols.length && !orderCols.includes('discount')) {
  db.exec('ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0');
  db.exec('ALTER TABLE orders ADD COLUMN reward_discount INTEGER NOT NULL DEFAULT 0');
}
if (!stallCols.includes('swiggy_status') && !process.argv[1]?.endsWith('seed.js')) {
  console.error('\n*** The database is from an older version of the app. Run:  npm run seed  ***\n');
}

// Small helper: run a function inside a transaction (all-or-nothing).
// Average rating and number of reviews for a stall (SQL snippet, used as columns in stall lists).
// The average is rounded to 1 decimal, e.g. 4.3. NULL when the stall has no reviews yet.
export const RATING_COLS = (alias = 's') => `
  (SELECT ROUND(AVG(rv.rating), 1) FROM reviews rv WHERE rv.stall_id = ${alias}.id) AS avg_rating,
  (SELECT COUNT(*) FROM reviews rv WHERE rv.stall_id = ${alias}.id) AS review_count`;

// Queue size and photos for a stall (SQL snippet, used as columns in stall lists).
//   queue_count:    orders waiting to be made now (placed or preparing, and due: see DUE)
//   scheduled_count: orders booked for a later pickup slot, not in the queue yet
//   cover_photo_id: the first photo, or NULL;  photo_count: how many photos
// SQL: an order is "due" (in the live queue) when it has no pickup slot, or its slot is within 15 minutes
export const DUE = (alias = 'o') => `(${alias}.pickup_at IS NULL OR ${alias}.pickup_at <= datetime('now', '+15 minutes'))`;

export const QUEUE_COLS = (alias = 's') => `
  ${alias}.prep_minutes AS prep_minutes,
  (SELECT COUNT(*) FROM orders q WHERE q.stall_id = ${alias}.id AND q.status IN ('placed','preparing') AND ${DUE('q')}) AS queue_count,
  (SELECT COUNT(*) FROM orders q WHERE q.stall_id = ${alias}.id AND q.status = 'placed' AND NOT ${DUE('q')}) AS scheduled_count,
  (SELECT MIN(p.id) FROM stall_photos p WHERE p.stall_id = ${alias}.id) AS cover_photo_id,
  (SELECT COUNT(*) FROM stall_photos p WHERE p.stall_id = ${alias}.id) AS photo_count`;

// Estimated minutes until a NEW order at this stall is ready: the orders ahead plus your own.
export const waitMinutes = (queueCount, prepMinutes) => (queueCount + 1) * prepMinutes;

export const photoIds = (stallId) =>
  db.prepare('SELECT id FROM stall_photos WHERE stall_id = ? ORDER BY id').all(stallId).map((p) => p.id);

export function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
