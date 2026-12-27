'use strict';

const express = require('express');
const {
  db,
  ROLES,
  escapeLike,
  getCategories,
} = require('../config/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const requireBorrower = requireRole(ROLES.BORROWER);
const requireCustodian = requireRole(ROLES.ADMIN, ROLES.CUSTODIAN);

const HISTORY_STATUSES = Object.freeze(['returned', 'rejected']);

const toId = (value) => (/^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null);

function getTodayDate() {
  return db.prepare("SELECT date('now') AS today").get().today;
}

function validateDueDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return { ok: false, error: 'Please select a valid due date (YYYY-MM-DD).' };
  }
  const trimmed = value.trim();
  const date = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== trimmed) {
    return { ok: false, error: 'Please select a valid calendar due date.' };
  }
  if (trimmed < getTodayDate()) {
    return { ok: false, error: 'Due date cannot be in the past. Please choose today or a future date.' };
  }
  return { ok: true, value: trimmed };
}

function validatePurpose(raw) {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { ok: false, error: 'Purpose of borrowing is required.' };
  }
  if (cleaned.length > 300) {
    return { ok: false, error: 'Purpose of borrowing must be 300 characters or fewer.' };
  }
  const letters = cleaned.match(/\p{L}/gu) || [];
  if (cleaned.length < 5 || letters.length < 5) {
    return {
      ok: false,
      error: 'Purpose of borrowing must include at least 5 meaningful letters (not just numbers or symbols).',
    };
  }
  const uniqueLetters = new Set(letters.map((ch) => ch.toLowerCase()));
  if (uniqueLetters.size < 3 || /(.)\1{4,}/i.test(cleaned)) {
    return {
      ok: false,
      error: 'Please enter a clear, meaningful purpose of borrowing (avoid repeated characters or gibberish).',
    };
  }
  return { ok: true, value: cleaned };
}

function validateRequestQuantity(raw) {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) {
    return { ok: false, error: 'Requested quantity must be a whole number greater than 0.' };
  }
  const qty = Number(str);
  if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 10000) {
    return { ok: false, error: 'Requested quantity must be at least 1.' };
  }
  return { ok: true, value: qty };
}

const requestQueries = {
  pending: db.prepare(`
    SELECT r.id, r.requested_at, r.due_date, r.purpose, r.quantity,
           u.username, e.name AS equipment_name, e.category AS equipment_category,
           e.quantity AS equipment_total_quantity,
           MAX(0, e.quantity - COALESCE((
             SELECT SUM(r2.quantity) FROM requests r2
             WHERE r2.equipment_id = e.id AND r2.status = 'approved'
           ), 0)) AS equipment_available_quantity
    FROM requests r
    JOIN users u ON u.id = r.user_id
    JOIN equipment e ON e.id = r.equipment_id
    WHERE r.status = 'pending'
    ORDER BY r.requested_at, r.id
  `),
  approved: db.prepare(`
    SELECT r.id, r.requested_at, r.due_date, r.purpose, r.quantity,
           u.username, e.name AS equipment_name, e.category AS equipment_category,
           (r.due_date < date('now')) AS is_overdue
    FROM requests r
    JOIN users u ON u.id = r.user_id
    JOIN equipment e ON e.id = r.equipment_id
    WHERE r.status = 'approved'
    ORDER BY r.due_date, r.id
  `),
  totalHistoryCount: db.prepare("SELECT COUNT(*) AS count FROM requests WHERE status IN ('returned', 'rejected')"),
};

router.post('/request-borrow/:equipmentId', requireBorrower, (req, res, next) => {
  const equipmentId = toId(req.params.equipmentId);
  if (equipmentId === null) {
    return res.redirect('/dashboard?error=' + encodeURIComponent('Invalid equipment selected.'));
  }

  const dueDateCheck = validateDueDate(req.body.due_date);
  if (!dueDateCheck.ok) {
    return res.redirect('/dashboard?error=' + encodeURIComponent(dueDateCheck.error));
  }

  const purposeCheck = validatePurpose(req.body.purpose);
  if (!purposeCheck.ok) {
    return res.redirect('/dashboard?error=' + encodeURIComponent(purposeCheck.error));
  }

  const qtyCheck = validateRequestQuantity(req.body.quantity);
  if (!qtyCheck.ok) {
    return res.redirect('/dashboard?error=' + encodeURIComponent(qtyCheck.error));
  }

  try {
    const createRequest = db.transaction(() => {
      const equipment = db.prepare('SELECT id, name, status, quantity FROM equipment WHERE id = ?').get(equipmentId);
      if (!equipment) return { code: 'not-found' };
      if (equipment.status !== 'available') return { code: 'unavailable' };

      const activeRequest = db.prepare(`
        SELECT 1 FROM requests
        WHERE user_id = ? AND equipment_id = ? AND status IN ('pending', 'approved')
      `).get(req.user.id, equipmentId);
      if (activeRequest) return { code: 'duplicate' };

      const borrowedQty = db.prepare(`
        SELECT COALESCE(SUM(quantity), 0) AS total
        FROM requests
        WHERE equipment_id = ? AND status = 'approved'
      `).get(equipmentId).total;
      const availableQty = Math.max(0, equipment.quantity - borrowedQty);

      if (availableQty <= 0) return { code: 'unavailable' };
      if (qtyCheck.value > availableQty) {
        return { code: 'insufficient-stock', availableQty, name: equipment.name };
      }

      db.prepare(`
        INSERT INTO requests (user_id, equipment_id, due_date, purpose, quantity)
        VALUES (?, ?, ?, ?, ?)
      `).run(req.user.id, equipmentId, dueDateCheck.value, purposeCheck.value, qtyCheck.value);
      return { code: 'created', name: equipment.name, quantity: qtyCheck.value };
    });

    const result = createRequest();
    if (result.code === 'not-found') {
      return res.redirect('/dashboard?error=' + encodeURIComponent('That equipment item could not be found.'));
    }
    if (result.code === 'unavailable') {
      return res.redirect('/dashboard?error=' + encodeURIComponent('That equipment is no longer available.'));
    }
    if (result.code === 'duplicate') {
      return res.redirect('/dashboard?error=' + encodeURIComponent('You already have an active request or loan for that equipment.'));
    }
    if (result.code === 'insufficient-stock') {
      const unitWord = result.availableQty === 1 ? 'unit is' : 'units are';
      return res.redirect('/dashboard?error=' + encodeURIComponent(
        `Requested quantity exceeds available stock. Only ${result.availableQty} ${unitWord} available for "${result.name}".`,
      ));
    }
    return res.redirect('/dashboard?success=' + encodeURIComponent(
      `Borrowing request for ${result.quantity}x "${result.name}" submitted for approval.`,
    ));
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.redirect('/dashboard?error=' + encodeURIComponent('You already have an active request for that equipment.'));
    }
    return next(err);
  }
});

router.get('/admin/requests', requireCustodian, (req, res) => {
  res.render('layout', {
    title: 'Borrowing requests',
    contentView: 'requests',
    pendingRequests: requestQueries.pending.all(),
    approvedRequests: requestQueries.approved.all(),
    error: req.query.error || null,
    success: req.query.success || null,
  });
});

function getFilteredHistory(query) {
  const search = String(query.q || '').trim().slice(0, 100);
  const statusFilter = HISTORY_STATUSES.includes(query.status) ? query.status : '';
  const categories = getCategories();
  const categoryFilter = categories.includes(query.category) ? query.category : '';

  const where = ["r.status IN ('returned', 'rejected')"];
  const params = [];

  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where.push(`(
      u.username LIKE ? ESCAPE '\\'
      OR COALESCE(u.email, '') LIKE ? ESCAPE '\\'
      OR e.name LIKE ? ESCAPE '\\'
      OR e.category LIKE ? ESCAPE '\\'
      OR COALESCE(r.purpose, '') LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (statusFilter) {
    where.push('r.status = ?');
    params.push(statusFilter);
  }
  if (categoryFilter) {
    where.push('e.category = ?');
    params.push(categoryFilter);
  }

  const rows = db.prepare(`
    SELECT r.id, r.requested_at, r.due_date, r.returned_at, r.status,
           r.purpose, r.quantity, u.username, u.email,
           e.name AS equipment_name, e.category AS equipment_category
    FROM requests r
    JOIN users u ON u.id = r.user_id
    JOIN equipment e ON e.id = r.equipment_id
    WHERE ${where.join(' AND ')}
    ORDER BY COALESCE(r.returned_at, r.requested_at) DESC, r.id DESC
  `).all(...params);

  return {
    rows,
    categories,
    filters: { q: search, status: statusFilter, category: categoryFilter },
  };
}

// Sanitize a single CSV field: neutralize spreadsheet formula prefixes and quote safely.
function toCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\r\n|\r|\n/g, ' ');
  if (/^[\t ]*[=+\-@]/.test(str) || str.startsWith('\t')) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

router.get('/history', requireCustodian, (req, res) => {
  const { rows: history, categories, filters } = getFilteredHistory(req.query);
  const exportParams = new URLSearchParams();
  if (filters.q) exportParams.set('q', filters.q);
  if (filters.category) exportParams.set('category', filters.category);
  if (filters.status) exportParams.set('status', filters.status);
  const exportQuery = exportParams.toString();

  res.render('layout', {
    title: 'Borrowing history',
    contentView: 'history',
    history,
    totalCount: requestQueries.totalHistoryCount.get().count,
    categories,
    statuses: HISTORY_STATUSES,
    filters,
    exportUrl: exportQuery ? `/history/export?${exportQuery}` : '/history/export',
  });
});

router.get('/history/export', requireCustodian, (req, res) => {
  const { rows } = getFilteredHistory(req.query);
  const headers = [
    'Request ID',
    'Borrower',
    'Email',
    'Equipment',
    'Category',
    'Quantity',
    'Purpose',
    'Requested At',
    'Due Date',
    'Returned At',
    'Final Status',
  ];

  const lines = [headers.map(toCsvCell).join(',')];
  for (const row of rows) {
    lines.push([
      row.id,
      row.username,
      row.email || '',
      row.equipment_name,
      row.equipment_category,
      row.quantity,
      row.purpose || '',
      row.requested_at,
      row.due_date,
      row.returned_at || '',
      row.status,
    ].map(toCsvCell).join(','));
  }

  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="equipment-borrowing-history.csv"',
  });
  return res.send(lines.join('\r\n') + '\r\n');
});

const approvalTransaction = db.transaction((requestId) => {
  const request = db.prepare(`
    SELECT id, equipment_id, quantity FROM requests WHERE id = ? AND status = 'pending'
  `).get(requestId);
  if (!request) return { code: 'not-pending' };

  const equipment = db.prepare(`
    SELECT id, name, status, quantity FROM equipment WHERE id = ?
  `).get(request.equipment_id);
  if (!equipment || equipment.status !== 'available') return { code: 'unavailable' };

  const borrowedQty = db.prepare(`
    SELECT COALESCE(SUM(quantity), 0) AS total
    FROM requests
    WHERE equipment_id = ? AND status = 'approved'
  `).get(request.equipment_id).total;
  const availableQty = Math.max(0, equipment.quantity - borrowedQty);

  if (request.quantity > availableQty) {
    return { code: 'insufficient-stock', availableQty, requestedQty: request.quantity, name: equipment.name };
  }

  const requestUpdate = db.prepare(`
    UPDATE requests SET status = 'approved'
    WHERE id = ? AND status = 'pending'
  `).run(requestId);
  if (requestUpdate.changes !== 1) throw new Error('Request state changed during approval.');

  const remainingQty = availableQty - request.quantity;
  if (remainingQty <= 0) {
    db.prepare("UPDATE equipment SET status = 'borrowed' WHERE id = ?").run(request.equipment_id);
  }

  return { code: 'approved', remainingQty, name: equipment.name, quantity: request.quantity };
});

router.post('/requests/:id/approve', requireCustodian, (req, res, next) => {
  const requestId = toId(req.params.id);
  if (requestId === null) {
    return res.redirect('/admin/requests?error=' + encodeURIComponent('Invalid request.'));
  }

  try {
    const result = approvalTransaction(requestId);
    if (result.code === 'not-pending') {
      return res.redirect('/admin/requests?error=' + encodeURIComponent('That request is no longer pending.'));
    }
    if (result.code === 'unavailable') {
      return res.redirect('/admin/requests?error=' + encodeURIComponent('That equipment is no longer available; the request was not approved.'));
    }
    if (result.code === 'insufficient-stock') {
      return res.redirect('/admin/requests?error=' + encodeURIComponent(
        `Cannot approve request for ${result.requestedQty}x "${result.name}": only ${result.availableQty} unit(s) currently available.`,
      ));
    }
    return res.redirect('/admin/requests?success=' + encodeURIComponent(
      `Approved ${result.quantity}x "${result.name}" (${result.remainingQty} remaining in stock).`,
    ));
  } catch (err) {
    return next(err);
  }
});

router.post('/requests/:id/reject', requireCustodian, (req, res, next) => {
  const requestId = toId(req.params.id);
  if (requestId === null) {
    return res.redirect('/admin/requests?error=' + encodeURIComponent('Invalid request.'));
  }

  try {
    const result = db.prepare(`
      UPDATE requests SET status = 'rejected'
      WHERE id = ? AND status = 'pending'
    `).run(requestId);
    const target = result.changes
      ? '/admin/requests?success=' + encodeURIComponent('Request rejected.')
      : '/admin/requests?error=' + encodeURIComponent('That request is no longer pending.');
    return res.redirect(target);
  } catch (err) {
    return next(err);
  }
});

const returnTransaction = db.transaction((requestId) => {
  const request = db.prepare(`
    SELECT id, equipment_id, quantity FROM requests WHERE id = ? AND status = 'approved'
  `).get(requestId);
  if (!request) return { code: 'not-approved' };

  const equipment = db.prepare(`
    SELECT id, name, status, quantity FROM equipment WHERE id = ?
  `).get(request.equipment_id);
  if (!equipment) return { code: 'equipment-missing' };

  const requestUpdate = db.prepare(`
    UPDATE requests SET status = 'returned', returned_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'approved'
  `).run(requestId);
  if (requestUpdate.changes !== 1) throw new Error('Request state changed during return.');

  const remainingBorrowed = db.prepare(`
    SELECT COALESCE(SUM(quantity), 0) AS total
    FROM requests
    WHERE equipment_id = ? AND status = 'approved'
  `).get(request.equipment_id).total;
  const newAvailable = Math.max(0, equipment.quantity - remainingBorrowed);

  if (equipment.status === 'borrowed' && newAvailable > 0) {
    db.prepare("UPDATE equipment SET status = 'available' WHERE id = ?").run(request.equipment_id);
  }

  return { code: 'returned', name: equipment.name, quantity: request.quantity, availableQty: newAvailable };
});

router.post('/requests/:id/return', requireCustodian, (req, res, next) => {
  const requestId = toId(req.params.id);
  if (requestId === null) {
    return res.redirect('/admin/requests?error=' + encodeURIComponent('Invalid request.'));
  }

  try {
    const result = returnTransaction(requestId);
    if (result.code !== 'returned') {
      const message = result.code === 'equipment-missing'
        ? 'The associated equipment could not be found.'
        : 'That request is no longer an active loan.';
      return res.redirect('/admin/requests?error=' + encodeURIComponent(message));
    }
    return res.redirect('/admin/requests?success=' + encodeURIComponent(
      `Marked ${result.quantity}x "${result.name}" as returned (${result.availableQty} available in stock).`,
    ));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
