# Deployment Record — Equipment Borrowing System

> **Status:** Ready to fill after first live HTTPS deployment (CCIT 106 Lab 16).  
> Never record secret values, `SESSION_SECRET`, or passwords in this file.

---

## DEPLOYMENT 1

| Field | Value |
| --- | --- |
| **Date / Time (PHT)** | `<YYYY-MM-DD HH:MM>` |
| **Git Commit Deployed** | `<SHORT_SHA>` *(branch: `main` after PR merge)* |
| **Host / Platform** | `<HOST_PROVIDER>` *(e.g., Render / Railway / Fly.io)* |
| **Live HTTPS URL** | `<LIVE_HTTPS_URL>` |
| **Node Version on Host** | `<NODE_VERSION>` *(must satisfy `>=20.0.0`)* |
| **Build Command** | `npm ci --omit=dev` |
| **Start Command** | `npm start` *(runs `node server.js`)* |
| **Database Location** | `<DISK_MOUNT_PATH>/equipment.db` *(persistent volume mount)* |
| **Health Check URL** | `<LIVE_HTTPS_URL>/health` → `200 {"status":"ok"}` |
| **Deployed By** | `<ROLE_OR_INITIALS>` |
| **Rollback Target** | `<PREVIOUS_GOOD_DEPLOY_ID_OR_SHA>` |
| **Outcome** | `Pending live deploy` *(update to `Success` / `Rolled back`)* |
| **Notes** | Non-breaking `npm audit fix` completed (`0` high/critical advisories); verify `git filter-repo` history cleanup is completed before final submission. |

---

## 6-Item Host Check Table

| # | Check | How to Verify | Expected Result | Actual Result | Status |
| ---: | --- | --- | --- | --- | --- |
| 1 | **HTTPS enforced** | Visit `http://<HOST>` and `https://<HOST>` | HTTP redirects to HTTPS with a valid TLS certificate (no browser warning) | `<PENDING>` | `[ ]` |
| 2 | **`NODE_ENV=production` & `trust proxy`** | Check host env vars + inspect `Set-Cookie` on `GET <LIVE_HTTPS_URL>/login` | `Set-Cookie` includes `HttpOnly; Secure; SameSite=Lax` | `<PENDING>` | `[ ]` |
| 3 | **Strong `SESSION_SECRET` set** | Confirm env var is configured in host dashboard (do NOT paste value) | 48-byte random secret set only in host secret store; app boots cleanly | `<PENDING>` | `[ ]` |
| 4 | **Persistent disk for SQLite (`DB_PATH`)** | Log in, restart/redeploy service on host, refresh `/dashboard` | Session persists (`sessions` table intact) and equipment/requests remain intact | `<PENDING>` | `[ ]` |
| 5 | **Health endpoint & logs reachable** | `curl -i <LIVE_HTTPS_URL>/health` and open host Logs tab | `200 {"status":"ok"}`; logs show `Server listening on port <PORT>` with no stack traces | `<PENDING>` | `[ ]` |
| 6 | **No secrets / DB files in repo** | `git ls-files .env .env.test data/ *.db` | Empty output (0 tracked secret or DB files) | Verified locally (`0` tracked files) | `[x]` *(confirm again on `main`)* |

---

## Post-Deploy Verification Checklist

- [ ] Run every command in [smoke-test.md](smoke-test.md) and paste redacted outputs + screenshots.
- [ ] Confirm one independent teammate completes [clean-clone-test.md](clean-clone-test.md).
- [ ] Update `<LIVE_HTTPS_URL>` in `README.md` Section 2 and `docs/deployment/user-guide.md`.
