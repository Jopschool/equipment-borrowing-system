# Equipment Borrowing System

A full-stack Node.js, Express, EJS, and SQLite web application designed for academic institutions to catalog laboratory and campus equipment, manage multi-unit stock, process student borrowing requests, track overdue loans, and export audit histories.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Round 1 vs. Round 2 Changelog (Before vs. After)](#round-1-vs-round-2-changelog-before-vs-after)
- [Project Structure](#project-structure)
- [Local Setup & Running](#local-setup--running)
- [Deployment Guide](#deployment-guide)
- [Automated Test Suite (`npm test`)](#automated-test-suite-npm-test)
- [Security Architecture](#security-architecture)
- [Known Limitations](#known-limitations)
- [Proposed Future Improvements](#proposed-future-improvements)
- [User Documentation](#user-documentation)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js (v18+ recommended; uses native `fetch` in test runner) |
| Web Framework | Express 5 (`express`) |
| Templating & UI | EJS (`ejs`), Bootstrap 5.3, Font Awesome 6.5, custom Light/Dark CSS variables |
| Database | SQLite via `better-sqlite3` (WAL mode, foreign keys enforced) |
| Sessions | `express-session` + `better-sqlite3-session-store` |
| Security | `bcrypt` (cost 12), `express-rate-limit`, custom synchronizer-token CSRF, strict CSP headers |

---

## Round 1 vs. Round 2 Changelog (Before vs. After)

| Area | Round 1 (Before) | Round 2 (After) |
| --- | --- | --- |
| **Git & Secrets Hygiene** | `.env` and `node_modules/` were tracked in Git; `.env.example` omitted seed variables. | `.env` and `node_modules/` untracked via `git rm --cached`; `.gitignore` ignores `.env*`, `node_modules/`, `data/`, `*.db*`; `.env.example` documents all variables with placeholders. |
| **Database Schema & Migrations** | Equipment had only `name`, `description`, `status` (single-unit only). Requests lacked `purpose` and `quantity`. Users lacked `email`. | Idempotent startup auto-migrations (`PRAGMA table_info` + `ALTER TABLE`) add `equipment.category`, `equipment.quantity`, `requests.purpose`, `requests.quantity`, and `users.email` cleanly without resetting existing DBs. |
| **Multi-Unit Stock Math** | Approving a request locked the whole item to `borrowed`; returning assumed `status = 'borrowed'`. | Tracks `available_quantity = total - active approved loans`. Items stay `available` while stock > 0, automatically switch to `borrowed` at 0, and flip back to `available` on return. Overdue counts cover partial multi-unit loans. |
| **Search & Filtering** | Flat unfiltered lists on Dashboard, Inventory, and History. | Server-side Search (`q`), Category (`category`), and Status (`status`) filters with escaped `LIKE` queries and clear-filter controls on `/dashboard`, `/inventory`, and `/history`. |
| **Borrow Request Validation** | Checked only due date format and status. | Enforces valid non-past due dates, positive quantity within available stock, and meaningful borrowing purpose (`>= 5` letters, rejecting numbers/symbols-only and repeated-character gibberish), displaying Bootstrap alert feedback. |
| **User Onboarding** | Accounts could only be created via CLI scripts. | Added rate-limited, CSRF-protected `GET/POST /register` for student borrowers (hardcoded `'borrower'` role server-side, bcrypt hashing, 8+ char password, duplicate email/username checks, login by username or email). |
| **Error Pages** | Raw plain-text `403 Forbidden` and `404 Not Found` strings. | Styled Bootstrap 5 `views/403.ejs` and `views/404.ejs` rendered inside `views/layout.ejs` (while preserving JSON responses for XHR/API requests). |
| **CSV Reporting** | No export capability. | Added RBAC-protected `GET /history/export` exporting filtered records as `equipment-borrowing-history.csv` with CSV quoting and spreadsheet formula neutralization (`=`, `+`, `-`, `@`). |
| **UI/UX, Accessibility & CSP** | Light mode only; inline `<script>` in `layout.ejs` and inline `onsubmit="return confirm(...)"` for deletes. | Dark/Light mode toggle persisted in `localStorage` via CSS variables & `data-bs-theme`; zero inline scripts/handlers (`public/js/main.js` + strict `script-src` CSP); Bootstrap 5 delete confirmation modal; skip link, landmarks, `aria-label`s, `:focus-visible` rings, responsive tables. |
| **Automated Verification** | Manual testing only. | Live end-to-end HTTP test suite (`npm test` via `scripts/run-tests.js`) running against an isolated temporary SQLite database. |

---

## Project Structure

```text
equipment-borrowing-system/
├── app.js                  # Express app setup, security/CSP headers, sessions, dashboard & 404/500 handlers
├── config/
│   └── database.js         # SQLite connection (WAL), schema, auto-migrations, auth & query helpers
├── middleware/
│   ├── auth.js             # requireLogin, requireRole, requireInventoryAccess, loginUser, logoutUser
│   └── csrf.js             # Synchronizer-token CSRF protection
├── routes/
│   ├── auth.js             # /login, /register, /logout with rate limiting
│   ├── inventory.js        # /inventory CRUD (admin & custodian; delete is admin-only)
│   └── requests.js         # /request-borrow, /admin/requests, approve/reject/return, /history & /history/export
├── public/
│   ├── css/style.css       # Light/Dark theme CSS variables, accessible focus states, responsive styles
│   └── js/main.js          # External client JS (theme toggle, active nav highlight, delete modal)
├── views/                  # EJS templates (layout, login, register, dashboard, inventory, requests, history, 403, 404)
├── scripts/
│   ├── seed-admin.js       # CLI helper to seed an initial admin account
│   ├── create-user.js      # CLI helper to create admin/custodian/borrower accounts
│   └── run-tests.js        # Automated end-to-end HTTP test suite (`npm test`)
├── .env.example            # Template for required environment variables
├── USER_GUIDE.md           # End-user guide for Student Borrowers and Admins/Custodians
└── README.md               # Technical & deployment documentation
```

---

## Local Setup & Running

### Prerequisites
- **Node.js** v18 or higher (`node -v`)
- **npm** (bundled with Node.js)
- **Git**

### Installation Steps

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/Jopschool/equipment-borrowing-system.git
   cd equipment-borrowing-system
   npm install
   ```

2. **Create your `.env` file from `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   Generate a cryptographically secure `SESSION_SECRET` (minimum 32 characters):
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Update `.env` with your generated `SESSION_SECRET` and desired `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

3. **Seed an initial administrator account:**
   ```bash
   npm run seed:admin
   ```
   *(Optional)* Create a custodian or additional user:
   ```bash
   NEW_USERNAME=custodian1 NEW_PASSWORD=ChangeMe123! NEW_ROLE=custodian npm run create:user
   ```
   *(On Windows PowerShell: `$env:NEW_USERNAME='custodian1'; $env:NEW_PASSWORD='ChangeMe123!'; $env:NEW_ROLE='custodian'; npm run create:user`)*

4. **Start the application:**
   - Production mode:
     ```bash
     npm start
     ```
   - Development mode (with `nodemon` auto-reload):
     ```bash
     npm run dev
     ```
   Open `http://localhost:3000` in your browser. Database tables and Round 2 columns auto-migrate cleanly on startup without any manual DB reset.

---

## Deployment Guide

1. **Environment Variables:**
   - Set `NODE_ENV=production` so Express enables `trust proxy` (`app.set('trust proxy', 1)`) and marks session cookies `Secure` (HTTPS only).
   - Set `SESSION_SECRET` to a unique 48-byte random hex string stored securely in your host's secret manager (never commit `.env`).
   - Optionally set `PORT` and `DB_PATH` (pointing to a persistent volume so `equipment.db` survives container restarts).
2. **Reverse Proxy & TLS:**
   - Terminate HTTPS in front of Node.js (e.g., Nginx, Caddy, or a managed platform load balancer) and forward `X-Forwarded-Proto: https`.
3. **Database Backups:**
   - Because SQLite runs in `WAL` mode, take consistent backups using SQLite's online backup API or `sqlite3 data/equipment.db ".backup backup.db"` rather than raw file copying while active.
4. **Process Management:**
   - Run under a process supervisor such as `systemd`, PM2, or a container orchestrator with restart-on-failure enabled.

---

## Automated Test Suite (`npm test`)

Run the full live end-to-end test suite at any time:

```bash
npm test
```

`scripts/run-tests.js` automatically:
- Allocates a free ephemeral port on `127.0.0.1` and an isolated temporary SQLite database in `os.tmpdir()` (never touches `data/equipment.db`).
- Seeds an admin account, boots `app.js`, executes 9 live HTTP end-to-end checks (security/CSP headers, 404 page, CSRF rejection, self-registration & privilege escalation defense, RBAC enforcement, inventory CRUD & delete safeguard, borrow request validation, multi-unit stock math & history audit log, overdue loan detection & dashboard overdue count, and sanitized CSV export), and deletes the temp database on exit.

---

## Security Architecture

- **Password Hashing (`bcrypt`)**: Passwords are hashed with 12 rounds and capped at 72 bytes (matching bcrypt's byte limit and preventing CPU-DoS). Login verification executes a constant-time compare against a dummy hash when an account does not exist to mitigate username enumeration.
- **Session Management**: Sessions are persisted in SQLite (`better-sqlite3-session-store`) with `httpOnly: true`, `sameSite: 'lax'`, `secure: true` in production, 8-hour TTL, and `req.session.regenerate()` on login and registration to prevent session fixation.
- **Role-Based Access Control (RBAC)**: Only `userId` is stored in the session; the user's current `role` (`admin`, `custodian`, `borrower`) is re-read from SQLite on every protected request so demotions or deletions take effect immediately. Self-registration hardcodes `role = 'borrower'` server-side.
- **CSRF Protection**: Global synchronizer-token middleware (`middleware/csrf.js`) validates a per-session 256-bit random `_csrf` token via `crypto.timingSafeEqual` on all state-changing HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Strict Content Security Policy (CSP) & Hardening Headers**: `app.js` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, disables `X-Powered-By`, and enforces `script-src 'self' https://cdn.jsdelivr.net` with **zero inline scripts or inline HTML event handlers** across all EJS views.
- **Rate Limiting**: `express-rate-limit` throttles `/login` (10 attempts / 15 min per IP) and `/register` (15 attempts / 15 min per IP).
- **SQL & CSV Injection Protection**: All database queries use parameterized prepared statements (`better-sqlite3`) with escaped `LIKE` wildcards. CSV exports quote every field and prefix spreadsheet formula characters (`=`, `+`, `-`, `@`, leading tabs) with `'`.
- **Git & Secrets Hygiene**: `.env`, `node_modules/`, and SQLite files (`data/`, `*.db*`) are excluded from Git tracking.

---

## Known Limitations

- **Single-Node SQLite Storage**: SQLite in WAL mode handles typical academic department traffic well, but horizontal multi-instance scaling would require migrating to a networked RDBMS (e.g., PostgreSQL).
- **No Automated Email Notifications**: Borrowers and custodians check request approvals and overdue statuses inside the web app; no outbound SMTP email reminders are sent yet.
- **No Password Reset / Admin User Management UI**: Password resets and creating `admin`/`custodian` roles are currently performed via the CLI scripts (`scripts/seed-admin.js`, `scripts/create-user.js`).
- **One Active Request per User per Equipment Item**: Enforced by a unique partial index (`idx_requests_active_user_equipment`) to prevent duplicate submissions for the same item, even when multiple units are in stock (borrowers can specify the desired quantity in a single request).

---

## Proposed Future Improvements

1. **In-App User & Role Management**: Admin dashboard page to promote/demote roles, deactivate accounts, and trigger password resets.
2. **Automated Email / Calendar Reminders**: Scheduled notifications for approved pickups, upcoming due dates, and overdue loans.
3. **Equipment QR / Barcode Check-In & Check-Out**: Scan asset tags directly from mobile devices to speed up custodian handoffs.
4. **Audit Trail & Analytics**: Track which custodian approved/returned each loan, equipment utilization reports, and condition notes on return.
5. **External Database Adapter**: Optional PostgreSQL support for multi-campus deployments.

---

## User Documentation

For step-by-step instructions on using the application as a **Student Borrower**, **Custodian**, or **Administrator**, see [USER_GUIDE.md](./USER_GUIDE.md).
