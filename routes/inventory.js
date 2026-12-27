'use strict';

const express = require('express');
const {
  db,
  ROLES,
  EQUIPMENT_STATUSES,
  EQUIPMENT_CATEGORIES,
  escapeLike,
  getCategories,
} = require('../config/database');
const { requireRole } = require('../middleware/auth');

// Mounted behind requireInventoryAccess (admin + custodian) in app.js.
const router = express.Router();

const q = {
  byId: db.prepare('SELECT id, name, description, category, quantity, status FROM equipment WHERE id = ?'),
  borrowedQty: db.prepare("SELECT COALESCE(SUM(quantity), 0) AS total FROM requests WHERE equipment_id = ? AND status = 'approved'"),
  anyRequest: db.prepare('SELECT 1 FROM requests WHERE equipment_id = ?'),
  totalCount: db.prepare('SELECT COUNT(*) AS count FROM equipment'),
  insert: db.prepare('INSERT INTO equipment (name, description, category, quantity, status) VALUES (?, ?, ?, ?, ?)'),
  update: db.prepare('UPDATE equipment SET name = ?, description = ?, category = ?, quantity = ?, status = ? WHERE id = ?'),
  remove: db.prepare('DELETE FROM equipment WHERE id = ?'),
};

const toId = (v) => (/^\d+$/.test(v) && Number(v) > 0 ? Number(v) : null);

function parseQuantity(raw) {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num >= 1 && num <= 10000 ? num : null;
}

function cleanEquipmentInput(body, defaults = {}) {
  const name = String(body.name || '').trim().slice(0, 100);
  const description = String(body.description || '').trim().slice(0, 500);
  const rawCategory = String(body.category ?? defaults.category ?? 'General').trim().slice(0, 50);
  const category = rawCategory || 'General';
  const quantity = body.quantity !== undefined ? parseQuantity(body.quantity) : (defaults.quantity ?? 1);
  const status = String(body.status || defaults.status || 'available');
  return { name, description, category, quantity, status };
}

function isValidCategory(category) {
  return EQUIPMENT_CATEGORIES.includes(category) || (category.length >= 2 && category.length <= 50);
}

router.get('/', (req, res) => {
  const search = String(req.query.q || '').trim().slice(0, 100);
  const statusFilter = EQUIPMENT_STATUSES.includes(req.query.status) ? req.query.status : '';
  const categories = getCategories();
  const categoryFilter = categories.includes(req.query.category) ? req.query.category : '';

  const where = [];
  const params = [];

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
           ), 0) AS borrowed_quantity
    FROM equipment e
    ${whereClause}
    ORDER BY e.name
  `).all(...params).map((item) => ({
    ...item,
    available_quantity: Math.max(0, item.quantity - item.borrowed_quantity),
  }));

  res.render('layout', {
    title: 'Inventory',
    contentView: 'inventory',
    items,
    totalCount: q.totalCount.get().count,
    statuses: EQUIPMENT_STATUSES.filter((status) => status !== 'borrowed'),
    allStatuses: EQUIPMENT_STATUSES,
    categories,
    filters: { q: search, status: statusFilter, category: categoryFilter },
    canDelete: req.user.role === ROLES.ADMIN,
    error: req.query.error || null,
    success: req.query.success || null,
  });
});

router.post('/', (req, res) => {
  const e = cleanEquipmentInput(req.body);
  if (!e.name) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Equipment name is required.'));
  }
  if (!isValidCategory(e.category)) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Please select a valid category.'));
  }
  if (e.quantity === null) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Quantity must be a whole number of at least 1.'));
  }
  if (!EQUIPMENT_STATUSES.includes(e.status) || e.status === 'borrowed') {
    return res.redirect('/inventory?error=' + encodeURIComponent('Please choose a valid initial status.'));
  }

  q.insert.run(e.name, e.description, e.category, e.quantity, e.status);
  res.redirect('/inventory?success=' + encodeURIComponent(`Added "${e.name}" (qty ${e.quantity}) to inventory.`));
});

const updateEquipmentTransaction = db.transaction((id, body) => {
  const item = q.byId.get(id);
  if (!item) return { code: 'not-found' };

  const e = cleanEquipmentInput(body, item);
  if (!e.name) return { code: 'invalid', message: 'Equipment name is required.' };
  if (!isValidCategory(e.category)) return { code: 'invalid', message: 'Please select a valid category.' };
  if (e.quantity === null) return { code: 'invalid', message: 'Quantity must be a whole number of at least 1.' };
  if (!EQUIPMENT_STATUSES.includes(e.status)) return { code: 'invalid', message: 'Please select a valid status.' };

  const borrowedQty = q.borrowedQty.get(id).total;

  if (e.quantity < borrowedQty) {
    return {
      code: 'conflict',
      message: `Cannot set quantity to ${e.quantity} while ${borrowedQty} unit(s) are currently borrowed.`,
    };
  }

  let finalStatus = e.status;
  if (borrowedQty > 0) {
    if (e.status === 'maintenance' || e.status === 'retired') {
      return {
        code: 'conflict',
        message: 'Cannot change status to maintenance or retired while active loans exist.',
      };
    }
    finalStatus = (e.quantity - borrowedQty) <= 0 ? 'borrowed' : 'available';
  } else if (e.status === 'borrowed') {
    return {
      code: 'conflict',
      message: 'Status "borrowed" is managed automatically by the borrowing workflow.',
    };
  }

  q.update.run(e.name, e.description, e.category, e.quantity, finalStatus, id);
  return { code: 'updated', name: e.name };
});

router.post('/:id/update', (req, res, next) => {
  const id = toId(req.params.id);
  if (id === null) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Invalid equipment ID.'));
  }

  try {
    const result = updateEquipmentTransaction(id, req.body);
    if (result.code === 'not-found') {
      return res.status(404).render('layout', {
        title: 'Page Not Found',
        contentView: '404',
        message: 'The requested equipment item could not be found.',
      });
    }
    if (result.code === 'invalid' || result.code === 'conflict') {
      return res.redirect('/inventory?error=' + encodeURIComponent(result.message));
    }
    return res.redirect('/inventory?success=' + encodeURIComponent(`Updated "${result.name}".`));
  } catch (err) {
    return next(err);
  }
});

// Deleting is destructive, so it is admin-only (custodians can still retire items via status).
router.post('/:id/delete', requireRole(ROLES.ADMIN), (req, res) => {
  const id = toId(req.params.id);
  if (id === null) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Invalid equipment ID.'));
  }
  const item = q.byId.get(id);
  if (!item) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Equipment item not found.'));
  }
  if (q.anyRequest.get(id)) {
    return res.redirect('/inventory?error=' + encodeURIComponent('Equipment with borrowing history cannot be deleted. Set its status to retired instead.'));
  }
  q.remove.run(id);
  res.redirect('/inventory?success=' + encodeURIComponent(`Deleted "${item.name}".`));
});

module.exports = router;
