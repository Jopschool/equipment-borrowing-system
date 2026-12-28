# Database Schema — Equipment Borrowing System

Database engine: **SQLite 3** via `better-sqlite3` (`journal_mode = WAL`, `foreign_keys = ON`).  
Path configured via `DB_PATH` (default: `./data/equipment.db`). Schema tables and columns are created and migrated idempotently on server startup by `config/database.js` and `lib/sqliteSessionStore.js`.

---

## Schema Data Dictionary

| Table.column | Type | Purpose | Required | Retention |
| --- | --- | --- | --- | --- |
| `users.id` | `INTEGER` (PK, AUTOINCREMENT) | Unique numeric identifier for each user account | Yes | Account lifetime (referenced by `requests.user_id` with `ON DELETE RESTRICT`) |
| `users.username` | `TEXT` (UNIQUE, COLLATE NOCASE) | Case-insensitive login handle chosen during registration or seeding | Yes | Account lifetime |
| `users.email` | `TEXT` (partial UNIQUE index `idx_users_email` when NOT NULL, COLLATE NOCASE) | Contact email address; also accepted for sign-in | No (required for self-registration) | Account lifetime |
| `users.password_hash` | `TEXT` | Salted `bcrypt` hash (cost factor 12); plaintext passwords are never stored | Yes | Account lifetime (replaced on password reset) |
| `users.role` | `TEXT` (`CHECK IN ('admin','custodian','borrower')`, default `'borrower'`) | Authorization role re-read from DB on every protected request | Yes | Account lifetime |
| `equipment.id` | `INTEGER` (PK, AUTOINCREMENT) | Unique numeric identifier for each cataloged equipment entry | Yes | Record lifetime (deletion blocked if referenced by `requests`) |
| `equipment.name` | `TEXT` | Human-readable equipment name (trimmed, up to 100 chars) | Yes | Record lifetime |
| `equipment.description` | `TEXT` | Optional specs, accessories, or maintenance notes (up to 500 chars) | No | Record lifetime |
| `equipment.category` | `TEXT` (default `'General'`, indexed) | Equipment category (e.g., `Laptops`, `Projectors`, `Audio/Visual`, `Electronics`, `General`) | Yes | Record lifetime |
| `equipment.quantity` | `INTEGER` (`CHECK >= 1`, default `1`) | Total owned unit count across active loans and shelf stock | Yes | Record lifetime |
| `equipment.status` | `TEXT` (`CHECK IN ('available','borrowed','maintenance','retired')`, default `'available'`, indexed) | Current catalog status; automatically flips between `available` and `borrowed` when available units reach `0` or rise above `0` | Yes | Record lifetime (set to `retired` instead of deleting items with history) |
| `requests.id` | `INTEGER` (PK, AUTOINCREMENT) | Unique numeric identifier for each borrowing request | Yes | Permanent audit log (retained for history & CSV reporting) |
| `requests.user_id` | `INTEGER` (FK → `users.id`, `ON DELETE RESTRICT`) | Borrower account that submitted the request | Yes | Permanent audit log |
| `requests.equipment_id` | `INTEGER` (FK → `equipment.id`, `ON DELETE RESTRICT`) | Equipment item requested | Yes | Permanent audit log |
| `requests.status` | `TEXT` (`CHECK IN ('pending','approved','rejected','returned')`, default `'pending'`) | Workflow state of the borrowing request | Yes | Permanent audit log |
| `requests.requested_at` | `TEXT` (default `CURRENT_TIMESTAMP`) | UTC timestamp when the request was created | Yes | Permanent audit log |
| `requests.due_date` | `TEXT` (`YYYY-MM-DD`) | Expected return date; overdue when `status='approved'` and `due_date < date('now')` | Yes | Permanent audit log |
| `requests.returned_at` | `TEXT` | UTC timestamp recorded when a custodian marks an approved loan as returned | No (`NULL` until returned) | Permanent audit log |
| `requests.purpose` | `TEXT` | Borrower's stated reason for borrowing (validated 5–300 chars, meaningful letters, keyboard-mash blocked) | No (legacy column; required by app validation for all new requests) | Permanent audit log |
| `requests.quantity` | `INTEGER` (`CHECK >= 1`, default `1`) | Number of units requested/borrowed in this transaction | Yes | Permanent audit log |
| `sessions.sid` | `TEXT` (PK) | Signed session identifier stored in the `sid` HTTP cookie | Yes | Up to 8 hours (cookie `maxAge`) or until explicit logout |
| `sessions.sess` | `TEXT` | JSON-serialized session payload (`userId`, `csrfToken`, cookie metadata) | Yes | Up to 8 hours or until explicit logout |
| `sessions.expired` | `INTEGER` (indexed `idx_sessions_expired`) | Session expiration timestamp in Unix epoch milliseconds (auto-detected `expire TEXT` ISO format supported for legacy local DBs created by `better-sqlite3-session-store`) | Yes | Purged automatically every 15 minutes once expired |

---

## Indexes & Constraints Summary

| Index / Constraint | Table | Definition & Purpose |
| --- | --- | --- |
| `idx_users_email` | `users` | Unique partial index on `email COLLATE NOCASE WHERE email IS NOT NULL` — prevents duplicate emails case-insensitively while allowing CLI-seeded accounts without email. |
| `idx_equipment_status` | `equipment` | Speeds up status filtering on `/dashboard` and `/inventory`. |
| `idx_equipment_category` | `equipment` | Speeds up category filtering on `/dashboard`, `/inventory`, and `/history`. |
| `idx_requests_status_requested_at` | `requests` | Speeds up pending/approved queues on `/admin/requests` and history listings. |
| `idx_requests_user_requested_at` | `requests` | Speeds up personal borrowing history on `/dashboard` and owner-scoped queries. |
| `idx_requests_active_user_equipment` | `requests` | Unique partial index on `(user_id, equipment_id) WHERE status IN ('pending','approved')` — prevents duplicate active requests for the same item by the same borrower. |
| `idx_sessions_expired` | `sessions` | Speeds up periodic deletion of expired session rows (`DELETE FROM sessions WHERE expired <= ?`). |

---

## Privacy & Retention Notes

- No government IDs, phone numbers, home addresses, or payment fields are collected.
- Plaintext passwords never enter SQLite (`bcrypt` cost 12 hashes only).
- `requests` rows are retained permanently as the department's borrowing audit trail (`ON DELETE RESTRICT` prevents deleting referenced users or equipment).
- `sessions` rows expire after 8 hours of idle/cookie lifetime and are automatically purged on startup and every 15 minutes thereafter.
- Note on legacy local databases: `data/equipment.db` created before `lib/sqliteSessionStore.js` may have `sessions.expire TEXT` (ISO 8601) from `better-sqlite3-session-store`; `SqliteSessionStore` detects that column via `PRAGMA table_info(sessions)` and continues operating safely without dropping rows. Fresh deployments always create `(sid, sess, expired)`.
