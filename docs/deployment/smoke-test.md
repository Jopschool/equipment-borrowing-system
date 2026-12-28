# Production Smoke Test — Equipment Borrowing System

> **Status:** Template pre-filled with exact commands — run against `<LIVE_HTTPS_URL>` right after deploying and paste redacted outputs + screenshots below.  
> **Never paste real passwords, cookies, or `SESSION_SECRET` values into this file.** Redact cookie values as `sid=[REDACTED]`.

- **Target URL:** `<LIVE_HTTPS_URL>`
- **Deployed Commit:** `<SHORT_SHA>`
- **Run Date / Time (PHT):** `<YYYY-MM-DD HH:MM>`
- **Tester Role:** `<TESTER_ROLE_OR_INITIALS>`

---

## Exact `curl -i` Commands

Replace `<LIVE_HTTPS_URL>` with the deployed HTTPS URL:

```bash
# 1. Health endpoint
curl -i <LIVE_HTTPS_URL>/health

# 2. HTTP -> HTTPS redirect (replace http:// URL)
curl -i http://<HOST>/health

# 3. Login page security headers & Secure cookie flags
curl -i <LIVE_HTTPS_URL>/login

# 4. Unauthenticated redirect on protected route
curl -i <LIVE_HTTPS_URL>/dashboard

# 5. Unauthenticated RBAC / redirect on admin route
curl -i <LIVE_HTTPS_URL>/inventory

# 6. Styled 404 handling
curl -i <LIVE_HTTPS_URL>/does-not-exist

# 7. CSRF rejection on unauthenticated state-changing POST
curl -i -X POST <LIVE_HTTPS_URL>/register \
  -d "username=smoketest&email=smoke@test.campus.edu&password=SmokeTestPass1!&confirm_password=SmokeTestPass1!"
```

---

## 7-Row Smoke Test Checklist

| # | Check | Command / Action | Expected Result | Actual Status / Output | Screenshot / Evidence | Pass / Fail |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | **Health check** | `curl -i <LIVE_HTTPS_URL>/health` | HTTP `200`, body `{"status":"ok"}` | `<PASTE_STATUS>` | `<LINK_OR_OUTPUT>` | `[ ]` |
| 2 | **HTTPS redirect & TLS** | `curl -i http://<HOST>/health` + open in browser | `301`/`302`/`308` to `https://` with valid TLS certificate | `<PASTE_STATUS>` | `<SCREENSHOT>` | `[ ]` |
| 3 | **Security headers & cookie flags** | `curl -i <LIVE_HTTPS_URL>/login` | `200`; `Content-Security-Policy` (no `'unsafe-inline'` in `script-src`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, no `X-Powered-By`, `Set-Cookie` has `HttpOnly; Secure; SameSite=Lax` | `<PASTE_HEADERS>` | `<SCREENSHOT>` | `[ ]` |
| 4 | **Protected route & RBAC** | `curl -i <LIVE_HTTPS_URL>/dashboard` (guest) + browse `/inventory` as `borrower` | Guest gets `302` → `/login`; borrower gets `403 Access Denied` | `<PASTE_STATUS>` | `<SCREENSHOT>` | `[ ]` |
| 5 | **Login + session persistence across restart** | Sign in via browser, restart host service, refresh `/dashboard` | Still logged in after service restart (SQLite `sessions` row persisted on mounted disk) | `<PASTE_RESULT>` | `<SCREENSHOT>` | `[ ]` |
| 6 | **Core borrow / approve / return + CSV export** | Borrower submits request → Custodian approves → marks returned → downloads `/history/export` | Stock decrements & restores; CSV downloads (`200`, `text/csv`) with formula neutralization | `<PASTE_RESULT>` | `<SCREENSHOT>` | `[ ]` |
| 7 | **404 & CSRF failure handling** | `curl -i <LIVE_HTTPS_URL>/does-not-exist` and `POST /register` without `_csrf` | `404` renders styled 404 page; missing `_csrf` returns `403` | `<PASTE_STATUS>` | `<SCREENSHOT>` | `[ ]` |

---

## Captured Raw Outputs (Redacted)

```text
<Paste redacted curl -i outputs here after live deployment>
```
