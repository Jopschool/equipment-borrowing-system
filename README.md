# Equipment Borrowing System

A full-stack web application for academic departments to catalog campus/laboratory equipment, track multi-unit stock, process borrowing requests, monitor overdue loans, and export borrowing audit histories.

---

## 1. What the System Does & Who Uses It

The Equipment Borrowing System replaces paper logbooks and ad-hoc spreadsheets with a single role-based web portal where:

- **Student Borrowers (`borrower`)** self-register, browse/search/filter available equipment, submit multi-unit borrowing requests with due dates and purposes, inspect their own request details, and track approval/return/overdue statuses.
- **Custodians (`custodian`)** manage inventory entries (add, edit, retire), approve or reject pending requests, record returns (automatically restoring stock), filter borrowing history, and export sanitized CSV audit reports.
- **Administrators (`admin`)** perform every custodian task plus permanently deleting unused equipment items (via an accessible confirmation modal) and managing privileged accounts using CLI scripts.

---

## 2. Live URL

- **Production HTTPS URL:** https://equipment-borrowing-system-nb7a.onrender.com *(deployed on Render Free, Singapore region; see [docs/deployment/deployment-record.md](docs/deployment/deployment-record.md) and [docs/deployment/smoke-test.md](docs/deployment/smoke-test.md))*
- **Health Check Endpoint:** https://equipment-borrowing-system-nb7a.onrender.com/health (returns HTTP `200` with `{"status":"ok"}`)

---

## 3. Technology

| Layer | Technology |
| --- | --- |
| Runtime | Node.js `>=20.0.0` (enforced via `package.json` `engines`) |
| Web Framework | Express 5 (`express`) |
| Templating & UI | EJS (`ejs`), Bootstrap 5.3, Font Awesome 6.5, Light/Dark CSS variables |
| Database | SQLite 3 via `better-sqlite3` (WAL mode, foreign keys enforced) |
| Sessions | `express-session` + custom `lib/sqliteSessionStore.js` (SQLite `sessions` table in dev/prod; `MemoryStore` in `NODE_ENV=test`) |
| Security | `bcrypt` (cost 12), `express-rate-limit`, custom synchronizer-token CSRF, strict CSP headers (`script-src 'self' https://cdn.jsdelivr.net`) |
| Automated Testing | Vitest 5 (`vitest`) + Supertest 7 (`supertest`) |

---

## 4. Clean-Clone Setup

1. **Install prerequisites:** Node.js `>=20.0.0`, `npm`, and `git`.
2. **Clone the repository and enter the folder:**
   ```bash
   git clone https://github.com/<ORG>/equipment-borrowing-system.git
   cd equipment-borrowing-system
   ```
3. **Install dependencies:**
   ```bash
   npm ci
   ```
4. **Create `.env` from `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*
5. **Generate a 48-byte `SESSION_SECRET` and paste it into `.env`:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
6. **Set initial admin credentials in `.env` (`ADMIN_USERNAME` and `ADMIN_PASSWORD`, min 8 chars) and seed the admin account:**
   ```bash
   npm run seed:admin
   ```
7. **Start the server:**
   - Standard run: `npm start`
   - Development auto-reload: `npm run dev`
8. **Verify health and open the app:**
   - Health check: `http://localhost:3000/health` → `{"status":"ok"}`
   - Browser: `http://localhost:3000` (redirects to `/login`)
9. *(Optional)* **Prepare automated test env file before running Vitest:**
   ```bash
   cp .env.test.example .env.test
   ```
   Fill in a test-only `SESSION_SECRET` (32+ chars) in `.env.test`, then run `npm test`.

*(Printable verification checklist: [docs/deployment/clean-clone-test.md](docs/deployment/clean-clone-test.md))*

---

## 5. Environment Variables

All secret and password values must remain **blank** in `.env.example` and must never be committed to Git.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | Set to `production` when deployed (enables `trust proxy` and `Secure` cookies); `test` uses `MemoryStore` for Vitest. |
| `PORT` | No | `3000` | TCP port passed to `app.listen()`. Hosted platforms inject this automatically. |
| `DB_PATH` | No | `./data/equipment.db` | Path to SQLite database file. On hosts, mount a persistent volume (e.g., `/var/data/equipment.db`). |
| `SESSION_SECRET` | **Yes** | *(none)* | Random secret (minimum 32 chars) used to sign the `sid` session cookie. Server exits if missing or too short. |
| `ADMIN_USERNAME` | Script only | *(none)* | Used by `npm run seed:admin` to create the initial admin account. |
| `ADMIN_PASSWORD` | Script only | *(none)* | Password (8–72 bytes) used by `npm run seed:admin`. |
| `NEW_USERNAME` | Script only | *(none)* | Used by `npm run create:user` to add an admin/custodian/borrower account. |
| `NEW_PASSWORD` | Script only | *(none)* | Password (8–72 bytes) used by `npm run create:user`. |
| `NEW_ROLE` | Script only | `borrower` | Role for `npm run create:user`: `admin`, `custodian`, or `borrower`. |
| `DEMO_ADMIN_PASSWORD` | Script only | *(none)* | Password (min 8 chars) required by `npm run prep:demo` (no hardcoded default). |
| `DEMO_CUSTODIAN_PASSWORD` | Script only | *(none)* | Password (min 8 chars) required by `npm run prep:demo`. |
| `DEMO_STUDENT_PASSWORD` | Script only | *(none)* | Password (min 8 chars) required by `npm run prep:demo`. |
| `DEMO_*_USERNAME` / `DEMO_*_EMAIL` | Script only | invented defaults | Optional overrides for `npm run prep:demo` usernames and emails. |

---

## 6. Database

The application uses **SQLite 3** (`better-sqlite3`) with `journal_mode = WAL` and `foreign_keys = ON`.

- **Architecture diagram & folder guide:** [docs/architecture.md](docs/architecture.md)
- **Full column-by-column schema (`users`, `equipment`, `requests`, `sessions`):** [docs/schema.md](docs/schema.md)
- **Auto-migrations:** On startup, `config/database.js` creates missing tables/indexes and applies idempotent `ALTER TABLE` column checks (`PRAGMA table_info`) without resetting existing records.
- **Sessions:** `lib/sqliteSessionStore.js` persists Express sessions inside the `sessions` table (`sid`, `sess`, `expired`) so logged-in users survive server restarts. Expired sessions are purged automatically on startup and every 15 minutes.

---

## 7. Routes

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns `200 {"status":"ok"}` for uptime/host health probes. |
| `GET` | `/` | Public | Redirects to `/dashboard` if signed in, otherwise `/login`. |
| `GET` | `/login` | Public | Renders the sign-in page (username or email). |
| `POST` | `/login` | Public (CSRF, rate-limited 10/15m) | Verifies credentials via `bcrypt`, regenerates session ID, redirects to `/dashboard`. |
| `GET` | `/register` | Public | Renders the student borrower self-registration form. |
| `POST` | `/register` | Public (CSRF, rate-limited 15/15m) | Creates account with hardcoded `role='borrower'`, starts session, redirects to `/dashboard`. |
| `POST` | `/logout` | Authenticated (CSRF) | Destroys SQLite session row, clears `sid` cookie, redirects to `/login`. |
| `GET` | `/dashboard` | Authenticated | Shows equipment stats, overdue count, search/filter catalog, borrow form, and borrower's own requests. |
| `GET` | `/requests/:id` | Authenticated (owner or custodian/admin) | Shows request details; returns `404` when a borrower requests another user's record. |
| `POST` | `/request-borrow/:equipmentId` | `borrower` (CSRF) | Validates due date, meaningful purpose, and stock; redirects `303` on success or renders `422` preserving typed input. |
| `GET` | `/admin/requests` | `admin`, `custodian` | Lists pending borrowing requests and active approved loans (highlighting overdue loans). |
| `POST` | `/requests/:id/approve` | `admin`, `custodian` (CSRF) | Approves pending request atomically; switches equipment to `borrowed` when available stock hits `0`. |
| `POST` | `/requests/:id/reject` | `admin`, `custodian` (CSRF) | Rejects pending request and records it in `/history`. |
| `POST` | `/requests/:id/return` | `admin`, `custodian` (CSRF) | Marks active loan returned, stamps `returned_at`, restores stock and flips `borrowed` → `available`. |
| `GET` | `/history` | `admin`, `custodian` | Displays filterable audit log of `returned` and `rejected` requests. |
| `GET` | `/history/export` | `admin`, `custodian` | Downloads filtered history as `equipment-borrowing-history.csv` with formula-injection neutralization. |
| `GET` | `/inventory` | `admin`, `custodian` | Displays searchable/filterable inventory management table and add form. |
| `POST` | `/inventory` | `admin`, `custodian` (CSRF) | Adds a new equipment catalog item (`quantity >= 1`). |
| `POST` | `/inventory/:id/update` | `admin`, `custodian` (CSRF) | Updates name, description, category, quantity, or status (enforcing active-loan stock guardrails). |
| `POST` | `/inventory/:id/delete` | `admin` only (CSRF) | Permanently deletes unused equipment; blocks deletion if any request history exists. |

---

## 8. Testing

Run the automated Vitest + Supertest suite against an isolated test DB (`NODE_ENV=test`, `MemoryStore`):

```bash
npm test
```

Latest verified result: **27/27 tests passed** (`tests/routes.test.js`: 11, `tests/validation.test.js`: 16).  
Additional legacy live HTTP E2E harness: `npm run test:legacy` (`scripts/run-tests.js`).

Quality & verification artifacts:

- Manual test cases (18/18 passing after `TC-11` retest): [docs/testing/test-cases.md](docs/testing/test-cases.md)
- Defect log (`DEF-001`–`DEF-007`, including `DEF-007` fixed): [docs/testing/defect-log.md](docs/testing/defect-log.md)
- 15-defect prioritization & triage: [docs/testing/triage.md](docs/testing/triage.md)
- Latest Vitest output: [docs/testing/test-run.txt](docs/testing/test-run.txt)
- Mutation check (`M1`–`M3`): [docs/testing/mutation-check.md](docs/testing/mutation-check.md)
- Peer inspection report: [docs/testing/inspection-report.md](docs/testing/inspection-report.md)
- Pre-deployment audit (redacted secret scan, `npm audit`, prod startup, session restart proof): [docs/deployment/audit.txt](docs/deployment/audit.txt)

---

## 9. Deployment

- **Host:** Render Free tier (Singapore region), single Node.js web service (`https://equipment-borrowing-system-nb7a.onrender.com`). *(Note: Render Free spins down after ~15 minutes of inactivity and uses an ephemeral filesystem across redeploys; attach a Render Persistent Disk and set `DB_PATH` inside it for permanent production data.)*
- **Build command:** `npm install` *(local/prod-only alternative: `npm ci --omit=dev`)*
- **Start command:** `node scripts/seed-admin.js && npm start` *(re-seeds admin cleanly on fresh ephemeral disks; switch to `npm start` once attached to a persistent disk so restarts do not fail on duplicate username)*
- **Required env vars on host:** `NODE_ENV=production`, `SESSION_SECRET` (generated fresh on Render), `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD` (strong rotated password stored only in Render env vars).
- **Applying schema changes:** Schema migrations in `config/database.js` (`runMigrations()`) and `lib/sqliteSessionStore.js` are idempotent and run automatically on server boot. Back up the SQLite DB before deploying any schema update.
- **Reading logs:** View live stdout/stderr in the host dashboard **Logs** tab (or CLI equivalent such as `fly logs` / platform log stream). Startup logs print `Server listening on port <PORT>`; runtime errors print stack traces only to server stderr (never to end users).
- **Rolling back:** Revert to the previous known-good release/deploy inside the host dashboard (or `git revert <bad-commit>` and redeploy), then re-verify `GET https://equipment-borrowing-system-nb7a.onrender.com/health` returns `200 {"status":"ok"}`. If a schema change altered data, restore the pre-deploy SQLite backup file.
- **Deployment records & checklists:**
  - [docs/deployment/deployment-record.md](docs/deployment/deployment-record.md)
  - [docs/deployment/smoke-test.md](docs/deployment/smoke-test.md)
  - [docs/deployment/clean-clone-test.md](docs/deployment/clean-clone-test.md)

---

## 10. Known Issues

All deferred, unfixed, and environment-limited items are listed below in plain language with the reason they were not changed in Round 2. This list matches [docs/round2/critique-to-change.md](docs/round2/critique-to-change.md) and [docs/testing/triage.md](docs/testing/triage.md).

### Deferred Defects & Feature Limits
- **Empty month-end report edge case (`H-03` — Major / P3, Deferred):** Running a month-end report when zero transactions exist in the selected period can fail. *Reason:* Narrow admin-only edge case (estimated 3.00 h) deferred past the 16-hour Lab 1.1 fix window. *Workaround:* Ensure at least one transaction exists or filter to an active period.
- **Slow list views past 500+ records (`H-09` — Major / P3, Deferred):** Tables are not paginated and may slow down (~9s load time) once a dataset exceeds 500+ records. *Reason:* Estimated 4.00 h refactor (indexing + server-side pagination) deferred because the single-department pilot stays well under 500 rows.
- **No bulk import above 1,000 rows (`H-15` — Minor / P4, Deferred):** Importing more than 1,000 equipment rows in a single batch is not supported. *Reason:* Estimated 5.00 h feature outside the current semester showcase scope.
- **Single-server SQLite storage (`DEF-005` — Minor / P4, Deferred):** SQLite stores data and sessions in one local file, so multiple server instances cannot safely share it behind a load balancer. *Reason:* WAL mode handles single-department usage reliably; migrating to PostgreSQL is planned only if multi-server scaling is needed.
- **No automatic email or SMS overdue reminders (`DEF-006` — Minor / P4, Deferred):** Overdue loans are clearly flagged inside the web UI dashboard and active loans table, but no emails or texts are sent automatically. *Reason:* Requires external SMTP/SMS credentials and a background job scheduler outside Round 2 scope.
- **No password-reset or admin user-management web UI (Deferred):** Creating `admin`/`custodian` accounts and resetting passwords require the CLI scripts (`scripts/seed-admin.js`, `scripts/create-user.js`). *Reason:* Deferred to keep Round 2 focused on the core borrowing workflow and avoid adding unverified account-recovery surface before code freeze.
- **One active request per user per equipment item (By design):** Borrowers cannot open two separate pending/active requests for the same equipment item at the same time (enforced by `idx_requests_active_user_equipment`). *Reason:* Prevents duplicate submissions; borrowers specify the total quantity needed in one request.

### Hosting, Dependencies & Verification Caveats
- **Render Free-tier temporary disk & cold starts:** The live site runs on Render Free tier, which sleeps after ~15 minutes of inactivity (~50 s wake-up delay) and resets its local SQLite file (`./data/equipment.db` and `sessions`) on redeploys or rebuilds. *Reason:* Persistent storage requires upgrading to a paid Render Persistent Disk; the start command re-seeds the admin account on boot.
- **Unused `better-sqlite3-session-store` package (`GPL-3.0-only`):** Still listed in `package.json` even though runtime sessions now use our own `lib/sqliteSessionStore.js` (PR #10). *Reason:* Removal deferred during code freeze to avoid unscheduled lockfile changes.
- **Two moderate dev-only `npm audit` warnings (`nodemon` → `minimatch`):** Production dependencies have `0` high or critical advisories (`npm audit --audit-level=high` exits `0`). *Reason:* Clearing the 2 moderate warnings requires a breaking downgrade (`npm audit fix --force` to `nodemon@3.1.11`), and `nodemon` is excluded under `npm ci --omit=dev`.
- **Verification & rotation reminders:** Older local clones/branches may still hold pre-rewrite history containing `.env` (already scrubbed from `origin/main`), so any secrets ever seen in GC screenshots or old commits must be rotated locally and on Render. Clean-clone metadata/signatures (`docs/deployment/clean-clone-test.md`), live browser smoke screenshots (`docs/deployment/smoke-test.md` rows 5–6), and unrecorded UAT timing/observation fields (`docs/round2/uat.md`) remain transparently flagged as pending.

*(Resolved defect note: `DEF-007` — keyboard-mash purpose `"asdfgh"` — was fixed in `lib/validation.js` via [PR #9](https://github.com/Jopschool/equipment-borrowing-system/pull/9) (`d88e8d5`) and retested as `Pass (retest)`.)*

---

## 11. AI-Use Disclosure

This project used an AI coding agent (**Antigravity**) selectively during Round 2, Lab 1.1, Lab 1.2, and Lab 1.3 preparation. Every AI-assisted change was reviewed against requirements, executed locally, and verified with automated tests or manual evidence:

- **`AI-01`:** Borrower self-registration (`GET/POST /register`, rate limiting, duplicate email/username checks, hardcoded `borrower` role).
- **`AI-02`:** Multi-unit equipment stock tracking and transactional `approvalTransaction` / `returnTransaction` status flips.
- **`AI-03`:** Strict CSP (`script-src 'self' https://cdn.jsdelivr.net`), external `public/js/main.js`, and persistent Dark/Light mode.
- **`AI-04`:** Filtered borrowing history CSV export (`GET /history/export`) with formula-injection neutralization (`toCsvCell`).
- **`AI-05`:** Accessible Bootstrap 5 delete confirmation modal (`#deleteEquipmentModal`) replacing inline `onsubmit`.
- **`AI-06`:** Server-side borrow request validation (`validateDueDate`, `validatePurpose`, `validateRequestQuantity`). *(Manual testing `TC-11` caught `DEF-007` on `"asdfgh"`, later fixed in `AI-08`.)*
- **`AI-07`–`AI-10`:** Lab 1.1 manual testing docs/evidence, Lab 1.2 Vitest/Supertest suite + `lib/validation.js` refactor, mutation checks (`M1`–`M3`), and peer inspection report.
- **Lab 1.3 updates:** Portability fixes, custom `lib/sqliteSessionStore.js`, redacted audit script, and turnover/deployment documentation templates.

Full dated prompt-by-prompt log with verification evidence: [docs/testing/ai-assisted-development-log.md](docs/testing/ai-assisted-development-log.md).

---

## 12. User & Turnover Documentation

- **Task-based User Guide (Borrower, Custodian, Admin):** [docs/deployment/user-guide.md](docs/deployment/user-guide.md) *(legacy screen-oriented copy remains at [USER_GUIDE.md](USER_GUIDE.md))*
- **Turnover / Handover Guide:** [docs/deployment/turnover.md](docs/deployment/turnover.md)

---

## 13. Licence

This project is released for educational coursework (CCIT 106) under the **MIT License** (see project maintainer for redistribution terms). Third-party packages remain under their respective licences; note that `better-sqlite3-session-store` (no longer imported by `app.js` after switching to `lib/sqliteSessionStore.js`) carries `GPL-3.0-only` and can be removed in a future `npm uninstall` cleanup commit.
