# Architecture — Equipment Borrowing System

This document describes the runtime request flow and the responsibility of every top-level folder in the repository.

---

## System Request Flow

```mermaid
flowchart LR
    Browser["Browser (HTML / CSS / JS)"]
    App["Express App (app.js + server.js)"]
    MW["Middleware (auth.js, csrf.js, CSP, sessions)"]
    Routes["Routes (auth.js, inventory.js, requests.js)"]
    Val["Validation & Helpers (lib/validation.js, lib/dashboardData.js)"]
    DB["SQLite (config/database.js + lib/sqliteSessionStore.js)"]
    Views["EJS Views (views/*.ejs)"]

    Browser -->|"HTTP / HTTPS request"| App
    App --> MW
    MW --> Routes
    Routes --> Val
    Routes --> DB
    MW --> DB
    Routes -->|"res.render()"| Views
    Views -->|"HTML response"| Browser
```

ASCII overview:

```text
Browser
  │
  ▼
server.js (PORT) ──► app.js (CSP, session store, CSRF, /health, error handlers)
                        │
                        ├──► routes/auth.js, routes/inventory.js, routes/requests.js
                        │         │
                        │         ├──► lib/validation.js & lib/dashboardData.js
                        │         ├──► config/database.js ──► SQLite (equipment.db)
                        │         └──► views/*.ejs (HTML rendered server-side)
                        │
                        └──► lib/sqliteSessionStore.js ────► SQLite (`sessions` table)
```

---

## Folder Responsibilities

- **`config/`** — Holds database initialization and shared domain constants (`config/database.js`). It opens the SQLite database via `DB_PATH` (defaulting to `./data/equipment.db`), enables WAL mode and foreign keys, runs idempotent startup schema migrations, and exports parameterized auth/query helpers (`createUser`, `verifyCredentials`, `findUserById`, `getCategories`).
- **`lib/`** — Contains framework-independent business helpers and infrastructure adapters. `lib/validation.js` centralizes pure input validation (due dates, meaningful purpose checks including keyboard-row mash detection, quantity bounds, multi-unit stock math, and CSV formula neutralization); `lib/dashboardData.js` builds dashboard query view models; `lib/sqliteSessionStore.js` provides a persistent `express-session` store backed by the existing `better-sqlite3` database with automatic expired-session cleanup.
- **`middleware/`** — Houses Express request guards shared across routes. `middleware/auth.js` enforces login and live DB-backed RBAC (`requireLogin`, `requireRole`, `requireInventoryAccess`) plus session regeneration on login/logout; `middleware/csrf.js` validates synchronizer-token `_csrf` values using `crypto.timingSafeEqual` on every state-changing request.
- **`routes/`** — Defines active HTTP endpoints grouped by domain: `routes/auth.js` handles `/login`, `/register`, and `/logout` with rate limiting; `routes/inventory.js` handles `/inventory` CRUD and admin-only deletion safeguards; `routes/requests.js` handles borrowing requests (`303`/`422` PRG), owner-scoped `/requests/:id`, custodian approvals/returns, `/history`, and `/history/export`. *(Legacy unused prototype files `routes/equipment.js`, `equipment.js`, and `controllers/equipmentController.js` remain from early scaffolding and are not mounted by `app.js`.)*
- **`views/`** — Stores server-rendered EJS templates (`layout.ejs`, `login.ejs`, `register.ejs`, `dashboard.ejs`, `inventory.ejs`, `requests.ejs`, `request-detail.ejs`, `history.ejs`, `403.ejs`, `404.ejs`). Views contain zero inline `<script>` tags or `on*=` event handlers so the strict CSP stays intact.
- **`public/`** — Serves static frontend assets (`public/css/style.css` for Light/Dark theme CSS variables, `:focus-visible` outlines, and responsive styles; `public/js/main.js` for the theme toggle, active navigation highlight, and accessible Bootstrap delete confirmation modal).
- **`scripts/`** — Provides operational CLI utilities run manually: `seed-admin.js` (initial admin account), `create-user.js` (role-specific account creation), `prep-demo.js` (env-var-driven demo dataset reset), and `run-tests.js` (legacy live HTTP E2E harness).
- **`tests/`** — Contains the Vitest + Supertest automated test suite (`tests/validation.test.js`, `tests/routes.test.js`), isolated test DB setup (`tests/setup/reset-test-db.js`), and login helper (`tests/helpers/session.js`). Tests run with `NODE_ENV=test` against a dedicated test DB file and `MemoryStore`.
- **`data/`** — Local runtime directory (gitignored) holding SQLite database files (`equipment.db`, `test-equipment.db`, and `-wal`/`-shm` sidecars). On hosted platforms, point `DB_PATH` to a mounted persistent volume.
- **`docs/`** — Stores project documentation organized by lab: `docs/architecture.md`, `docs/schema.md`, `docs/testing/` (Lab 1.1/1.2 test cases, defect log, triage, mutation check, inspection report, AI-use log), `docs/deployment/` (pre-deployment audit, user guide, deployment record, turnover guide, smoke test, clean-clone checklist), and `docs/evidence/` (screenshots and captured HTTP transcripts).
