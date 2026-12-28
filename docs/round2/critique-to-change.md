# Round 1 to Round 2 Critique-to-Change Log

- **Repository:** `Jopschool/equipment-borrowing-system`
- **Baseline:** `main` (`f92e464`, after PR #10 `1a96f97`)
- **Live Deployment:** `https://equipment-borrowing-system-nb7a.onrender.com`

## Changes Mapped from Round 1 Feedback & Labs 1.1–1.3

| Area / Critique | Round 2 Change | Status / Proof | Remaining Gap / Known Issue |
| --- | --- | --- | --- |
| Manual QA & defect tracking | Test cases, defect log, triage, and evidence (PR #8) | Merged to `main` | Retest updates & deferred items (`H-03`, `H-09`, `H-15`, `DEF-005`, `DEF-006`) |
| Automated tests & refactor | App/server split, `/health`, Vitest + Supertest, mutation checks, inspection report (PR #9) | Merged to `main` | Solo static inspection; legacy scripts kept out of tracked scope |
| Portability & persistence | SQLite session store, `trust proxy`, production cookies, deployment docs, HTTPS deploy (PR #10 `1a96f97`) | Merged to `main` | Free-tier Render ephemeral disk & spin-down; unused `better-sqlite3-session-store` |
| Clean-clone verification | Recorded clean-clone test (`f92e464`) | Committed to `main` | Metadata/signatures & `smoke-test.md` rows 5–6; rotate GC-exposed secret |
