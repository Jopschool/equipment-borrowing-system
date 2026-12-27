'use strict';

const {
  db,
  EQUIPMENT_STATUSES,
  escapeLike,
  getCategories,
} = require('../config/database');

function buildDashboardData(user, query = {}) {
  const search = String(query.q || '').trim().slice(0, 100);
  const statusFilter = EQUIPMENT_STATUSES.includes(query.status) ? query.status : '';
  const categories = getCategories();
  const categoryFilter = categories.includes(query.category) ? query.category : '';

  const where = [];
  const params = [user.id];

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

  const myRequests = user.role === 'borrower'
    ? db.prepare(`
        SELECT r.id, r.status, r.requested_at, r.due_date, r.returned_at,
               r.purpose, r.quantity, e.name AS equipment_name, e.category AS equipment_category
        FROM requests r
        JOIN equipment e ON e.id = r.equipment_id
        WHERE r.user_id = ?
        ORDER BY r.requested_at DESC, r.id DESC
      `).all(user.id)
    : [];

  const today = db.prepare("SELECT date('now') AS today").get().today;

  return {
    title: 'Dashboard',
    contentView: 'dashboard',
    items,
    stats,
    overdueCount,
    myRequests,
    categories,
    statuses: EQUIPMENT_STATUSES,
    filters: { q: search, status: statusFilter, category: categoryFilter },
    error: query.error || null,
    success: query.success || null,
    borrowForm: null,
    today,
  };
}

module.exports = { buildDashboardData };
