'use strict';

const session = require('express-session');

const DEFAULT_TTL_MS = 8 * 60 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Minimal express-session Store backed by an existing better-sqlite3 Database instance.
 *
 * Uses `sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expired INTEGER NOT NULL)`
 * on new databases (Unix epoch milliseconds). If an existing database already has a
 * legacy `expire TEXT` column from `better-sqlite3-session-store`, it detects that
 * column automatically so existing local databases keep working without dropping rows.
 */
class SqliteSessionStore extends session.Store {
  constructor(db, options = {}) {
    super();
    if (!db || typeof db.prepare !== 'function') {
      throw new Error('SqliteSessionStore requires a better-sqlite3 database instance.');
    }

    this.db = db;
    this.tableName = options.tableName || 'sessions';
    this.ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0
      ? options.ttlMs
      : DEFAULT_TTL_MS;
    this.cleanupIntervalMs = Number.isFinite(options.cleanupIntervalMs) && options.cleanupIntervalMs > 0
      ? options.cleanupIntervalMs
      : DEFAULT_CLEANUP_INTERVAL_MS;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ${this.tableName} (
        sid     TEXT    PRIMARY KEY,
        sess    TEXT    NOT NULL,
        expired INTEGER NOT NULL
      );
    `);

    const cols = this.db.prepare(`PRAGMA table_info(${this.tableName})`).all().map((c) => c.name);
    this.useLegacyIsoColumn = !cols.includes('expired') && cols.includes('expire');
    this.expiryColumn = this.useLegacyIsoColumn ? 'expire' : 'expired';

    if (!this.useLegacyIsoColumn) {
      this.db.exec(`CREATE INDEX IF NOT EXISTS idx_${this.tableName}_expired ON ${this.tableName} (expired)`);
    }

    this.stmts = {
      get: this.useLegacyIsoColumn
        ? this.db.prepare(`SELECT sess FROM ${this.tableName} WHERE sid = ? AND datetime(expire) > datetime('now')`)
        : this.db.prepare(`SELECT sess FROM ${this.tableName} WHERE sid = ? AND expired > ?`),
      set: this.db.prepare(`
        INSERT INTO ${this.tableName} (sid, sess, ${this.expiryColumn})
        VALUES (?, ?, ?)
        ON CONFLICT(sid) DO UPDATE SET
          sess = excluded.sess,
          ${this.expiryColumn} = excluded.${this.expiryColumn}
      `),
      destroy: this.db.prepare(`DELETE FROM ${this.tableName} WHERE sid = ?`),
      touch: this.useLegacyIsoColumn
        ? this.db.prepare(`UPDATE ${this.tableName} SET expire = ? WHERE sid = ? AND datetime(expire) > datetime('now')`)
        : this.db.prepare(`UPDATE ${this.tableName} SET expired = ? WHERE sid = ? AND expired > ?`),
      clearExpired: this.useLegacyIsoColumn
        ? this.db.prepare(`DELETE FROM ${this.tableName} WHERE datetime(expire) <= datetime('now')`)
        : this.db.prepare(`DELETE FROM ${this.tableName} WHERE expired <= ?`),
      length: this.db.prepare(`SELECT COUNT(*) AS count FROM ${this.tableName}`),
      clear: this.db.prepare(`DELETE FROM ${this.tableName}`),
    };

    this.clearExpired();
    if (options.disableCleanupTimer !== true) {
      this._timer = setInterval(() => this.clearExpired(), this.cleanupIntervalMs);
      if (typeof this._timer.unref === 'function') this._timer.unref();
    }
  }

  _computeExpiry(sess) {
    const now = Date.now();
    let expiresAtMs;
    if (sess && sess.cookie && sess.cookie.expires) {
      const parsed = new Date(sess.cookie.expires).getTime();
      expiresAtMs = Number.isFinite(parsed) ? parsed : now + this.ttlMs;
    } else if (sess && sess.cookie && Number.isFinite(sess.cookie.maxAge)) {
      expiresAtMs = now + sess.cookie.maxAge;
    } else {
      expiresAtMs = now + this.ttlMs;
    }
    return this.useLegacyIsoColumn ? new Date(expiresAtMs).toISOString() : expiresAtMs;
  }

  get(sid, callback = () => {}) {
    try {
      const row = this.useLegacyIsoColumn
        ? this.stmts.get.get(sid)
        : this.stmts.get.get(sid, Date.now());
      if (!row || !row.sess) return callback(null, null);
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      const expiry = this._computeExpiry(sess);
      this.stmts.set.run(sid, JSON.stringify(sess), expiry);
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.stmts.destroy.run(sid);
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      const expiry = this._computeExpiry(sess);
      if (this.useLegacyIsoColumn) {
        this.stmts.touch.run(expiry, sid);
      } else {
        this.stmts.touch.run(expiry, sid, Date.now());
      }
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  length(callback = () => {}) {
    try {
      const row = this.stmts.length.get();
      return callback(null, row ? row.count : 0);
    } catch (err) {
      return callback(err);
    }
  }

  clear(callback = () => {}) {
    try {
      this.stmts.clear.run();
      return callback(null);
    } catch (err) {
      return callback(err);
    }
  }

  clearExpired() {
    try {
      if (this.useLegacyIsoColumn) {
        this.stmts.clearExpired.run();
      } else {
        this.stmts.clearExpired.run(Date.now());
      }
    } catch (err) {
      console.error('[SqliteSessionStore] Failed to clear expired sessions:', err);
    }
  }

  close() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}

module.exports = SqliteSessionStore;
