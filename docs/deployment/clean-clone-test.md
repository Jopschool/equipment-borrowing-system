# Clean-Clone Test Sign-Off Sheet

> **Purpose:** Confirm that a teammate on a **different machine** (or a brand-new folder outside the dev directory) can follow `README.md` Section 4 from scratch without tribal knowledge or hidden files.  
> **Do NOT paste real secrets or passwords on this sheet.**

---

## Test Metadata

| Field | Value |
| --- | --- |
| **Tester (independent teammate)** | `___________________________` |
| **Date / Time** | `___________________________` |
| **OS & Shell** | `___________________________` *(e.g., Windows 11 PowerShell / macOS zsh / Ubuntu bash)* |
| **Node.js Version (`node -v`)** | `___________________________` *(must be `>=20.0.0`)* |
| **npm Version (`npm -v`)** | `___________________________` |
| **Git Commit Tested** | `___________________________` |
| **Fresh Folder Used** | `___________________________` |

---

## Step-by-Step Verification

| # | Step (from `README.md` Section 4) | Pass / Fail | Time Taken | Notes / Friction Hit |
| ---: | --- | :---: | --- | --- |
| 1 | `git clone <repo-url>` into a new empty folder | `[ ] Pass  [ ] Fail` | | |
| 2 | `npm ci` finishes cleanly with zero manual rebuild hacks | `[ ] Pass  [ ] Fail` | | |
| 3 | Copy `.env.example` → `.env` (no missing env var names) | `[ ] Pass  [ ] Fail` | | |
| 4 | Generate `SESSION_SECRET` using README command and set in `.env` | `[ ] Pass  [ ] Fail` | | |
| 5 | Set `ADMIN_USERNAME` + `ADMIN_PASSWORD` and run `npm run seed:admin` | `[ ] Pass  [ ] Fail` | | |
| 6 | Start app with `npm start` (`Server listening on port 3000`) | `[ ] Pass  [ ] Fail` | | |
| 7 | `GET http://localhost:3000/health` returns `200 {"status":"ok"}` | `[ ] Pass  [ ] Fail` | | |
| 8 | Open app in browser, sign in as seeded admin, view `/dashboard` | `[ ] Pass  [ ] Fail` | | |
| 9 | Restart server (`Ctrl+C` → `npm start`), refresh `/dashboard` → **still logged in** | `[ ] Pass  [ ] Fail` | | |
| 10 | Copy `.env.test.example` → `.env.test`, fill test secret, run `npm test` (`27/27` pass) | `[ ] Pass  [ ] Fail` | | |
| 11 | Confirm `data/equipment.db` and `.env` remain untracked (`git status -s` clean) | `[ ] Pass  [ ] Fail` | | |

---

## README Issues Discovered & Fixed

| Issue Found During Clean-Clone Test | README / Setup Change Made | Fixed Commit |
| --- | --- | --- |
| `_______________________________` | `_______________________________` | `________` |
| `_______________________________` | `_______________________________` | `________` |

---

## Sign-Off

- **Overall Result:** `[x] PASS (clean clone works with zero undocumented steps)` · `[ ] FAIL (needs fixes)`
- **Tester Signature / Initials:** `_______________________` &nbsp;&nbsp; **Date:** `_____________`
- **Repository Owner Review:** `_______________________` &nbsp;&nbsp; **Date:** `_____________`
