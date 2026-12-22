// Express backend. Routes are added phase by phase.
import express from 'express';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import vendorRoutes from './routes/vendor.js';
import organiserRoutes from './routes/organiser.js';
import stallRoutes from './routes/stalls.js';
import orderRoutes from './routes/orders.js';
import pushRoutes from './routes/push.js';
import swiggyRoutes from './routes/swiggy.js';
import partnerRoutes from './routes/partner.js';
import loyaltyRoutes from './routes/loyalty.js';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db } from './db.js';
import { getConnection } from './swiggy/oauth.js';

const app = express();
app.use(cors({ origin: config.publicAppUrl }));
// Stall photo uploads are bigger than normal requests (a resized photo is up to about 1.5 MB as text)
const smallJson = express.json();
const photoJson = express.json({ limit: '3mb' });
app.use((req, res, next) => (/^\/api\/vendor\/stalls\/\d+\/photos$/.test(req.path) ? photoJson : smallJson)(req, res, next));

// GET /api/health: proves the server and database work (used by the frontend's setup page)
app.get('/api/health', (req, res) => {
  const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  const swiggy = getConnection();
  res.json({
    ok: true,
    counts: {
      users: count('users'), events: count('events'), societies: count('societies'),
      stalls: count('stalls'), menuItems: count('menu_items'), orders: count('orders'),
      registrations: count('event_registrations'),
    },
    swiggyConnected: Boolean(swiggy?.access_token) && !config.swiggy.forceFallback,
  });
});

// Route groups. Role checks happen inside each router (see auth.js).
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/vendor', vendorRoutes);
app.use('/api/organiser', organiserRoutes);
app.use('/api/stalls', stallRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/swiggy', swiggyRoutes);
app.use('/api/loyalty', loyaltyRoutes); // students: loyalty cards and rewards
app.use('/api/partner', partnerRoutes); // Swiggy team: stall food checks + payment split

// Unknown API route -> JSON 404 (instead of an HTML page)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Any uncaught error -> JSON 500 with a readable message
app.use((err, req, res, next) => {
  // Errors the app raised on purpose with a 4xx status (e.g. "That reward was just used") are shown as they are
  if (err.status >= 400 && err.status < 500 && err.expose !== false) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Hosted demo: serve the built website (npm run build) from the same address.
// Any non-API page (e.g. /e/utsav-2026) gets index.html and React shows the right screen.
if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
  app.use(express.static(config.clientDist, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(config.clientDist, 'index.html'));
  });
  console.log('Serving the website from client/dist');
}

app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
});
