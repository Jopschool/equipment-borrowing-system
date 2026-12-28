# Round 2 Counterpart Critique Draft — Group 6 (BorrowBuddy / CCS OrgHub)

> **Document Scope:** Final Laboratory 1.4 — Round 2 Critique Draft  
> **Counterpart Project:** Group 6 — BorrowBuddy / CCS OrgHub (`https://github.com/John0019-ctrlC/equipment-borrowing-system.git`)  
> **Evidence Sources:**
> 1. Read-only Lab 15 static source-code inspection of commit `3fa5c2e` recorded in [../testing/inspection-report.md](../testing/inspection-report.md) (`2026-12-27`, recommendation: **Accept after fixes**).
> 2. Round 2 demo walkthrough observations (unconfirmed video timestamps explicitly marked `[verify timestamp]`).
>
> **Tone & Safety Note:** All findings evaluate the system, code, and demonstrated workflows only — zero personal, mocking, or gendered remarks. All secrets, passwords, temporary passwords, and bcrypt hashes are strictly `[REDACTED]`. No files were modified in the counterpart repository.  
> **Honesty Note:** Findings cited from commit `3fa5c2e` are **static-inspection verified** rather than live-URL exploited unless explicitly noted as a live demo observation. Check whether commits were pushed after `3fa5c2e` before finalizing for presentation.

---

## Summary Assessment

| Dimension | Standing | Key Finding IDs |
| --- | --- | --- |
| Security & Access Control | Needs fixes | `R2-01` (Critical), `R2-02`–`R2-04`, `R2-07`, `R2-08`, `R2-10`, `R2-11` |
| Data Integrity & Validation | Needs fixes | `R2-05`, `R2-06`, `R2-12`, `R2-13` |
| Verification & Traceability | Needs fixes | `R2-09`, `R2-14` |
| Architecture & Maintainability | Minor improvements | `R2-15` |
| Core Workflow Demo Completeness | Unverified | `R2-16` |

### System Strengths (Observed Positively)
- Parameterized SQL queries (`?` placeholders) are used consistently in `data/db.js` and `scripts/db-check.js`; no string-concatenated user input was found in SQL queries.
- Clean separation across `routes/`, `services/`, and `data/` layers.
- Generic 404/500 error pages are present, and core borrower concepts (self-signup, equipment categories, quantity, borrow/return dates) are represented.

---

## Re-Check of Round 1 Critique Items

> **Status note:** A formal copy of Group 6's Round 1 critique sheet is not committed in this repository, and the live deployed URL has not yet been re-attacked post-commit `3fa5c2e`. Items below record what is currently confirmed in static inspection (`3fa5c2e`) and the Round 2 walkthrough — update each row after verifying the latest deployed build.

| Round 1 Area / Item | Current Re-Check Status | Evidence Basis |
| --- | --- | --- |
| CSRF protection on state-changing POST forms | **Not fixed** as of `3fa5c2e` (0 `csrf` matches) | Static inspection `F-01`; live URL re-check pending |
| Hardcoded / exposed credentials & secrets | **Not fixed** as of `3fa5c2e` (fallback secrets + login/SQL demo creds `[REDACTED]`) | Static inspection `F-02`, `F-03`, `F-08`, `F-12`; live demo `[verify timestamp]` |
| Session hardening & auth rate limiting | **Not fixed** as of `3fa5c2e` (no session regeneration, missing cookie flags, 0 `rateLimit` matches) | Static inspection `F-04`, `F-05`; live URL re-check pending |
| Inline confirm handlers / strict CSP | **Not fixed** as of `3fa5c2e` (9 inline `onsubmit="return confirm(...)"` handlers) | Static inspection `F-17`; live demo `[verify timestamp]` |
| Return flow & populated history records | **Unverified** — return flow not demonstrated and records appeared empty | Demo walkthrough `[verify timestamp]`; live URL re-check pending |
| Automated testing & requirement traceability | **Not fixed** as of `3fa5c2e` (0 test files, no `npm test` script) | Static inspection `F-13`, `F-16` |
| Parameterized SQL queries | **Pass** as of `3fa5c2e` (no string concatenation found) | Static inspection Scan 1 |

---

## Findings (Exact Handout Format)

### Finding R2-01 — Missing CSRF protection on state-changing POST forms (`F-01`)
- **Steps:**
  1. Inspect `app.js:17-24` in commit `3fa5c2e` and search all `.js`/`.ejs` files for `csrf`.
  2. Inspect state-changing `POST` forms across `Views/*.ejs`.
  3. *(Pending live-URL check)* Save a logged-in `POST` form locally, omit any CSRF token, point `action` at the live URL, and submit while authenticated.
- **Result:** Static scan returned **0 matches** for `csrf` across all `.js` and `.ejs` files; `POST` forms submit without a CSRF token, relying solely on the session cookie. *(Evidence basis: Static inspection of `3fa5c2e`; live-URL reproduction pending.)*
- **Violates:** OWASP CSRF Prevention; Week 12 checklist item 3; Lab 15 checklist item 4 (Role & ownership checks).
- **Severity:** **Critical**
- **Recommend:** Add per-session synchronizer-token CSRF middleware (validated with `crypto.timingSafeEqual`) on every state-changing `POST`/`PUT`/`PATCH`/`DELETE` route and include hidden `_csrf` inputs in all forms.

### Finding R2-02 — Hardcoded fallback secrets for `SESSION_SECRET` and `QR_SECRET` (`F-02`, `F-03`)
- **Steps:**
  1. Inspect `app.js:19` and `services/qr.js:5` in commit `3fa5c2e`.
  2. Trace behavior when `SESSION_SECRET` or `QR_SECRET` environment variables are unset.
- **Result:** `app.js:19` falls back to `process.env.SESSION_SECRET || '[REDACTED]'` and `services/qr.js:5` falls back to `process.env.QR_SECRET || '[REDACTED]'` (also present in commit `ff0928a` and `HEAD`).
- **Violates:** OWASP Cryptographic Failures / Secret Management; Lab 15 checklist item 6 (No secrets in source or history).
- **Severity:** **Major**
- **Recommend:** Remove hardcoded literal fallbacks and fail fast at startup (exit non-zero) whenever `SESSION_SECRET` (min 32 chars) or `QR_SECRET` is missing. Rotate any previously committed values.

### Finding R2-03 — No session ID regeneration on login and incomplete cookie flags (`F-04`)
- **Steps:**
  1. Inspect `routes/auth.js:13-21` in commit `3fa5c2e` for `req.session.regenerate`.
  2. Inspect `app.js:22` session cookie configuration.
- **Result:** `routes/auth.js:19` assigns `req.session.userId = user.id;` without regenerating the session ID. `app.js:22` configures `cookie: { maxAge: 1000 * 60 * 60 * 8 }` without explicit `httpOnly`, `sameSite`, or `secure` attributes.
- **Violates:** OWASP Session Management (session fixation prevention & cookie hardening); Lab 15 checklist item 4.
- **Severity:** **Major**
- **Recommend:** Call `req.session.regenerate()` before assigning `userId` on login/signup, and set explicit `httpOnly: true`, `sameSite: 'lax'`, and `secure: true` (in production with `trust proxy`) on the session cookie.

### Finding R2-04 — Missing rate limiting on login and signup endpoints (`F-05`)
- **Steps:**
  1. Inspect `routes/auth.js:13-21` (`POST /login`) and `routes/auth.js:28-59` (`POST /signup`) in commit `3fa5c2e`.
  2. Search the repository for `rateLimit`.
- **Result:** Security scan returned **0 matches** for `rateLimit` across the repository; authentication and registration routes accept unlimited repeated requests.
- **Violates:** OWASP Brute-Force / Credential-Stuffing Prevention; Lab 15 checklist item 4.
- **Severity:** **Major**
- **Recommend:** Apply `express-rate-limit` (or equivalent) to `POST /login` and `POST /signup` with clear 429 feedback when thresholds are exceeded.

### Finding R2-05 — Silent asynchronous DB write failures after cache mutation (`F-06`)
- **Steps:**
  1. Inspect `data/db.js:110-115` in commit `3fa5c2e`.
  2. Trace a route handler performing a DB write when the underlying MySQL query throws an error.
- **Result:** Writes are queued asynchronously via `enqueue()` *after* mutating an in-memory cache; route handlers redirect with success flashes before the MySQL query completes, and errors are caught only to increment `writeErrors` and log to console.
- **Violates:** Data integrity & safe error handling; Lab 15 checklist item 5 (Safe error handling).
- **Severity:** **Major**
- **Recommend:** `await` database writes before mutating state/redirecting with a success message, and return a clear user-facing error (and HTTP 5xx/4xx) if persistence fails.

### Finding R2-06 — Unvalidated borrowing dates allow `NaN` duration-check bypass (`F-07`)
- **Steps:**
  1. Inspect `routes/borrowing.js:56-59` in commit `3fa5c2e`.
  2. Trace passing non-calendar strings (e.g., invalid `YYYY-MM-DD` values) or past dates as `dateNeeded` / `returnDate`.
- **Result:** Dates are compared lexicographically (`req.body.returnDate < req.body.dateNeeded`) without validating calendar date format or rejecting past dates. Invalid strings yield `NaN` in `(new Date(returnDate) - new Date(dateNeeded)) / 86400000`, so `days > item.maxDays` evaluates to `false` and bypasses the duration check.
- **Violates:** Input validation / business-rule integrity; Lab 15 checklist item 3 (Server-side validation).
- **Severity:** **Major**
- **Recommend:** Parse and strictly validate `YYYY-MM-DD` calendar dates (rejecting impossible dates like `2027-02-30` and past dates) on the server before checking `returnDate >= dateNeeded` and `days <= item.maxDays`.

### Finding R2-07 — Unrestricted officer role assignment and hardcoded temporary password flash (`F-08`)
- **Steps:**
  1. Inspect `routes/members.js:27-49` (`POST /members`) in commit `3fa5c2e`.
  2. Trace an `officer` submitting `role='adviser'` or `role='officer'`.
- **Result:** Handler checks only `ROLES.includes(req.body.role)` (allowing an `officer` to assign peer or adviser roles), hashes a hardcoded temporary password (`[REDACTED]`), and displays that plaintext temporary password in a flash message.
- **Violates:** Least-privilege authorization / OWASP Broken Access Control & Secret Handling; Lab 15 checklist items 4 & 6.
- **Severity:** **Major**
- **Recommend:** Enforce an explicit allowed-role hierarchy server-side (only advisers/admins may assign `officer`/`adviser`), generate unique random one-time passwords (or invite tokens), and avoid hardcoding or flashing reusable passwords.

### Finding R2-08 — Unescaped EJS output fallback on announcement detail page (`F-09`)
- **Steps:**
  1. Inspect `Views/announcement-detail.ejs:6` in commit `3fa5c2e`.
  2. Trace rendering an announcement where `contentHtml` is falsy/omitted and `message` contains HTML or `<script>`.
- **Result:** Template uses `<%- announcement.contentHtml || announcement.message %>`, exposing a raw unescaped HTML fallback sink for `announcement.message`.
- **Violates:** OWASP XSS Prevention (contextual output escaping); Lab 15 checklist item 2 (Escaped output).
- **Severity:** **Major**
- **Recommend:** Use escaped `<%= announcement.message %>` by default, or sanitize generated HTML with a strict allowlist (e.g., DOMPurify/sanitize-html) before using `<%- ... %>` and never fall back to raw unsanitized text.

### Finding R2-09 — No automated test suite or `npm test` script (`F-13`)
- **Steps:**
  1. Search commit `3fa5c2e` recursively for `*test*` and `*spec*`.
  2. Inspect `package.json:6-10` scripts.
- **Result:** **0** automated test files exist, and `package.json` defines only `start`, `dev`, and `db:check` (no `test` script).
- **Violates:** Verification & regression-safety standard; Lab 15 checklist item 9 (Code tested).
- **Severity:** **Major**
- **Recommend:** Add automated unit and route tests covering date validation, stock math, role/ownership checks, and CSRF rejection, wired to `"test"` in `package.json`.

### Finding R2-10 — Demo credentials displayed on login view and hashes committed in SQL dump (`F-12`)
- **Steps:**
  1. Inspect `Views/login.ejs:25`, `data/seed.js:17-26`, `README.md:33-36`, and `database/01_equipment_borrowing_system_db.sql:109-111` in commit `3fa5c2e` (also observed in demo walkthrough `[verify timestamp]`).
- **Result:** Hardcoded demo password (`[REDACTED]`) appears in seed logic, login UI, README, and git history (`804a4ea`, `0c73023`, `fe713fb`), and bcrypt hashes (`[REDACTED]`) for two seeded accounts are committed in the SQL dump (`62b98ec`).
- **Violates:** Secret/credential hygiene; Lab 15 checklist item 6.
- **Severity:** **Minor**
- **Recommend:** Remove credentials from `Views/login.ejs`, `README.md`, and `data/seed.js` (read seed passwords from env vars), remove committed user hashes from the SQL dump, and rotate any reused passwords.

### Finding R2-11 — Inline `onsubmit` confirm handlers across 9 templates prevent strict CSP (`F-17`)
- **Steps:**
  1. Run regex scan `\son[a-z]+\s*=` across `Views/*.ejs` in commit `3fa5c2e` (e.g., `Views/inventory.ejs:70`, `Views/announcement-detail.ejs:13`, `Views/members.ejs:53`).
  2. Observe delete confirmation flow in demo walkthrough `[verify timestamp]`.
- **Result:** 9 forms use inline `onsubmit="return confirm(...)"` JavaScript handlers, preventing a strict `script-src` CSP without `'unsafe-inline'`.
- **Violates:** Defense-in-depth CSP hardening & accessible delete confirmation UX; Lab 15 checklist items 2 & 7.
- **Severity:** **Minor**
- **Recommend:** Replace inline `onsubmit` handlers with an external-JS confirmation modal and serve a strict `Content-Security-Policy` header excluding `'unsafe-inline'` from `script-src`.

### Finding R2-12 — CSV serializer does not neutralize spreadsheet formula prefixes (`F-10`)
- **Steps:**
  1. Inspect `services/csv.js:1-9` in commit `3fa5c2e`.
  2. Trace exporting a field starting with `=`, `+`, `-`, or `@`.
- **Result:** `esc()` quotes commas/quotes/newlines (`/[",\n]/`) but does not neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`).
- **Violates:** OWASP CSV / Formula Injection Prevention; Lab 15 checklist item 3.
- **Severity:** **Minor**
- **Recommend:** Prefix CSV cell values beginning with `=`, `+`, `-`, `@`, tab, or CR with a leading single quote (`'`) before RFC-4180 quoting.

### Finding R2-13 — Incomplete type/boundary validation on signup password/email and equipment stock (`F-11`)
- **Steps:**
  1. Inspect `routes/auth.js:41` and `routes/equipment.js:84-90` in commit `3fa5c2e`.
- **Result:** Signup checks `form.password.length < 8` without checking `typeof form.password === 'string'` or validating email format. Equipment update rejects `total < 0` only, allowing `total === 0` and non-integer numbers (`Number.isFinite(total)` without `Number.isInteger`).
- **Violates:** Defensive server-side validation; Lab 15 checklist item 3.
- **Severity:** **Minor**
- **Recommend:** Verify `typeof password === 'string'`, validate email syntax server-side, and enforce `Number.isInteger(total) && total >= 1` (or explicit retirement status for zero-stock items).

### Finding R2-14 — Requirement comments lack traceability to executed tests (`F-16`)
- **Steps:**
  1. Inspect header comments in `routes/attendance.js:1`, `routes/announcements.js:1`, `routes/reports.js:1`, and `routes/approvals.js:1` in commit `3fa5c2e`.
- **Result:** Comments reference requirement IDs (`FR-01`–`FR-06`, `IR-01`, `IR-04`, `IR-05`, `NFR-03`, `Use Case 1/2`), but zero linked test cases or automated tests trace those IDs to executed results.
- **Violates:** Lab 15 checklist item 10 (Requirement-to-code-to-test traceability).
- **Severity:** **Minor**
- **Recommend:** Add a concise traceability table mapping each cited requirement ID to test case IDs, automated tests, and latest pass/fail results.

### Finding R2-15 — Mixed responsibilities, missing `app` export, and minor dead code (`F-14`, `F-15`)
- **Steps:**
  1. Inspect `routes/announcements.js:1-297`, `routes/borrowing.js:12,85-128`, `app.js:45-64`, `services/borrowing.js:16,34`, and `package.json:5` in commit `3fa5c2e`.
- **Result:** `routes/announcements.js` mixes markdown conversion, filtering, CRUD, and auth (297 lines); `app.js` couples setup, seeding, and `app.listen()` without exporting `app`; `status2` is non-descriptive; `package.json` `"main"` references missing `index.js`; and `availableFor()` is unused.
- **Violates:** Lab 15 checklist items 7 & 8 (Clear names / no dead code; concise single-purpose functions).
- **Severity:** **Minor** (`F-14`) / **Trivial** (`F-15`)
- **Recommend:** Export `app` separately from server startup (to enable Supertest integration testing), extract markdown/date helpers, rename `status2`, point `"main"` to `app.js`, and remove unused exports.

### Finding R2-16 — Return workflow and populated records unverified in demo walkthrough
- **Steps:**
  1. Review the Round 2 demo walkthrough covering request submission, approval, item return, and records/history views `[verify timestamp]`.
  2. Confirm whether return completion restores available stock and records completed loans in history.
- **Result:** Request and approval flows were shown, but the **return workflow was not demonstrated** and **records/history views appeared empty** `[verify timestamp]`. MySQL local setup / AnyDesk reliance also made clean-clone reproducibility difficult to confirm without a live HTTPS URL.
- **Violates:** End-to-end functional completeness & deployment readiness (Lab 1.4 Sprint Review / Live Demo criteria).
- **Severity:** **Major** *(demo-readiness / unverified core flow — re-check on live build)*
- **Recommend:** Seed sample completed and active loans and demonstrate the full lifecycle (request → approve → active loan → return → stock restored → visible history/report record) on a self-contained deployed HTTPS URL (or verified clean-clone setup).

---

## Open Verification Items Before Presentation

- [ ] Replace every `[verify timestamp]` placeholder with confirmed video timestamps (or remove timestamp references if citing static inspection only).
- [ ] Run the 30-minute live-URL attack checklist (IDOR ID editing, stripped-CSRF POST, over-long input, `<script>` payloads, SQLi login string, privileged URLs as ordinary user) if Group 6 provides a live HTTPS URL.
- [ ] Re-check Group 6's repository for commits pushed after `3fa5c2e` and update re-check statuses fairly.
- [ ] Keep all secret/password/hash values strictly `[REDACTED]`.
