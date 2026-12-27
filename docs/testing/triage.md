# Triage Exercise — 15-Defect Prioritization (`H-01` to `H-15`)

> **Document Scope:** Final Laboratory 1.1 — Defect Triage Exercise  
> **Available Fix Window:** **16.00 hours**  
> **Total Estimated Effort (All 15 Defects):** **27.75 hours**  
> **Selected for Fix Window:** **12 defects — 15.75 hours used (0.25 h buffer)**  
> **Deferred:** **3 defects — 12.00 hours**

Severity (technical impact) and Priority (business/fix urgency) are recorded separately. Ordering is by **Priority** (P1 → P2 → P3 → P4), breaking ties by security/data-exposure risk, user visibility, and quick-win ratio.

---

## Prioritized Triage Table

| Order | ID | Defect Summary | Severity | Priority | Effort (h) | Running Total (h) | Decision |
| ---: | --- | --- | --- | --- | ---: | ---: | --- |
| 1 | `H-01` | Cross-account IDOR data exposure | Critical | P1 | 2.00 | 2.00 | **Fix now** |
| 2 | `H-04` | Plaintext password written to server log | Critical | P1 | 1.00 | 3.00 | **Fix now** |
| 3 | `H-05` | Missing CSRF protection on `/requests/new` | Critical | P1 | 2.00 | 5.00 | **Fix now** |
| 4 | `H-11` | Stack trace & DB user exposed on DB error | Critical | P1 | 1.00 | 6.00 | **Fix now** |
| 5 | `H-12` | Logout via GET link (CSRF logout) | Major | P1 | 1.00 | 7.00 | **Fix now** |
| 6 | `H-07` | Duplicate request on F5 refresh (missing PRG) | Major | P1 | 1.50 | 8.50 | **Fix now** |
| 7 | `H-02` | "Registar Office" typo on login heading (high visibility, 15-min fix) | Trivial | P1 | 0.25 | 8.75 | **Fix now** |
| 8 | `H-10` | Removed `:focus` outlines on all pages | Major | P2 | 0.50 | 9.25 | **Fix now** |
| 9 | `H-06` | Status shown by colour alone without text | Major | P2 | 1.50 | 10.75 | **Fix now** |
| 10 | `H-14` | Timestamps 8h behind (UTC vs PHT) | Major | P2 | 2.00 | 12.75 | **Fix now** |
| 11 | `H-13` | Table horizontal overflow on phones | Minor | P2 | 1.00 | 13.75 | **Fix now** |
| 12 | `H-08` | CSV `ñ` encoding garbled in Excel (UTF-8 BOM) | Minor | P2 | 2.00 | 15.75 | **Fix now** |
| — | — | **--- 16-HOUR CUTOFF LINE (15.75 h used / 0.25 h buffer) ---** | — | — | — | **15.75 / 16.00** | — |
| 13 | `H-03` | Month-end empty report crash | Major | P3 | 3.00 | 18.75 | Deferred |
| 14 | `H-09` | 9s load time only at 500+ records | Major | P3 | 4.00 | 22.75 | Deferred |
| 15 | `H-15` | Bulk import >1,000 rows | Minor | P4 | 5.00 | 27.75 | Deferred |

---

## Deferred Item Justifications

1. **`H-03` (Major / P3 — 3.00 h) — Month-end empty report crash:** Narrow edge case triggered by a single administrative role only when generating an empty month-end report, so it is safely deferred past the 16-hour window with a documented workaround.
2. **`H-09` (Major / P3 — 4.00 h) — 9s load time only at 500+ records:** The showcase and single-department pilot operate on a small dataset well below 500 records, and resolving the bottleneck requires indexing and server-side pagination refactoring.
3. **`H-15` (Minor / P4 — 5.00 h) — Bulk import >1,000 rows:** Bulk CSV/Excel importing above 1,000 rows is explicitly out of scope until next semester and is not part of the live showcase workflow.

---

## Severity vs. Priority Notes

- **Low Severity, High Priority (`H-02`):** Although a heading typo (`"Registar Office"`) has **Trivial** technical severity, it sits directly on the landing `/login` screen seen by every user and evaluator and takes only `0.25 h` (15 minutes) to fix — making it **P1**.
- **High Severity, Lower Priority (`H-03`, `H-09`):** Both carry **Major** severity under specific conditions (empty month-end report; 500+ rows), yet neither threatens security, data integrity, or the core demo flow, justifying **P3** deferral to protect the 16-hour window for all security, correctness, accessibility, and showcase-visible issues.
- **Buffer Management:** Stopping at `15.75 h` preserves a `0.25 h` (15-minute) buffer for final smoke retesting and commit verification.

---

## Known Issues for README

The following deferred triage items and repository limitations should remain disclosed under **Known Limitations / Known Issues** in `README.md`:

- **Empty Month-End Report Edge Case (`H-03`):** Running the month-end report when zero transactions exist in the selected period can crash the report view; ensure at least one transaction exists or filter by an active period until the next patch cycle.
- **Large Dataset Performance (`H-09`):** List views are unpaginated and may degrade (up to ~9s load time) once tables exceed 500+ records; planned improvement adds SQLite query indexing and server-side pagination.
- **Bulk Import Limit (`H-15`):** Bulk importing more than 1,000 equipment rows in a single batch is not currently supported and is scheduled for the next semester release.
- **Single-Node SQLite Scaling (`DEF-005`):** Running multiple stateless app instances behind a load balancer requires migrating from local SQLite to a networked RDBMS (e.g., PostgreSQL).
- **No Automated Overdue Emails/SMS (`DEF-006`):** Overdue statuses are highlighted inside the web app dashboard and active loans table, without outbound SMTP or SMS reminder delivery.
