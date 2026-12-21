// Login tokens (JWT) and route guards.
//
// After login the browser gets a signed token. It sends it back on every request as
//   Authorization: Bearer <token>
// requireAuth checks the token; requireRole checks the user's role ON THE SERVER,
// so typing /vendor into the address bar can't give a student vendor data.
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '7d' });
}

// The user fields that are safe to send to the browser (never the password hash)
export function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

// Reads the token if present and sets req.user. Never blocks.
export function optionalAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.sub);
      if (user) req.user = user;
    } catch { /* invalid or expired token: treat as logged out */ }
  }
  next();
}

// Blocks the request with 401 unless the user is logged in.
export function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) return res.status(401).json({ error: 'Please log in first' });
    next();
  });
}

// Blocks the request with 403 unless the logged-in user has one of the given roles.
// Usage: router.get('/x', requireRole('vendor'), handler)
export function requireRole(...roles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: `This page is only for ${roles.join(' / ')} accounts` });
      }
      next();
    });
  };
}
