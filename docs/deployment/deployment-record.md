# Deployment Record — Equipment Borrowing System

> **Status:** Live HTTPS deployment verified (`DEPLOYMENT 1`, CCIT 106 Lab 16).  
> Never record secret values, `SESSION_SECRET`, or passwords in this file.

---

## DEPLOYMENT 1

| Field | Value |
| --- | --- |
| **Date / Time (PHT)** | `2026-12-28 14:42 GMT+8` |
| **Git Commit Deployed** | `f5b5af0` *(branch: `chore/lab-1-3-deployment`)* |
| **Host / Platform** | Render Free Tier — Web Service (`Singapore` region) |
| **Live HTTPS URL** | https://equipment-borrowing-system-nb7a.onrender.com |
| **Node Version on Host** | Render default Node.js (`engines`: `>=20.0.0`) |
| **Build Command** | `npm install` |
| **Start Command** | `node scripts/seed-admin.js && npm start` *(re-seeds admin cleanly on fresh ephemeral disks)* |
| **Env Vars Set on Host** | `NODE_ENV=production`, `SESSION_SECRET` (generated on Render), `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD` (strong rotated password — stored only in Render) |
| **Database Location** | `./data/equipment.db` *(Render Free ephemeral disk; resets on redeploy/rebuild)* |
| **Health Check URL** | https://equipment-borrowing-system-nb7a.onrender.com/health → `200 {"status":"ok"}` |
| **Deployed By** | Repository owner (Lab 1.3 deployment) |
| **Rollback Target** | Previous Render deploy / `main` (`2a85e02`) |
| **Outcome** | **Success** (all automated HTTPS smoke checks passed; see [smoke-test.md](smoke-test.md)) |
| **Notes** | Non-breaking `npm audit fix` completed (`0` high/critical advisories). Render Free spins down after ~15 minutes of inactivity (~50s cold-start wake-up) and uses an **ephemeral disk**, so data and `sessions` reset across redeploys/spin-ups and `node scripts/seed-admin.js` re-seeds the admin account on boot. For long-term production use, attach a persistent disk, set `DB_PATH`, and switch start command to `npm start`. Also remember to scrub commit `5382fb5` `.env` from Git history before final submission (see [audit.txt](audit.txt)). |

---

## 6-Item Host Check Table

| # | Check | How to Verify | Expected Result | Actual Result | Status |
| ---: | --- | --- | --- | --- | --- |
| 1 | **HTTPS enforced** | `curl.exe -I http://equipment-borrowing-system-nb7a.onrender.com/health` | HTTP redirects to HTTPS with a valid TLS certificate | `301 Moved Permanently` → `Location: https://equipment-borrowing-system-nb7a.onrender.com/health` (Cloudflare TLS) | `[x]` Pass |
| 2 | **`NODE_ENV=production` & `trust proxy`** | Inspect `Set-Cookie` on `GET https://equipment-borrowing-system-nb7a.onrender.com/login` | `Set-Cookie` includes `HttpOnly; Secure; SameSite=Lax` | Verified: `Set-Cookie: sid=[REDACTED]; Path=/; ...; HttpOnly; Secure; SameSite=Lax` | `[x]` Pass |
| 3 | **Strong `SESSION_SECRET` set** | Confirm env var is configured in Render dashboard (do NOT paste value) | Random secret set only in host secret store; app boots cleanly | Configured on Render with freshly generated secret + rotated `ADMIN_PASSWORD`; server booted and passed live requests | `[x]` Pass |
| 4 | **Persistent disk for SQLite (`DB_PATH`)** | Log in, restart/redeploy service on host, refresh `/dashboard` | Session persists across restarts on mounted persistent disk | **Known Free-tier limit:** Render Free provides an **ephemeral** disk only (no persistent volume). Local restart persistence passed (`audit.txt` §5: `sessions` row survived full restart). On Render Free, redeploys start clean and `node scripts/seed-admin.js` re-seeds admin. | `[~]` Limited (Free tier) |
| 5 | **Health endpoint & logs reachable** | `curl.exe -i https://equipment-borrowing-system-nb7a.onrender.com/health` and Render Logs tab | `200 {"status":"ok"}`; logs clean without stack traces | `200 OK` returning `{"status":"ok"}`; `x-render-origin-server: Render`, `x-powered-by` absent | `[x]` Pass |
| 6 | **No secrets / DB files in repo** | `git ls-files .env .env.test data/ *.db` | Empty output (0 tracked secret or DB files) | Verified (`0` tracked secret or DB files on `HEAD`) | `[x]` Pass |

---

## Post-Deploy Verification Checklist

- [x] Run `curl -i` checks in [smoke-test.md](smoke-test.md) and paste redacted outputs.
- [x] Update live URL (`https://equipment-borrowing-system-nb7a.onrender.com`) in `README.md`, `docs/deployment/user-guide.md`, `docs/deployment/turnover.md`, `docs/deployment/deployment-record.md`, and `docs/deployment/smoke-test.md`.
- [ ] Capture live browser screenshots for rows 5–6 (signed-in dashboard, borrow/approve/return, CSV download) in `smoke-test.md`.
- [ ] Complete independent teammate sign-off in [clean-clone-test.md](clean-clone-test.md).
- [ ] Complete `git filter-repo` cleanup for commit `5382fb5` `.env` after notifying teammates.
