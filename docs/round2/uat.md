# Round 2 User Acceptance Testing (UAT) — Equipment Borrowing System

> **Target Live URL:** https://equipment-borrowing-system-nb7a.onrender.com  
> **Handout Rule:** At least 2 intended users testing **unaided**, **no participant names** recorded.  
> **Anonymization & Audit Note:** Prior commit `fdf7e0e` ([PR #11](https://github.com/Jopschool/equipment-borrowing-system/pull/11)) listed two volunteer names. Per the `Final Laboratory 1.4.docx` `(no names)` rule, those names have been replaced below with **`P1`** and **`P2`**. Only data actually recorded in `fdf7e0e` is filled in; **no elapsed times, device details, timestamped hesitations, post-session quotes, or defects have been fabricated** — all unrecorded fields are explicitly marked `[Unrecorded / pending]`.

---

## Pre-Session Notes (Facilitator)

- Live service runs on **Render Free** (Singapore region) with an **ephemeral disk** and ~15-minute idle spin-down (~50 s cold start). Confirm `/health` returns `200 {"status":"ok"}` and seeded/available items exist before each session.
- **Prepared Task Goals (do not give click-by-click instructions):**
  - **UAT-1 (Login / Access):** Open the live URL, create a borrower account (or sign in), and reach the Dashboard.
  - **UAT-2 (Browse Equipment):** Locate an available equipment item using the list, search, category, or status filters and identify its available stock.
  - **UAT-3 (Submit & Check Request Status):** Submit a borrowing request for an available item (quantity, valid due date, purpose) and confirm its status on your dashboard / request detail page.
  - **UAT-4 (General Experience / Friction):** Share anything confusing, slow, broken, or expected differently.

---

## Participant Records

### Participant P1 — non-groupmate volunteer, unaided (no names)

- **Role / Profile:** `[Unrecorded / pending — confirm match to intended system user role, e.g., student borrower]`
- **Date:** `2026-12-28 20:51` *(recorded in `fdf7e0e`)*
- **Device / Browser:** `[Unrecorded / pending]`
- **Facilitated Mode:** Unaided *(recorded in `fdf7e0e`)*
- **Task Prompt (word for word):** `[Unrecorded / pending — see prepared UAT-1..UAT-4 goals above]`
- **Result (per task, recorded in `fdf7e0e`):**
  - `UAT-1`: **PASS**
  - `UAT-2`: **PASS**
  - `UAT-3`: **PASS**
  - `UAT-4`: Rated `"decent"` (overall experience; no blockers noted)
  - **Overall Result:** **`PASS`** *(recorded in `fdf7e0e`)*
- **Elapsed Time (`<min s>`):** `[Unrecorded / pending]`
- **Observations (hesitations > 5 s, wrong turns, questions asked aloud):**
  - `[Unrecorded / pending — no timestamped observation log was attached in fdf7e0e]`
- **Afterwards:**
  - *Confusing:* `[Unrecorded / pending]`
  - *Expected:* `[Unrecorded / pending]`
  - *Recorded remark (`fdf7e0e`):* `"decent"` overall experience; no blockers noted.
- **Linked Defects / Enhancements:** `None reported in fdf7e0e (no blockers noted; pending detailed observation log if captured)`

---

### Participant P2 — non-groupmate volunteer, unaided (no names)

- **Role / Profile:** `[Unrecorded / pending — confirm match to intended system user role, e.g., student borrower]`
- **Date:** `2026-12-28 20:51` *(recorded in `fdf7e0e`)*
- **Device / Browser:** `[Unrecorded / pending]`
- **Facilitated Mode:** Unaided *(recorded in `fdf7e0e`)*
- **Task Prompt (word for word):** `[Unrecorded / pending — see prepared UAT-1..UAT-4 goals above]`
- **Result (per task, recorded in `fdf7e0e`):**
  - `UAT-1`: **PASS**
  - `UAT-2`: **PASS**
  - `UAT-3`: **PASS**
  - `UAT-4`: Rated `"decent"` (overall experience; no blockers noted)
  - **Overall Result:** **`PASS`** *(recorded in `fdf7e0e`)*
- **Elapsed Time (`<min s>`):** `[Unrecorded / pending]`
- **Observations (hesitations > 5 s, wrong turns, questions asked aloud):**
  - `[Unrecorded / pending — no timestamped observation log was attached in fdf7e0e]`
- **Afterwards:**
  - *Confusing:* `[Unrecorded / pending]`
  - *Expected:* `[Unrecorded / pending]`
  - *Recorded remark (`fdf7e0e`):* `"decent"` overall experience; no blockers noted.
- **Linked Defects / Enhancements:** `None reported in fdf7e0e (no blockers noted; pending detailed observation log if captured)`

---

### Participant P3 — Optional (not conducted)

- **Status:** `[Optional — not recorded]`
- **Date:** `[Unrecorded / pending]`
- **Device / Browser:** `[Unrecorded / pending]`
- **Task Prompt (word for word):** `[Unrecorded / pending]`
- **Result:** `[Unrecorded / pending]` · **Elapsed Time:** `[Unrecorded / pending]`
- **Observations:** `[Unrecorded / pending]`
- **Afterwards (*Confusing* / *Expected*):** `[Unrecorded / pending]`
- **Linked Defects / Enhancements:** `[Unrecorded / pending]`

---

## Linked Defects & Enhancements Log

| ID | Participant | Task | Observation / Finding | Severity / Priority | Status | Defect Log Link |
| --- | --- | --- | --- | --- | --- | --- |
| — | `P1`, `P2` | `UAT-1`–`UAT-4` | No blockers or defects recorded in `fdf7e0e` *(detailed hesitation/wrong-turn logs pending)* | — | — | [defect-log.md](../testing/defect-log.md) |

---

## Summary Metrics

| Metric | Value | Notes / Caveats |
| --- | --- | --- |
| **Participants** | `2` (`P1`, `P2`) | Non-groupmate volunteers testing unaided; confirm role match to intended users |
| **Tasks** | `UAT-1`, `UAT-2`, `UAT-3` (core) + `UAT-4` (overall feedback) | `6` core task outcomes recorded (`3` per participant) |
| **Completion Rate** | `2 / 2` (`100%` of recorded `UAT-1`–`UAT-3` outcomes marked `PASS`) | Based strictly on `fdf7e0e`; no independent observation transcripts attached |
| **Median Time** | `[Unrecorded / pending]` | Elapsed time per task/session was not captured on `2026-12-28 20:51` |
| **Defects Produced** | `0` recorded *(caveat: pending detailed logs)* | No blockers reported; non-blocking friction notes were not timestamped |

---

## Remaining Follow-Up Before Final Presentation

- [ ] Fill in `Device / Browser`, `Role / Profile`, `Elapsed Time`, timestamped hesitations/wrong turns, and verbatim answers to *"What was confusing?"* and *"What did you expect to happen?"* **only** if actually recorded in facilitator notes — or run a fresh timed session if not captured.
- [ ] Log any newly surfaced friction points in [../testing/defect-log.md](../testing/defect-log.md) with severity and priority, and link them above.
- [ ] Note: Real volunteer names remain in Git history at prior commit `fdf7e0e`; removing them from history (if required by the instructor) requires a separate team-coordinated history rewrite.
