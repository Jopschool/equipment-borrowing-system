# Turnover & Handover Guide — Equipment Borrowing System

This guide gives the next maintainer everything needed to operate, secure, debug, back up, and continue improving the Equipment Borrowing System. **No real secrets, emails, or passwords are stored here.**

---

## 1. Accounts

| Role / Service | Where It Lives | How Access Is Managed | Recovery / Notes |
| --- | --- | --- | --- |
| **GitHub Repository** | `https://github.com/<ORG>/equipment-borrowing-system` | Repository owner adds maintainers as collaborators | Transfer ownership / branch protection in **Settings → Collaborators & teams**. |
| **Hosting Platform** | Render Free Tier, Singapore region (https://equipment-borrowing-system-nb7a.onrender.com) | Team / service project dashboard | Invite next maintainer to the project team; remove departing members after handover. |
| **App Administrator (`admin`)** | SQLite `users` table (`role = 'admin'`) | Seeded via `npm run seed:admin` or `npm run create:user` using env vars | Share initial credentials via a password manager only—never via Git or chat. |
| **App Custodian (`custodian`)** | SQLite `users` table (`role = 'custodian'`) | Created via `NEW_ROLE=custodian npm run create:user` | Can manage inventory, approve/reject/return loans, and export history CSV. |
| **Student Borrower (`borrower`)** | SQLite `users` table (`role = 'borrower'`) | Self-service via `GET/POST /register` (hardcoded server-side role) | No CLI action required for normal student onboarding. |
| **Demo Dataset (optional)** | Local/staging DB only | `npm run prep:demo` (requires `DEMO_ADMIN_PASSWORD`, `DEMO_CUSTODIAN_PASSWORD`, `DEMO_STUDENT_PASSWORD`) | Never run `prep:demo` against production—it clears `users`, `equipment`, `requests`, and `sessions`. |

---

## 2. Secrets & Rotation

All secret values live **only** in the host's environment-variable settings (or a local gitignored `.env`).

| Secret / Variable | Purpose | Rotation Steps |
| --- | --- | --- |
| `SESSION_SECRET` | Signs `express-session` `sid` cookies (min 32 chars; recommended 48-byte hex) | 1. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. 2. Update `SESSION_SECRET` in the host dashboard. 3. Restart the service. *(Existing sessions are invalidated and users sign in again.)* |
| `ADMIN_PASSWORD` / `NEW_PASSWORD` | Initial password used once by CLI seed scripts | Remove from shell/host env vars after seeding. To reset an existing user password, update `users.password_hash` using a fresh `bcrypt` (cost 12) hash and delete old session rows. |
| `DEMO_*_PASSWORD` | Required only when running `npm run prep:demo` locally | Pass per-command or store temporarily in a local gitignored `.env`. |

> **CRITICAL — Git History Incident (`5382fb5`):**  
> Our redacted pre-deployment scan ([audit.txt](audit.txt)) confirmed that commit `5382fb5` added `.env` containing a non-placeholder `SESSION_SECRET` and `ADMIN_PASSWORD`. Although `.env` was untracked in `d6f4903`, it remains in Git history. Treat those old values as **compromised**, rotate them everywhere, and follow the `git filter-repo` procedure in `docs/deployment/audit.txt` after notifying the entire group.

---

## 3. "When It Fails" Triage Order

Follow these checks in order before making code changes:

1. **Check health endpoint:** Run `curl -i https://equipment-borrowing-system-nb7a.onrender.com/health`.
   - `200 {"status":"ok"}` → Process is alive; jump to Step 4.
   - Timeout / `502` / `503` → Process crashed or is waking from Render Free's 15-min inactivity spin-down (~50s); wait and retry once before Step 2.
2. **Read live host logs:** Check the **Logs** tab on Render for startup failures:
   - `SESSION_SECRET must be set (32+ chars)` → Missing/short `SESSION_SECRET` env var.
   - `EACCES` / `SQLITE_CANTOPEN` → Persistent disk not mounted or `DB_PATH` directory lacks write permission.
   - `Error: Cannot find module ...` → Build command missed `npm ci --omit=dev` or `npm install`.
3. **Verify environment variables & disk mount:** Confirm `NODE_ENV=production`, `SESSION_SECRET` (length ≥ 32), `DB_PATH` pointing inside the mounted persistent volume (or note that Render Free uses an ephemeral disk), and `PORT` left to the host.
4. **Check cookies / login loops:** Inspect `GET https://equipment-borrowing-system-nb7a.onrender.com/login` response headers. Ensure `X-Forwarded-Proto: https` reaches Express (`app.set('trust proxy', 1)` runs when `NODE_ENV === 'production'`) and `Set-Cookie` contains `HttpOnly; Secure; SameSite=Lax`.
5. **Check sessions table:** If logins do not survive restarts, confirm `DB_PATH` is on persistent storage (not ephemeral container disk) and run `SELECT COUNT(*) FROM sessions;` against the DB file.
6. **Check rate limits / CSRF:** Repeated failed logins trigger HTTP `429` for 15 minutes (`express-rate-limit`). Stale open tabs trigger HTTP `403` CSRF errors—reload the page and retry.
7. **Roll back if a recent deploy introduced a regression:** Re-deploy `<PREVIOUS_GOOD_DEPLOY_ID_OR_SHA>` from the Render dashboard and re-verify `GET https://equipment-borrowing-system-nb7a.onrender.com/health`.

---

## 4. Backups & Restore

SQLite runs in **WAL (Write-Ahead Logging)** mode (`equipment.db`, `equipment.db-wal`, `equipment.db-shm`). Do **not** raw-copy only `equipment.db` while the app is writing.

- **Create a safe online backup:**
  ```bash
  sqlite3 "$DB_PATH" ".backup backup-$(date +%F).db"
  ```
  *(Or using Node.js `better-sqlite3`: `db.backup('backup.db')`.)*
- **Recommended schedule:** Take a backup before every schema change or major deploy, and weekly during active semester borrowing. Store backups off-host in an encrypted, access-controlled folder (never in Git).
- **Restore from backup:**
  1. Stop the Node.js web service so no process holds the DB open.
  2. Rename the broken DB files aside (keep them for inspection):
     `mv "$DB_PATH" "$DB_PATH.broken"`, and remove stale `"-wal"` / `"-shm"` files.
  3. Copy the verified backup into `$DB_PATH`.
  4. Verify integrity: `sqlite3 "$DB_PATH" "PRAGMA integrity_check;"` (must return `ok`).
  5. Restart the service and confirm `GET /health` returns `200 {"status":"ok"}`.
  6. Test restoring into a temp file at least once per semester before relying on backups.

---

## 5. Known Issues

All open deferred defects (`H-03`, `H-09`, `H-15`, `DEF-005`, `DEF-006`) are documented under **Section 10 — Known Issues** in [../../README.md](../../README.md#10-known-issues).  
Full defect history and triage rationale:
- [../testing/defect-log.md](../testing/defect-log.md)
- [../testing/triage.md](../testing/triage.md)

---

## 6. Next 3 Steps

1. **Scrub commit `5382fb5` `.env` from Git history:** Coordinate with the team to run `git filter-repo --invert-paths --path .env` (exact commands in [audit.txt](audit.txt)) and rotate compromised secrets. *(Non-breaking `npm audit fix` for `body-parser` and `semver` is already applied; `npm audit --audit-level=high` exits `0`.)*
2. **Finish interactive Lab 16 records:** Live HTTPS smoke checks are recorded in [smoke-test.md](smoke-test.md) and [deployment-record.md](deployment-record.md). Next, capture interactive browser screenshots (rows 5–6), complete teammate sign-off in [clean-clone-test.md](clean-clone-test.md), and consider upgrading to a persistent disk so SQLite survives redeploys.
3. **Plan post-showcase improvements:** Remove the unused `better-sqlite3-session-store` (`GPL-3.0-only`) dependency, add server-side pagination + indexing for `500+` rows (`H-09`), fix the empty month-end report edge case (`H-03`), and consider PostgreSQL + SMTP overdue reminders (`DEF-005`, `DEF-006`).
