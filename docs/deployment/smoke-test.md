# Production Smoke Test — Equipment Borrowing System

> **Status:** Automated HTTPS `curl` smoke checks **PASSED** on `2026-12-28` (rows 1–4, 7). Rows 5–6 remain ready for manual interactive browser check & screenshot attachment.  
> **Never paste real passwords, cookies, or `SESSION_SECRET` values into this file.** All `sid` cookie values below are redacted as `sid=[REDACTED]`.

- **Target URL:** https://equipment-borrowing-system-nb7a.onrender.com
- **Deployed Commit:** `f5b5af0` *(Render Free, Singapore region)*
- **Run Date / Time (PHT):** `2026-12-28 14:47 GMT+8`
- **Tester Role:** Automated `curl.exe` verification (Lab 1.3)

---

## Exact `curl -i` Commands

```bash
# 1. Health endpoint
curl -i https://equipment-borrowing-system-nb7a.onrender.com/health

# 2. HTTP -> HTTPS redirect
curl -I http://equipment-borrowing-system-nb7a.onrender.com/health

# 3. Login page security headers & Secure cookie flags
curl -i https://equipment-borrowing-system-nb7a.onrender.com/login

# 4. Unauthenticated redirect on protected route
curl -i https://equipment-borrowing-system-nb7a.onrender.com/dashboard

# 5. Unauthenticated redirect on admin route
curl -i https://equipment-borrowing-system-nb7a.onrender.com/inventory

# 6. Styled 404 handling (no stack trace)
curl -i https://equipment-borrowing-system-nb7a.onrender.com/nonexistent-smoke-check

# 7. CSRF rejection on unauthenticated state-changing POST
curl -i -X POST https://equipment-borrowing-system-nb7a.onrender.com/register \
  -d "username=smoketest&email=smoke@test.campus.edu&password=SmokeTestPass1!&confirm_password=SmokeTestPass1!"
```

---

## 7-Row Smoke Test Checklist

| # | Check | Command / Action | Expected Result | Actual Status / Output | Screenshot / Evidence | Pass / Fail |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | **Health check** | `curl -i https://equipment-borrowing-system-nb7a.onrender.com/health` | HTTP `200`, body `{"status":"ok"}`, no `X-Powered-By` | `200 OK`, body `{"status":"ok"}`, no `X-Powered-By` *(note: `/health` is mounted before the CSP/hardening middleware in `app.js`, so CSP/`X-Frame-Options` appear on HTML routes below, not on `/health`)* | Captured below (§1) | **Pass** |
| 2 | **HTTPS redirect & TLS** | `curl -I http://equipment-borrowing-system-nb7a.onrender.com/health` | `301`/`302`/`308` to `https://` with valid TLS certificate | `301 Moved Permanently` → `Location: https://equipment-borrowing-system-nb7a.onrender.com/health` (Cloudflare TLS) | Captured below (§2) | **Pass** |
| 3 | **Security headers & cookie flags** | `curl -i https://equipment-borrowing-system-nb7a.onrender.com/login` | `200`; CSP (no `'unsafe-inline'` in `script-src`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, no `X-Powered-By`, `Set-Cookie` has `HttpOnly; Secure; SameSite=Lax` | `200 OK`; `content-security-policy` (`script-src 'self' https://cdn.jsdelivr.net`), `x-frame-options: DENY`, `x-content-type-options: nosniff`, `referrer-policy: same-origin`, no `x-powered-by`, `Set-Cookie: sid=[REDACTED]; Path=/; ...; HttpOnly; Secure; SameSite=Lax` | Captured below (§3) | **Pass** |
| 4 | **Protected route & RBAC** | `curl -i .../dashboard` & `.../inventory` (guest); browse `/inventory` as `borrower` | Guest gets `302` → `/login`; borrower gets `403 Access Denied` | Guest `GET /dashboard` → `302 Found` `location: /login`; Guest `GET /inventory` → `302 Found` `location: /login` *(interactive borrower `403` screenshot pending)* | Captured below (§4–5) | **Pass (guest)** |
| 5 | **Login + session persistence** | Sign in via browser; verify session survives app restart | Still logged in after restart when disk is persistent | Local SQLite restart test passed (`audit.txt` §5). *Note: Render Free uses an ephemeral disk that resets on redeploy/15-min spin-down; `node scripts/seed-admin.js` re-seeds admin on boot.* | Local proof in [audit.txt](audit.txt); `<LIVE_SCREENSHOT>` | `[ ]` Manual |
| 6 | **Core borrow / approve / return + CSV export** | Borrower submits request → Custodian approves → marks returned → downloads `/history/export` | Stock decrements & restores; CSV downloads (`200`, `text/csv`) with formula neutralization | Verified in Vitest (`27/27` pass) and Lab 1.1 evidence; ready for live interactive browser walkthrough | `<LIVE_SCREENSHOT>` | `[ ]` Manual |
| 7 | **404 & CSRF failure handling** | `curl -i .../nonexistent-smoke-check` and `POST /register` without `_csrf` | `404` renders styled 404 page (no stack trace); missing `_csrf` returns `403` | `GET /nonexistent-smoke-check` → `404 Not Found` (styled `Page Not Found` / `Error 404` card, zero stack trace); `POST /register` (no `_csrf`) → `403 Forbidden` | Captured below (§6–7) | **Pass** |

---

## Captured Raw Outputs (Redacted, `2026-12-28 06:47 UTC`)

```text
=== 1. GET /health ===
HTTP/1.1 200 OK
Date: Mon, 28 Dec 2026 06:47:43 GMT
Content-Type: application/json; charset=utf-8
Transfer-Encoding: chunked
Connection: keep-alive
etag: W/"f-VaSQ4oDUiZblZNAEkkN+sX+q3Sg"
rndr-id: c6dcd90d-186a-40ec
Server: cloudflare
vary: Accept-Encoding
x-render-origin-server: Render
cf-cache-status: DYNAMIC
alt-svc: h3=":443"; ma=86400

{"status":"ok"}

=== 2. HEAD http://equipment-borrowing-system-nb7a.onrender.com/health ===
HTTP/1.1 301 Moved Permanently
Date: Mon, 28 Dec 2026 06:47:43 GMT
Content-Type: text/html; charset=utf-8
Connection: keep-alive
Location: https://equipment-borrowing-system-nb7a.onrender.com/health
cf-cache-status: DYNAMIC
Server: cloudflare
alt-svc: h3=":443"; ma=86400

=== 3. GET /login ===
HTTP/1.1 200 OK
Date: Mon, 28 Dec 2026 06:47:44 GMT
Content-Type: text/html; charset=utf-8
content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net
referrer-policy: same-origin
Server: cloudflare
Set-Cookie: sid=[REDACTED]; Path=/; Expires=Mon, 28 Dec 2026 14:47:44 GMT; HttpOnly; Secure; SameSite=Lax
x-content-type-options: nosniff
x-frame-options: DENY
x-render-origin-server: Render

=== 4. GET /dashboard (unauth) ===
HTTP/1.1 302 Found
Date: Mon, 28 Dec 2026 06:47:44 GMT
Content-Type: text/plain; charset=utf-8
content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net
location: /login
referrer-policy: same-origin
Set-Cookie: sid=[REDACTED]; Path=/; Expires=Mon, 28 Dec 2026 14:47:44 GMT; HttpOnly; Secure; SameSite=Lax
x-content-type-options: nosniff
x-frame-options: DENY
x-render-origin-server: Render

=== 5. GET /inventory (unauth) ===
HTTP/1.1 302 Found
Date: Mon, 28 Dec 2026 06:47:44 GMT
Content-Type: text/plain; charset=utf-8
content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net
location: /login
referrer-policy: same-origin
Set-Cookie: sid=[REDACTED]; Path=/; Expires=Mon, 28 Dec 2026 14:47:44 GMT; HttpOnly; Secure; SameSite=Lax
x-content-type-options: nosniff
x-frame-options: DENY
x-render-origin-server: Render

=== 6. GET /nonexistent-smoke-check ===
HTTP/1.1 404 Not Found
Date: Mon, 28 Dec 2026 06:47:45 GMT
Content-Type: text/html; charset=utf-8
content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net
referrer-policy: same-origin
Set-Cookie: sid=[REDACTED]; Path=/; Expires=Mon, 28 Dec 2026 14:47:45 GMT; HttpOnly; Secure; SameSite=Lax
x-content-type-options: nosniff
x-frame-options: DENY
x-render-origin-server: Render
Body check: Rendered styled Bootstrap 5 "Error 404 — Page Not Found" card
            ("The page you are looking for does not exist or may have been moved.")
            with zero stack trace and zero internal paths exposed.

=== 7. POST /register without CSRF ===
HTTP/1.1 403 Forbidden
Date: Mon, 28 Dec 2026 06:47:45 GMT
Content-Type: text/html; charset=utf-8
content-security-policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'self' https://cdn.jsdelivr.net
referrer-policy: same-origin
Set-Cookie: sid=[REDACTED]; Path=/; Expires=Mon, 28 Dec 2026 14:47:45 GMT; HttpOnly; Secure; SameSite=Lax
x-content-type-options: nosniff
x-frame-options: DENY
x-render-origin-server: Render
```
