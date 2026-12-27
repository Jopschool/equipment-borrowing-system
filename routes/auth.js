'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  ROLES,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  createUser,
  verifyCredentials,
  findUserByEmail,
  findUserByUsername,
} = require('../config/database');
const { loginUser, logoutUser } = require('../middleware/auth');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9._@ -]{3,50}$/;

// Slow down password guessing: 10 attempts / 15 min per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).render('login', {
      error: 'Too many attempts. Try again in 15 minutes.',
      success: null,
    }),
});

// Slow down automated account creation: 15 attempts / 15 min per IP.
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).render('register', {
      error: 'Too many registration attempts. Please try again in 15 minutes.',
      form: {
        username: String(req.body.username || '').trim(),
        email: String(req.body.email || '').trim(),
      },
    }),
});

router.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('login', {
    error: req.query.error || null,
    success: req.query.success || null,
  });
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const user = await verifyCredentials(req.body.username, req.body.password);
    if (!user) {
      // One generic message for unknown user and wrong password alike.
      return res.status(401).render('login', {
        error: 'Invalid username or password.',
        success: null,
      });
    }
    await loginUser(req, user);
    res.redirect('/dashboard');
  } catch (err) {
    next(err);
  }
});

router.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('register', {
    error: null,
    form: { username: '', email: '' },
  });
});

router.post('/register', registerLimiter, async (req, res, next) => {
  const rawEmail = String(req.body.email || '').trim().toLowerCase();
  const hasExplicitUsername = req.body.username !== undefined;
  const rawUsername = hasExplicitUsername ? String(req.body.username || '').trim() : rawEmail;
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const confirmPassword = req.body.confirm_password;

  const form = {
    username: hasExplicitUsername ? rawUsername : '',
    email: rawEmail,
  };

  const renderError = (status, message) =>
    res.status(status).render('register', { error: message, form });

  if (!rawEmail || rawEmail.length > 120 || !EMAIL_RE.test(rawEmail)) {
    return renderError(400, 'Please enter a valid email address.');
  }

  if (!rawUsername) {
    return renderError(400, 'Username is required.');
  }
  if (!USERNAME_RE.test(rawUsername)) {
    return renderError(400, 'Username must be 3–50 characters and contain only letters, numbers, spaces, or . _ - @.');
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return renderError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_LENGTH) {
    return renderError(400, `Password must be ${MAX_PASSWORD_LENGTH} bytes or fewer.`);
  }
  if (confirmPassword !== undefined && confirmPassword !== password) {
    return renderError(400, 'Passwords do not match.');
  }

  try {
    if (findUserByEmail(rawEmail)) {
      return renderError(409, 'An account with that email address already exists.');
    }
    if (findUserByUsername(rawUsername)) {
      return renderError(409, 'That username is already taken. Please choose another.');
    }

    // Hardcode role to borrower server-side so users cannot escalate privileges.
    const user = await createUser(rawUsername, password, ROLES.BORROWER, rawEmail);
    await loginUser(req, user);
    return res.redirect('/dashboard?success=' + encodeURIComponent('Welcome! Your borrower account has been created.'));
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      const isEmailConflict = /email/i.test(err.message);
      return renderError(
        409,
        isEmailConflict
          ? 'An account with that email address already exists.'
          : 'That username is already taken. Please choose another.',
      );
    }
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    await logoutUser(req, res);
    res.redirect('/login');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
