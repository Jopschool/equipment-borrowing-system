'use strict';

const crypto = require('crypto');

const wantsJson = (req) => req.xhr || req.originalUrl.startsWith('/api/') || req.accepts(['html', 'json']) === 'json';

// Synchroniser-token CSRF protection tied to the session (no extra dependency).
// Every state-changing request must carry the token in a hidden `_csrf` field.
function csrf(req, res, next) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const sent = Buffer.from(String((req.body && req.body._csrf) || ''));
  const expected = Buffer.from(req.session.csrfToken);
  if (sent.length === expected.length && crypto.timingSafeEqual(sent, expected)) return next();

  if (wantsJson(req)) {
    return res.status(403).json({ error: 'Invalid CSRF token. Reload the page and try again.' });
  }
  return res.status(403).render('layout', {
    title: 'Access Denied',
    contentView: '403',
    message: 'Your security token (CSRF) is invalid or has expired. Please go back, reload the page, and try again.',
  });
}

module.exports = csrf;
