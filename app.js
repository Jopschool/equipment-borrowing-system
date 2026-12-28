'use strict';

const express = require('express');
const path = require('path');
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

const session = require('express-session');
const SqliteSessionStore = require('./lib/sqliteSessionStore');
const {
  db,
  findUserById,
} = require('./config/database');
const { buildDashboardData } = require('./lib/dashboardData');
const { requireLogin, requireInventoryAccess } = require('./middleware/auth');
const csrf = require('./middleware/csrf');
const authRoutes = require('./routes/auth');
const inventoryRoutes = require('./routes/inventory');
const requestRoutes = require('./routes/requests');

const isTest = process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET must be set (32+ chars). See .env.example.');
  process.exit(1);
}

const app = express();

app.disable('x-powered-by');
if (isProd) app.set('trust proxy', 1); // needed for secure cookies behind an HTTPS proxy

app.get('/health', (req, res) => res.json({ status: 'ok' }));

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
  store: isTest ? undefined : new SqliteSessionStore(db),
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
  res.render('layout', buildDashboardData(req.user, req.query));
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

module.exports = app;
