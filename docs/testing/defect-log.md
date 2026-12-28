# Defect Log — Equipment Borrowing System

> **Document Scope:** Final Laboratory 1.1 (Manual Testing and Defect Management)  
> **Repository:** Equipment Borrowing System (Node.js · Express 5 · EJS · SQLite)  
> **Verified Build Commit:** `d6f4903` (Round 2 upgrades; baseline Round 1 commit: `5382fb5`)

---

## Summary Table (Newest First)

| ID | Title | Severity | Priority | Status | Assigned |
| --- | --- | --- | --- | --- | --- |
| DEF-007 | `validatePurpose()` accepts distinct-character keyboard mash (`"asdfgh"`) | Minor | P3 | Fixed | J. P. Elevado |
| DEF-006 | No automated email/SMS overdue notifications for borrowers | Minor | P4 | Deferred | R. Aguirre |
| DEF-005 | SQLite single-file concurrency limits horizontal multi-server scaling | Minor | P4 | Deferred | R. Aguirre |
| DEF-004 | Students could not self-register and equipment lacked categories/search filters | Major | P2 | Fixed | M. F. Awa |
| DEF-003 | Borrow request accepted unvalidated/empty purpose and lacked multi-unit stock enforcement | Major | P1 | Fixed | J. P. Elevado |
| DEF-002 | CSP `script-src` permitted `'unsafe-inline'` and inventory delete used inline `onsubmit` handler | Major | P1 | Fixed | M. F. Awa |
| DEF-001 | `.env` secrets and `node_modules/` tracked in GitHub repository | Critical | P1 | Fixed | J. P. Elevado |

---

## Team Assignment Key

| Member | Role |
| --- | --- |
| **J. P. Elevado** | Backend / Security |
| **M. F. Awa** | Frontend / UI |
| **R. Aguirre** | Database / Docs |

---

## Detailed Defect Reports

### DEF-001 — `.env` secrets and `node_modules/` tracked in GitHub repository

- **Found by:** J. P. Elevado (Security audit before Round 2)
- **Test case:** Pre-release hygiene check (see [DEF-001-retest.txt](../evidence/DEF-001-retest.txt))
- **Build commit:** `5382fb5` (fixed in `d6f4903`)
- **Environment:** Local Git repo / GitHub `main` branch (Node.js v24.20.0, Windows PowerShell)
- **Steps to Reproduce:**
  1. Checkout Round 1 commit `5382fb5`.
  2. Run `git ls-files .env node_modules`.
  3. Inspect repository contents in GitHub web UI.
- **Actual:** `.env` (containing environment configuration / session secret) and thousands of `node_modules/` files were committed and tracked in Git history (`d6f4903` removed 98,000+ lines of tracked vendor/secret files).
- **Expected:** `.env`, `node_modules/`, and SQLite DB files (`data/`, `*.db*`) must be excluded from Git tracking via `.gitignore`; only `.env.example` with placeholder values should be committed.
- **Severity:** Critical
- **Priority:** P1
- **Traces to:** `NFR-02` (Security & secrets hygiene)
- **Evidence:** [DEF-001-retest.txt](../evidence/DEF-001-retest.txt)
- **Assigned:** J. P. Elevado (Backend/Security)
- **Status:** Fixed
- **Retest:** Pass — verified on commit `d6f4903` via `git ls-files .env node_modules` returning `0` tracked files.

---

### DEF-002 — CSP `script-src` permitted `'unsafe-inline'` and inventory delete used inline `onsubmit` handler

- **Found by:** J. P. Elevado (Security header & view review)
- **Test case:** `TC-16`, `TC-12`
- **Build commit:** `5382fb5` (fixed in `d6f4903`)
- **Environment:** Node.js v24.20.0, Express 5.3.0, Chromium (localhost HTTP)
- **Steps to Reproduce:**
  1. Inspect `app.js` at commit `5382fb5` and request `GET /login`.
  2. Inspect `Content-Security-Policy` response header.
  3. Inspect `views/inventory.ejs` delete action button markup.
- **Actual:** `app.js` sent `script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net`, weakening XSS defense. `views/inventory.ejs` used an inline HTML handler `onsubmit="return confirm('Delete this item?')"` and `views/layout.ejs` relied on inline `<script>`.
- **Expected:** `script-src` must exclude `'unsafe-inline'`, all JavaScript must load from external `public/js/main.js`, and equipment deletion must use an accessible Bootstrap 5 modal (`#deleteEquipmentModal`) with zero inline event handlers.
- **Severity:** Major
- **Priority:** P1
- **Traces to:** `NFR-02`, `FR-04`, `NFR-04`
- **Evidence:** [DEF-002-retest.txt](../evidence/DEF-002-retest.txt), [TC-16-csp-and-security-headers.txt](../evidence/TC-16-csp-and-security-headers.txt), [TC-12-delete-modal.png](../evidence/TC-12-delete-modal.png)
- **Assigned:** M. F. Awa (Frontend/UI)
- **Status:** Fixed
- **Retest:** Pass — verified on commit `d6f4903`: `Content-Security-Policy` sets `script-src 'self' https://cdn.jsdelivr.net`, `0` inline `<script>` tags and `0` `on*=` attributes remain across `/dashboard` and `/inventory`, and deletion triggers `#deleteEquipmentModal`.

---

### DEF-003 — Borrow request accepted unvalidated/empty purpose and lacked multi-unit stock enforcement

- **Found by:** J. P. Elevado (Functional & boundary testing)
- **Test case:** `TC-02`, `TC-03`, `TC-06`, `TC-07`, `TC-10`, `TC-11`
- **Build commit:** `5382fb5` (fixed in `d6f4903`)
- **Environment:** Node.js v24.20.0, Express 5.3.0, SQLite (`better-sqlite3` 13.0.3)
- **Steps to Reproduce:**
  1. Log in as a borrower on Round 1 build `5382fb5`.
  2. Submit `POST /request-borrow/:equipmentId` with no `purpose` or `quantity` greater than available stock.
  3. Approve one request on a multi-unit equipment item.
- **Actual:** Round 1 `requests` table lacked `purpose` and `quantity` columns altogether, so borrowers could submit requests with empty/unvalidated purpose and no multi-unit stock tracking. Approving a single request locked the entire equipment row to `borrowed`.
- **Expected:** `POST /request-borrow/:equipmentId` must require a meaningful `purpose` (5–300 chars, ≥5 letters, rejecting repeated chars / numbers-only / symbols-only), validate positive integer `quantity <= available_quantity`, keep items `available` while remaining stock > 0, switch to `borrowed` at 0, and restore to `available` on return.
- **Severity:** Major
- **Priority:** P1
- **Traces to:** `FR-05`, `FR-06`, `FR-07`
- **Evidence:** [DEF-003-retest.txt](../evidence/DEF-003-retest.txt), [TC-06-quantity-boundary.txt](../evidence/TC-06-quantity-boundary.txt), [TC-07-purpose-length-boundary.txt](../evidence/TC-07-purpose-length-boundary.txt)
- **Assigned:** J. P. Elevado (Backend/Security)
- **Status:** Fixed
- **Retest:** Pass — verified on commit `d6f4903`: empty purpose, `qty=0`, over-stock (`9` of `2`), and repeated/numeric purposes are rejected with `302` error redirects, and multi-unit stock transitions work atomically inside SQLite transactions. *(See Observation below regarding keyboard-mash `"asdfgh"` in `TC-11`.)*

---

### DEF-004 — Students could not self-register and equipment lacked categories/search filters

- **Found by:** M. F. Awa (Round 1 usability walkthrough)
- **Test case:** `TC-01`, `TC-04`, `TC-08`, `TC-09`
- **Build commit:** `5382fb5` (fixed in `d6f4903`)
- **Environment:** Node.js v24.20.0, Express 5.3.0, Chromium (localhost HTTP)
- **Steps to Reproduce:**
  1. Visit `/register` on Round 1 build `5382fb5` as a guest user.
  2. Log in and inspect `/dashboard`, `/inventory`, and `/history`.
- **Actual:** `GET /register` returned `404` (accounts could only be created manually via CLI scripts). Equipment rows had no `category` field, and `/dashboard`, `/inventory`, and `/history` displayed flat unfiltered tables with no keyword search, category dropdown, or status filter.
- **Expected:** Guest students must be able to self-register at `GET/POST /register` (hardcoded `borrower` role server-side, unique email & username, bcrypt hash, rate-limited), and equipment/history pages must support server-side search (`q`), `category`, and `status` filtering with escaped `LIKE` queries.
- **Severity:** Major
- **Priority:** P2
- **Traces to:** `FR-02`, `FR-03`
- **Evidence:** [DEF-004-retest.txt](../evidence/DEF-004-retest.txt), [TC-01-borrower-self-registration.txt](../evidence/TC-01-borrower-self-registration.txt), [TC-08-special-chars-whitespace.txt](../evidence/TC-08-special-chars-whitespace.txt)
- **Assigned:** M. F. Awa (Frontend/UI)
- **Status:** Fixed
- **Retest:** Pass — verified on commit `d6f4903`: `GET /register` returns `200`, `POST /register` creates hardcoded `borrower` accounts with CSRF & rate limiting, and `GET /dashboard?category=Projectors` returns only matching category items.

---

### DEF-005 — SQLite single-file concurrency limits horizontal multi-server scaling

- **Found by:** R. Aguirre (Architecture & database review)
- **Test case:** Architectural non-functional review (README Known Limitations)
- **Build commit:** `d6f4903`
- **Environment:** SQLite 3 (`better-sqlite3` 13.0.3, WAL mode) on single local Node.js server
- **Steps to Reproduce:**
  1. Inspect `config/database.js` (`new Database(DB_PATH)`).
  2. Consider deploying 2+ stateless Express container replicas behind a load balancer.
- **Actual:** SQLite stores all tables and sessions inside a single local file (`data/equipment.db`). Although WAL mode supports concurrent reads and safe single-node writes, multiple app instances on separate hosts cannot safely share a local SQLite file.
- **Expected:** Multi-server campus-wide scaling would require a networked RDBMS (e.g., PostgreSQL) and centralized session store.
- **Severity:** Minor
- **Priority:** P4
- **Traces to:** Deployment / scalability (outside Round 2 single-department scope)
- **Evidence:** `config/database.js` lines 31–36; documented in `README.md` under *Known Limitations*.
- **Assigned:** R. Aguirre (Database/Docs)
- **Status:** Deferred
- **Retest:** N/A (Deferred — accepted for single-department showcase; document in README Known Issues as planned PostgreSQL migration).

---

### DEF-006 — No automated email/SMS overdue notifications for borrowers

- **Found by:** R. Aguirre (Stakeholder feature review)
- **Test case:** Usability / notification review (README Known Limitations)
- **Build commit:** `d6f4903`
- **Environment:** Node.js v24.20.0, Express 5.3.0 (no SMTP/SMS service configured)
- **Steps to Reproduce:**
  1. Approve a borrow request and let `due_date` pass before `date('now')`.
  2. Observe borrower notifications outside the web application.
- **Actual:** Overdue loans are flagged accurately inside the web UI (`Overdue` badge and Dashboard metric card), but no outbound email or SMS reminder is sent automatically to the borrower or custodian.
- **Expected:** Automated scheduled reminders (SMTP email or SMS) would notify borrowers of upcoming due dates and overdue equipment even when they are not signed in.
- **Severity:** Minor
- **Priority:** P4
- **Traces to:** Post-showcase enhancement (outside Round 2 core requirements)
- **Evidence:** `app.js` overdue query & `views/dashboard.ejs`; documented in `README.md` under *Known Limitations*.
- **Assigned:** R. Aguirre (Database/Docs)
- **Status:** Deferred
- **Retest:** N/A (Deferred — external SMTP credentials and job scheduler are out of scope for the semester showcase; document in README Known Issues).

---

### DEF-007 — `validatePurpose()` accepts distinct-character keyboard mash (`"asdfgh"`)

- **Found by:** J. P. Elevado (Round 2 live manual verification)
- **Test case:** `TC-11`
- **Build commit:** `d6f4903`
- **Environment:** Node.js v24.20.0, Express 5.3.0, SQLite (`better-sqlite3` 13.0.3), isolated temp DB
- **Steps to Reproduce:**
  1. Sign in as `borrower1` (`role: borrower`) and open `/dashboard`.
  2. Submit `POST /request-borrow/2` for `"Dell Latitude 5440"` with valid future `due_date`, `quantity=1`, valid `_csrf`, and `purpose="asdfgh"`.
  3. Observe the redirect response and flash message.
- **Actual:** `validatePurpose()` in `routes/requests.js` rejects repeated characters (`"zzzzzzz"`), numbers-only (`"12345678"`), and short strings (`"Demo"`), **but accepts `"asdfgh"`** (HTTP `302` redirect with `"Borrowing request for 1x \"Dell Latitude 5440\" submitted for approval."`) because it contains 6 distinct letters and no 5-in-a-row repeated character.
- **Expected:** Keyboard-mash gibberish such as `"asdfgh"` should be rejected with HTTP `302` redirecting to `/dashboard?error=...` prompting the borrower for a clear, meaningful purpose.
- **Severity:** Minor
- **Priority:** P3
- **Traces to:** `FR-05` (Borrow request purpose validation)
- **Evidence:** [TC-11-gibberish-purpose.txt](../evidence/TC-11-gibberish-purpose.txt)
- **Assigned:** J. P. Elevado (Backend/Security)
- **Status:** Fixed
- **Retest:** Pass (retest) — fixed in `lib/validation.js` via PR #9 (`hasKeyboardRowMash()` keyboard-row check; merge commit `a63d431`). Verified by Vitest unit and route tests (`tests/validation.test.js`, `tests/routes.test.js`, logged in `docs/testing/test-run.txt`), rejecting `"asdfgh"` and similar keyboard-mash strings while preserving legitimate course codes (e.g., `"CS301 demo"`).
