# Mutation Check Report — Equipment Borrowing System

> **Document Scope:** Final Laboratory 1.2 (Automated Tests and Code Inspection — CCIT 106 Lab 15)  
> **Branch:** `test/automated-suite`  
> **Test Runner:** Vitest v5.1.2 (`npx vitest run --reporter=verbose`)  
> **Baseline Green Run:** 27/27 passed across 2 test files (`tests/validation.test.js`, `tests/routes.test.js`)

> **Note on restoration & screenshots:** All three mutations were restored immediately inside a `finally` block from exact pre-mutation byte snapshots and verified via SHA-256 hash equality; `git diff lib/ routes/ middleware/` is empty and `npx vitest run` passes 27/27. ANSI-colored failing Vitest terminal screenshots are embedded below (`../evidence/mutation-M1.png`, `../evidence/mutation-M2.png`, `../evidence/mutation-M3.png`).

---

## Summary Table

| ID | File Mutated | Deliberate Break | Expected Failing Test(s) | Actual Failing Test(s) | Result |
| --- | --- | --- | --- | --- | --- |
| **M1** | `lib/validation.js:3` | `PURPOSE_MIN_LENGTH = 5` → `3` | Below-min purpose unit test & `422` route test | 4 failed (below-min unit test, `422` route test, plus 2 cascaded tests after `"Demo"` was inserted) | Caught |
| **M2** | `routes/requests.js:116` | `WHERE r.id = ? AND r.user_id = ?` → `OR` | Cross-account `404` ownership test | 1 failed (`borrower2` received HTTP `200` instead of `404` on request `#7`) | Caught |
| **M3** | `middleware/auth.js:30-42` | Role guard body replaced with `(req, res, next) => next()` | Role-refusal `403` test | 1 failed (`borrower1` received HTTP `200` instead of `403` on `/inventory`) | Caught |

---

## M1 — Validation Boundary Break (`lib/validation.js`)

- **Before:** `const PURPOSE_MIN_LENGTH = 5;`
- **After (mutated):** `const PURPOSE_MIN_LENGTH = 3;`
- **Restoration:** Restored exact original bytes immediately (SHA-256 verified match).
- **Failing tests (4 failed | 23 passed):**
  - `tests/routes.test.js > HTTP routes and authorization > returns 422 on invalid borrow request (below-min purpose), shows exact error, and preserves typed input` (`expected 303 to be 422`)
  - `tests/routes.test.js > HTTP routes and authorization > returns 422 on keyboard-row gibberish purpose (DEF-007) and preserves typed input` (cascaded because `"Demo"` was persisted as an active request on equipment #1)
  - `tests/routes.test.js > HTTP routes and authorization > returns 303 PRG redirect on valid borrow request` (cascaded duplicate active request)
  - `tests/validation.test.js > lib/validation unit tests > rejects purpose at min - 1 (2 chars)` (`expected true to be false`)

```text
EXIT CODE: 1
 × tests/routes.test.js > HTTP routes and authorization > returns 422 on invalid borrow request (below-min purpose), shows exact error, and preserves typed input 21ms
   → expected 303 to be 422 // Object.is equality
 × tests/routes.test.js > HTTP routes and authorization > returns 422 on keyboard-row gibberish purpose (DEF-007) and preserves typed input 24ms
   → expected '<!DOCTYPE html>\r\n<html lang="en" da…' to contain 'value="asdfgh"'
 × tests/routes.test.js > HTTP routes and authorization > returns 303 PRG redirect on valid borrow request 24ms
   → expected 422 to be 303 // Object.is equality
 × tests/validation.test.js > lib/validation unit tests > rejects purpose at min - 1 (2 chars) 7ms
   → expected true to be false // Object.is equality

AssertionError: expected 303 to be 422 // Object.is equality
- Expected
+ Received
- 422
+ 303
 ❯ tests/routes.test.js:133:24

Test Files  2 failed (2)
     Tests  4 failed | 23 passed (27)
```

![M1 Mutation Red Output](../evidence/mutation-M1.png)

---

## M2 — Ownership Query Break (`routes/requests.js`)

- **Before:** `WHERE r.id = ? AND r.user_id = ?`
- **After (mutated):** `WHERE r.id = ? OR r.user_id = ?`
- **Restoration:** Restored exact original bytes immediately (SHA-256 verified match).
- **Failing tests (1 failed | 26 passed):**
  - `tests/routes.test.js > HTTP routes and authorization > returns 404 without leaking data when borrower2 accesses borrower1 request #7` (`expected 200 to be 404`)

```text
EXIT CODE: 1
 × tests/routes.test.js > HTTP routes and authorization > returns 404 without leaking data when borrower2 accesses borrower1 request #7 15ms
   → expected 200 to be 404 // Object.is equality

 FAIL  tests/routes.test.js > HTTP routes and authorization > returns 404 without leaking data when borrower2 accesses borrower1 request #7
AssertionError: expected 200 to be 404 // Object.is equality
- Expected
+ Received
- 404
+ 200
 ❯ tests/routes.test.js:50:24
     48|       .get('/requests/7')
     49|       .set('Accept', 'text/html');
     50|     expect(res.status).toBe(404);

Test Files  1 failed | 1 passed (2)
     Tests  1 failed | 26 passed (27)
```

![M2 Mutation Red Output](../evidence/mutation-M2.png)

---

## M3 — Privileged Route Middleware Break (`middleware/auth.js`)

- **Before:**
  ```js
  function requireRole(...allowed) {
    return [
      requireLogin,
      (req, res, next) => {
        if (allowed.includes(req.user.role)) return next();
        if (wantsJson(req)) return res.status(403).json({ error: 'Forbidden' });
        return res.status(403).render('layout', {
          title: 'Access Denied',
          contentView: '403',
          message: 'You do not have permission to access this page.',
        });
      },
    ];
  }
  ```
- **After (mutated):**
  ```js
  function requireRole(...allowed) {
    return [
      requireLogin,
      (req, res, next) => next(),
    ];
  }
  ```
- **Restoration:** Restored exact original bytes immediately (SHA-256 verified match; `git diff middleware/auth.js` empty).
- **Failing tests (1 failed | 26 passed):**
  - `tests/routes.test.js > HTTP routes and authorization > refuses borrower1 access to /inventory and /history with 403` (`expected 200 to be 403`)

```text
EXIT CODE: 1
 × tests/routes.test.js > HTTP routes and authorization > refuses borrower1 access to /inventory and /history with 403 16ms
   → expected 200 to be 403 // Object.is equality

 FAIL  tests/routes.test.js > HTTP routes and authorization > refuses borrower1 access to /inventory and /history with 403
AssertionError: expected 200 to be 403 // Object.is equality
- Expected
+ Received
- 403
+ 200
 ❯ tests/routes.test.js:75:27
     73|   it('refuses borrower1 access to /inventory and /history with 403', a…
     74|     const invRes = await b1Agent.get('/inventory').set('Accept', 'text…
     75|     expect(invRes.status).toBe(403);

Test Files  1 failed | 1 passed (2)
     Tests  1 failed | 26 passed (27)
```

![M3 Mutation Red Output](../evidence/mutation-M3.png)

---

## Verification After Restoration

All three mutations were caught by the automated suite and reverted immediately. Zero leftover mutations remain in the working tree.
