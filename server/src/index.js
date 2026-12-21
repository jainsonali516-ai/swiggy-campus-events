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
import cors from 'cors';
import { config } from './config.js';
import { db } from './db.js';
import { getConnection } from './swiggy/oauth.js';

const app = express();
app.use(cors({ origin: config.publicAppUrl }));
app.use(express.json());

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

// Unknown API route -> JSON 404 (instead of an HTML page)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Any uncaught error -> JSON 500 with a readable message
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
});
