'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcrypt');

// Roles, statuses, and categories are defined once and enforced in both DB and routes.
const ROLES = Object.freeze({
  ADMIN: 'admin',
  CUSTODIAN: 'custodian',
  BORROWER: 'borrower',
});
const EQUIPMENT_STATUSES = Object.freeze(['available', 'borrowed', 'maintenance', 'retired']);
const EQUIPMENT_CATEGORIES = Object.freeze([
  'General',
  'Laptops',
  'Projectors',
  'Audio/Visual',
  'Electronics',
  'Accessories',
  'Other',
]);

// bcrypt work factor. 12 is a sane 2020s default; raise it as hardware gets faster.
const BCRYPT_ROUNDS = 12;
// bcrypt silently ignores bytes past 72, so cap input to avoid a false sense of security
// (and to stop multi-megabyte passwords being used as a CPU-DoS vector).
const MAX_PASSWORD_LENGTH = 72;
const MIN_PASSWORD_LENGTH = 8;

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'equipment.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');   // better concurrency + crash safety
db.pragma('foreign_keys = ON');    // SQLite has FK enforcement OFF by default

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    email         TEXT,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT '${ROLES.BORROWER}'
                  CHECK (role IN ('${Object.values(ROLES).join("','")}'))
  );

  CREATE TABLE IF NOT EXISTS equipment (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT,
    category    TEXT NOT NULL DEFAULT 'General',
    quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
    status      TEXT NOT NULL DEFAULT 'available'
                CHECK (status IN ('${EQUIPMENT_STATUSES.join("','")}'))
  );

  CREATE INDEX IF NOT EXISTS idx_equipment_status ON equipment (status);

  CREATE TABLE IF NOT EXISTS requests (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE RESTRICT,
    status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'approved', 'rejected', 'returned')),
    requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_date     TEXT NOT NULL,
    returned_at  TEXT,
    purpose      TEXT,
    quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1)
  );

  CREATE INDEX IF NOT EXISTS idx_requests_status_requested_at
    ON requests (status, requested_at);
  CREATE INDEX IF NOT EXISTS idx_requests_user_requested_at
    ON requests (user_id, requested_at);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_active_user_equipment
    ON requests (user_id, equipment_id)
    WHERE status IN ('pending', 'approved');
`);

// --- Idempotent startup auto-migrations for existing databases ---
function hasColumn(tableName, columnName) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return columns.some((col) => col.name === columnName);
}

function runMigrations() {
  if (!hasColumn('users', 'email')) {
    db.exec('ALTER TABLE users ADD COLUMN email TEXT');
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
      ON users (email COLLATE NOCASE)
      WHERE email IS NOT NULL
  `);

  if (!hasColumn('equipment', 'category')) {
    db.exec("ALTER TABLE equipment ADD COLUMN category TEXT NOT NULL DEFAULT 'General'");
  }
  if (!hasColumn('equipment', 'quantity')) {
    db.exec('ALTER TABLE equipment ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1');
  }
  db.exec(`
    UPDATE equipment SET category = 'General' WHERE category IS NULL OR TRIM(category) = '';
    UPDATE equipment SET quantity = 1 WHERE quantity IS NULL OR quantity < 1;
    CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment (category);
  `);

  if (!hasColumn('requests', 'purpose')) {
    db.exec('ALTER TABLE requests ADD COLUMN purpose TEXT');
  }
  if (!hasColumn('requests', 'quantity')) {
    db.exec('ALTER TABLE requests ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1');
  }
  db.exec(`
    UPDATE requests SET quantity = 1 WHERE quantity IS NULL OR quantity < 1;
  `);
}

runMigrations();

// --- Prepared statements: always parameterised, never string-concatenated (SQL injection). ---
const stmts = {
  insertUser: db.prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'),
  userByNameOrEmail: db.prepare(`
    SELECT id, username, email, password_hash, role
    FROM users
    WHERE username = ? COLLATE NOCASE
       OR (email IS NOT NULL AND email = ? COLLATE NOCASE)
  `),
  userById: db.prepare('SELECT id, username, email, role FROM users WHERE id = ?'),
  userByUsername: db.prepare('SELECT id, username, email, role FROM users WHERE username = ? COLLATE NOCASE'),
  userByEmail: db.prepare('SELECT id, username, email, role FROM users WHERE email = ? COLLATE NOCASE'),
  distinctCategories: db.prepare("SELECT DISTINCT category FROM equipment WHERE category IS NOT NULL AND TRIM(category) != '' ORDER BY category"),
};

// A real hash of a random string, used so login takes the same time whether or not
// the username exists (prevents username enumeration via response timing).
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-real-password', BCRYPT_ROUNDS);

/**
 * Hash the password and store the user. The plaintext never touches the database.
 * Throws on invalid role/password or a duplicate username/email.
 */
async function createUser(username, plainPassword, role = ROLES.BORROWER, email = null) {
  if (typeof username !== 'string' || !username.trim()) throw new Error('Username is required');
  if (!Object.values(ROLES).includes(role)) throw new Error(`Invalid role: ${role}`);
  if (typeof plainPassword !== 'string' ||
      plainPassword.length < MIN_PASSWORD_LENGTH ||
      Buffer.byteLength(plainPassword) > MAX_PASSWORD_LENGTH) {
    throw new Error(`Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} bytes long`);
  }
  const cleanUsername = username.trim();
  const cleanEmail = email && typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
  const hash = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
  const info = stmts.insertUser.run(cleanUsername, cleanEmail, hash, role);
  return { id: Number(info.lastInsertRowid), username: cleanUsername, email: cleanEmail, role };
}

/**
 * Returns { id, username, email, role } on success, or null. Never reveals *why* it failed.
 * Supports logging in with either username or email.
 */
async function verifyCredentials(identifier, plainPassword) {
  const clean = typeof identifier === 'string' ? identifier.trim() : '';
  const row = clean ? stmts.userByNameOrEmail.get(clean, clean.toLowerCase()) : undefined;
  const ok = typeof plainPassword === 'string' &&
             Buffer.byteLength(plainPassword) <= MAX_PASSWORD_LENGTH &&
             await bcrypt.compare(plainPassword, row ? row.password_hash : DUMMY_HASH);
  return ok && row ? { id: row.id, username: row.username, email: row.email, role: row.role } : null;
}

const findUserById = (id) => stmts.userById.get(id) || null;
const findUserByUsername = (username) => (typeof username === 'string' && username.trim()
  ? stmts.userByUsername.get(username.trim()) || null
  : null);
const findUserByEmail = (email) => (typeof email === 'string' && email.trim()
  ? stmts.userByEmail.get(email.trim().toLowerCase()) || null
  : null);

function escapeLike(value) {
  return String(value || '').replace(/[\\%_]/g, '\\$&');
}

function getCategories() {
  const existing = stmts.distinctCategories.all().map((row) => row.category);
  const seen = new Set(EQUIPMENT_CATEGORIES);
  const merged = [...EQUIPMENT_CATEGORIES];
  for (const cat of existing) {
    if (!seen.has(cat)) {
      seen.add(cat);
      merged.push(cat);
    }
  }
  return merged;
}

module.exports = {
  db,
  ROLES,
  EQUIPMENT_STATUSES,
  EQUIPMENT_CATEGORIES,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  createUser,
  verifyCredentials,
  findUserById,
  findUserByUsername,
  findUserByEmail,
  escapeLike,
  getCategories,
};
