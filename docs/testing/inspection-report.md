# Source Code Inspection Report — Counterpart Repository (Lab 15)

| Field | Value |
| --- | --- |
| **Repository inspected** | `https://github.com/John0019-ctrlC/equipment-borrowing-system.git` (cloned read-only outside our repo at `D:\Projects\_inspect_g6`) |
| **Commit hash** | `3fa5c2e` (`Merge pull request #8 from John0019-ctrlC/feature/complete-ui`) |
| **Modules inspected** | `app.js`, `package.json`, `.env.example`, `data/db.js`, `data/seed.js`, `database/01_equipment_borrowing_system_db.sql`, `middleware/auth.js`, `routes/auth.js`, `routes/borrowing.js`, `routes/equipment.js`, `routes/members.js`, `routes/announcements.js`, `routes/reports.js`, `routes/approvals.js`, `routes/attendance.js`, `services/validate.js`, `services/borrowing.js`, `services/csv.js`, `services/qr.js`, `Views/*.ejs` |
| **Date** | 2026-12-27 |
| **Duration** | ~20 minutes |
| **Roles** | Inspector / Reviewer: J. P. Elevado (automated static scans + line-by-line review; no files modified in counterpart repository) |

---

## Automated Scan Summary

| Scan | Command / Pattern | Result Summary |
| --- | --- | --- |
| SQL query calls | `Select-String -Pattern '(\.query\(|db\.query\(|pool\.query\()'` | 5 matches in `data/db.js` and `scripts/db-check.js`; values use `?` placeholders and identifiers come from internal `schema.js` wrapped in backticks. |
| Unescaped EJS output | `Select-String -Path Views/*.ejs -Pattern '<%-'` | 2 data sinks: `Views/announcement-detail.ejs:6` (`<%- announcement.contentHtml \|\| announcement.message %>`) and `Views/catalog.ejs:181` (JSON script with `<` escaped to `\u003c`); remaining matches are `include('partials/head\|foot')`. |
| Dangerous JS sinks | `Select-String -Pattern '(innerHTML\|outerHTML\|document\.write\|\beval\(\|new Function\|child_process)'` | 0 matches across `.js` and `.ejs` files (excluding `node_modules`). |
| Inline event handlers | `Select-String -Path Views/*.ejs -Pattern '\son[a-z]+\s*='` | 9 inline `onsubmit="return confirm(...)"` handlers across `Views/*.ejs`. |
| Security middleware | `Select-String -Pattern 'csrf\|helmet\|rateLimit\|httpOnly\|sameSite\|secure:'` | 0 matches across `.js` and `.ejs` files. |
| Git history secret scan | `git log -p -G"(password\|secret\|api[_-]?key)" -- . ':!package-lock.json'` | Hardcoded fallback secrets (`app.js:19`, `services/qr.js:5`), hardcoded temp password (`routes/members.js:45`), seeded demo credentials (`data/seed.js:17`, `Views/login.ejs:25`, `README.md:33-36`), and bcrypt hashes in `database/01_equipment_borrowing_system_db.sql:109-111`. Actual secret/password/hash values are redacted below. `.env` is not tracked in git. |
| Automated tests | `Get-ChildItem -Recurse -Include *test*,*spec*` | 0 test files found; `package.json` defines no `test` script. |

---

## Lab 15 Checklist Coverage

1. **Parameterized SQL** — Pass (no string-concatenated user input in SQL; see Scan 1).
2. **Escaped output (`<%= %>` vs `<%- %>`)** — Finding `F-09`.
3. **Server-side validation** — Findings `F-07`, `F-10`, `F-11`.
4. **Role & ownership checks** — Findings `F-01`, `F-04`, `F-05`, `F-08`.
5. **Safe error handling** — Finding `F-06`.
6. **No secrets in source or history** — Findings `F-02`, `F-03`, `F-08`, `F-12`.
7. **Clear names / no dead code** — Findings `F-15`, `F-17`.
8. **Concise single-purpose functions** — Finding `F-14`.
9. **AI-generated / production code tested** — Finding `F-13`.
10. **Requirement-to-code-to-test traceability** — Finding `F-16`.

---

## Findings Table

| Finding | Location (file:line) | Checklist item | Severity | Description | Evidence |
| --- | --- | --- | --- | --- | --- |
| F-01 | `app.js:17-24` | 4. Role & ownership checks | Critical | No CSRF protection middleware is configured anywhere in the application; state-changing `POST` routes rely solely on the session cookie. | Security scan for `csrf` returned 0 matches across all `.js` and `.ejs` files; forms submit `POST` requests without a CSRF token. |
| F-02 | `app.js:19` | 6. No secrets in source or history | Major | Express session configuration falls back to a hardcoded string literal when `SESSION_SECRET` is unset (present in commit `ff0928a` and `HEAD`). | `secret: process.env.SESSION_SECRET \|\| '[REDACTED]'` |
| F-03 | `services/qr.js:5` | 6. No secrets in source or history | Major | QR token HMAC signing falls back to a hardcoded string literal when `QR_SECRET` is unset (present in commit `ff0928a` and `HEAD`). | `const SECRET = process.env.QR_SECRET \|\| '[REDACTED]';` |
| F-04 | `routes/auth.js:13-21`, `app.js:22` | 4. Role & ownership checks | Major | Login assigns `req.session.userId = user.id` without regenerating the session ID, and session cookie configuration omits explicit `httpOnly`, `sameSite`, and `secure` attributes. | `routes/auth.js:19`: `req.session.userId = user.id;` / `app.js:22`: `cookie: { maxAge: 1000 * 60 * 60 * 8 },` |
| F-05 | `routes/auth.js:13-21`, `routes/auth.js:28-59` | 4. Role & ownership checks | Major | Authentication and registration routes (`POST /login`, `POST /signup`) have no rate-limiting middleware configured. | Security scan for `rateLimit` returned 0 matches across the repository. |
| F-06 | `data/db.js:110-115` | 5. Safe error handling | Major | Database writes are queued asynchronously via `enqueue()` after mutating the in-memory cache; route handlers redirect with success messages before the MySQL query completes, and query failures are caught, logged, and only increment `writeErrors`. | `.catch((err) => { writeErrors++; console.error('[db] WRITE FAILED:', err.message, ...); });` |
| F-07 | `routes/borrowing.js:56-59` | 3. Server-side validation | Major | `dateNeeded` and `returnDate` are compared lexicographically without validating calendar date format (`YYYY-MM-DD`) or rejecting past dates; invalid date strings produce `NaN` in `days > item.maxDays`, bypassing the duration check. | `if (req.body.returnDate < req.body.dateNeeded)` and `const days = (new Date(req.body.returnDate) - new Date(req.body.dateNeeded)) / 86400000;` |
| F-08 | `routes/members.js:27-49` | 4. Role & ownership checks; 6. No secrets in source or history | Major | `POST /members` lets an `officer` assign any role in `['member', 'officer', 'adviser']` (including peers or advisers), assigns a hardcoded temporary password, and displays that plaintext password in a flash message. | `role: ROLES.includes(req.body.role) ? req.body.role : 'member'`, `bcrypt.hashSync('[REDACTED]', 10)`, `req.flash('success', 'Member added. Temporary password: [REDACTED]');` |
| F-09 | `Views/announcement-detail.ejs:6` | 2. Escaped output | Major | Template renders `<%- announcement.contentHtml \|\| announcement.message %>` using unescaped EJS output, exposing a raw HTML fallback path (`announcement.message`) if the route ever omits `contentHtml`. | `<div class="announcement-detail__message"><%- announcement.contentHtml \|\| announcement.message %></div>` |
| F-10 | `services/csv.js:1-9` | 3. Server-side validation | Minor | CSV serializer `esc()` quotes values containing commas, quotes, or newlines but does not neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`). | `return /[",\n]/.test(s) ? \`"${s.replace(/"/g, '""')}"\` : s;` |
| F-11 | `routes/auth.js:41`, `routes/equipment.js:84-90` | 3. Server-side validation | Minor | Signup checks `form.password.length < 8` without checking `typeof form.password === 'string'` or email format; equipment update accepts `total === 0` (`total < 0`) and non-integer values (`Number.isFinite(total)` without `Number.isInteger`). | `routes/auth.js:41`: `if (form.password.length < 8)` / `routes/equipment.js:87`: `if (!item \|\| !Number.isFinite(total) \|\| total < 0 ...)` |
| F-12 | `data/seed.js:17-26`, `Views/login.ejs:25`, `README.md:33-36`, `database/01_equipment_borrowing_system_db.sql:109-111` | 6. No secrets in source or history | Minor | Hardcoded demo account password appears in seed logic, login view, documentation, and git history (`804a4ea`, `0c73023`, `fe713fb`), and bcrypt password hashes for two seeded accounts are committed in the SQL dump (`62b98ec`). Values redacted. | `data/seed.js:17`: `const pw = bcrypt.hashSync('[REDACTED]', 10);` / `Views/login.ejs:25`: `Password: <code>[REDACTED]</code>` / SQL dump lines 110-111 contain `[REDACTED]` bcrypt hashes. |
| F-13 | `package.json:6-10` | 9. AI-generated / production code tested | Major | Repository contains zero automated unit or route test files and no `test` npm script. | File scan for `*test*` / `*spec*` returned 0 results; scripts list only `start`, `dev`, and `db:check`. |
| F-14 | `routes/announcements.js:1-297`, `routes/borrowing.js:85-128`, `app.js:45-64` | 8. Concise single-purpose functions | Minor | Several files mix multiple concerns: `routes/announcements.js` combines markdown-to-HTML conversion (`formatAnnouncementMessage`, 58 lines), filtering, CRUD, and auth in 297 lines; `routes/borrowing.js` duplicates local date-key formatting inside one 43-line handler; `app.js` couples Express setup with DB loading, seeding, and `app.listen()`. | Line counts: `routes/announcements.js` 297 lines, `routes/borrowing.js` 173 lines, `app.js` 64 lines (does not export `app`). |
| F-15 | `routes/borrowing.js:12`, `package.json:5`, `services/borrowing.js:16` | 7. Clear names / no dead code | Trivial | Non-descriptive field name `status2` is used for display status; `package.json` `"main"` points to nonexistent `index.js`; `availableFor()` is exported from `services/borrowing.js` but unused across routes/views. | `routes/borrowing.js:12`: `status2: displayStatus(b)` / `package.json:5`: `"main": "index.js"` / `availableFor` appears only at definition and export in `services/borrowing.js:16,34`. |
| F-16 | `routes/attendance.js:1`, `routes/announcements.js:1`, `routes/reports.js:1`, `routes/approvals.js:1` | 10. Requirement-to-code-to-test traceability | Minor | Header comments cite requirements (`FR-01`..`FR-06`, `IR-01`, `IR-04`, `IR-05`, `NFR-03`, `Use Case 1/2`), but there are no linked test cases or automated test files tracing those requirements to executed checks. | `routes/attendance.js:1`: `// FR-01 ... FR-02 ...` with 0 test files in repo. |
| F-17 | `Views/*.ejs` (9 files, e.g., `Views/inventory.ejs:70`, `Views/announcement-detail.ejs:13`, `Views/members.ejs:53`) | 7. Clear names / no dead code; 2. Escaped output | Minor | Nine forms use inline JavaScript `onsubmit="return confirm(...)"` event handlers inside EJS templates, preventing a strict `script-src` policy without `'unsafe-inline'`. | `Views/inventory.ejs:70`: `onsubmit="return confirm('Delete this item?')"` (8 similar occurrences across `Views/`). |

---

## Summary Counts

| Severity | Count |
| --- | --- |
| **Critical** | 1 |
| **Major** | 9 |
| **Minor** | 6 |
| **Trivial** | 1 |
| **Total** | **17** |

---

## Recommendation

**Accept after fixes**

The counterpart repository has solid parameterized SQL usage, clean separation of routes/services/data layers, generic 404/500 error pages, and good role-guard intent on admin/officer endpoints. However, the missing CSRF middleware (`F-01`), hardcoded secret fallbacks (`F-02`, `F-03`), session hardening gaps (`F-04`, `F-05`), swallowed async write errors (`F-06`), unvalidated borrowing dates (`F-07`), officer role-assignment scope (`F-08`), unescaped fallback EJS sink (`F-09`), and complete absence of automated tests (`F-13`) should be addressed before acceptance.
