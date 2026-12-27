'use strict';

const express = require('express');
const path = require('path');
require('dotenv').config();

const session = require('express-session');
const SqliteStore = require('better-sqlite3-session-store')(session);
const {
  db,
  EQUIPMENT_STATUSES,
  findUserById,
  escapeLike,
  getCategories,
} = require('./config/database');
const { requireLogin, requireInventoryAccess } = require('./middleware/auth');
const csrf = require('./middleware/csrf');
const authRoutes = require('./routes/auth');
const inventoryRoutes = require('./routes/inventory');
const requestRoutes = require('./routes/requests');

const isProd = process.env.NODE_ENV === 'production';
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET must be set (32+ chars). See .env.example.');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
if (isProd) app.set('trust proxy', 1); // needed for secure cookies behind an HTTPS proxy

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.use(express.static(path.join(__dirname, 'public')));

// Basic hardening headers (no extra dependency).
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net",
  });
  next();
});

app.use(session({
  name: 'sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: new SqliteStore({ client: db, expired: { clear: true, intervalMs: 15 * 60 * 1000 } }),
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 8 * 60 * 60 * 1000,
  },
}));

// Expose logged-in user to templates (including 403/404 pages) without weakening requireLogin.
app.use((req, res, next) => {
  if (req.session && req.session.userId) {
    const currentUser = findUserById(req.session.userId);
    if (currentUser) res.locals.user = currentUser;
  }
  next();
});

app.use(csrf);

app.get('/', (req, res) => res.redirect(req.session.userId ? '/dashboard' : '/login'));

app.use(authRoutes);

app.get('/dashboard', requireLogin, (req, res) => {
  const search = String(req.query.q || '').trim().slice(0, 100);
  const statusFilter = EQUIPMENT_STATUSES.includes(req.query.status) ? req.query.status : '';
  const categories = getCategories();
  const categoryFilter = categories.includes(req.query.category) ? req.query.category : '';

  const where = [];
  const params = [req.user.id];

  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where.push("(e.name LIKE ? ESCAPE '\\' OR COALESCE(e.description, '') LIKE ? ESCAPE '\\' OR e.category LIKE ? ESCAPE '\\')");
    params.push(pattern, pattern, pattern);
  }
  if (statusFilter) {
    where.push('e.status = ?');
    params.push(statusFilter);
  }
  if (categoryFilter) {
    where.push('e.category = ?');
    params.push(categoryFilter);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`
    SELECT e.id, e.name, e.description, e.category, e.quantity, e.status,
           COALESCE((
             SELECT SUM(r.quantity) FROM requests r
             WHERE r.equipment_id = e.id AND r.status = 'approved'
           ), 0) AS borrowed_quantity,
           (
             SELECT r.status FROM requests r
             WHERE r.equipment_id = e.id AND r.user_id = ?
               AND r.status IN ('pending', 'approved')
             LIMIT 1
           ) AS active_request_status,
           EXISTS (
             SELECT 1 FROM requests r
             WHERE r.equipment_id = e.id AND r.status = 'approved'
               AND r.due_date < date('now')
           ) AS is_overdue
    FROM equipment e
    ${whereClause}
    ORDER BY e.name
  `).all(...params).map((item) => ({
    ...item,
    available_quantity: Math.max(0, item.quantity - item.borrowed_quantity),
    has_active_request: Boolean(item.active_request_status),
  }));

  const statsRow = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available,
      SUM(CASE WHEN status = 'borrowed' THEN 1 ELSE 0 END) AS borrowed,
      SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END) AS maintenance
    FROM equipment
  `).get();

  const stats = {
    total: statsRow.total || 0,
    available: statsRow.available || 0,
    borrowed: statsRow.borrowed || 0,
    maintenance: statsRow.maintenance || 0,
  };

  const overdueCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM requests r
    WHERE r.status = 'approved'
      AND r.due_date < date('now')
  `).get().count;

  const myRequests = req.user.role === 'borrower'
    ? db.prepare(`
        SELECT r.id, r.status, r.requested_at, r.due_date, r.returned_at,
               r.purpose, r.quantity, e.name AS equipment_name, e.category AS equipment_category
        FROM requests r
        JOIN equipment e ON e.id = r.equipment_id
        WHERE r.user_id = ?
        ORDER BY r.requested_at DESC, r.id DESC
      `).all(req.user.id)
    : [];

  res.render('layout', {
    title: 'Dashboard',
    contentView: 'dashboard',
    items,
    stats,
    overdueCount,
    myRequests,
    categories,
    statuses: EQUIPMENT_STATUSES,
    filters: { q: search, status: statusFilter, category: categoryFilter },
    error: req.query.error || null,
    success: req.query.success || null,
    today: db.prepare("SELECT date('now') AS today").get().today,
  });
});

app.use(requestRoutes);
app.use('/inventory', requireInventoryAccess, inventoryRoutes);

app.use((req, res) => {
  const wantsJson = req.xhr || req.originalUrl.startsWith('/api/') || req.accepts(['html', 'json']) === 'json';
  if (wantsJson) return res.status(404).json({ error: 'Not Found' });
  return res.status(404).render('layout', {
    title: 'Page Not Found',
    contentView: '404',
    message: 'The page you are looking for does not exist or may have been moved.',
  });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  const wantsJson = req.xhr || req.originalUrl.startsWith('/api/') || req.accepts(['html', 'json']) === 'json';
  if (wantsJson) return res.status(500).json({ error: 'Internal Server Error' });
  return res.status(500).send('Something went wrong.');
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
