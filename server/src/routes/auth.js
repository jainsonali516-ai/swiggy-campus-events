// /api/auth/*: sign up, log in, who am I.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, publicUser, requireAuth } from '../auth.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/signup  { name, email, password, role: 'student' | 'vendor' }
// Organiser and Swiggy team accounts can't be created here; they are seeded only (PRD FR-2).
router.post('/signup', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const role = req.body?.role;

  const errors = {};
  if (name.length < 2) errors.name = 'Please enter your name';
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters';
  if (!['student', 'vendor'].includes(role)) errors.role = 'Choose Student or Stall owner';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists', fields: { email: 'Already registered, try logging in' } });
  }

  const hash = bcrypt.hashSync(password, 10);
  const id = Number(db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, hash, role).lastInsertRowid);
  const user = { id, name, email, role };
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// Very small login rate limit: 10 failed attempts per email per 10 minutes.
const failedLogins = new Map(); // email -> { count, firstAt }
const LIMIT = 10;
const WINDOW_MS = 10 * 60 * 1000;

// POST /api/auth/login  { email, password }
router.post('/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const entry = failedLogins.get(email);
  if (entry && Date.now() - entry.firstAt < WINDOW_MS && entry.count >= LIMIT) {
    return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    const fresh = !entry || Date.now() - entry.firstAt >= WINDOW_MS;
    failedLogins.set(email, fresh ? { count: 1, firstAt: Date.now() } : { ...entry, count: entry.count + 1 });
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  failedLogins.delete(email);
  res.json({ token: signToken(row), user: publicUser(row) });
});

// GET /api/auth/me: the logged-in user (used when the app reloads)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
