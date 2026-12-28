# User Guide — Equipment Borrowing System

This guide walks you through every common task in the Equipment Borrowing System. It is organized **by task**, uses plain language, and applies to student borrowers, custodians, and administrators.

---

## Before You Begin

- Open https://equipment-borrowing-system-nb7a.onrender.com in a current desktop or mobile browser. *(On Render Free, allow up to ~50 seconds on the first request if the server was idle for 15+ minutes.)*
- **Dark / Light theme:** Click the theme toggle button in the top-right corner of the navigation bar (or the top-right corner on the sign-in and registration screens) to switch between light and dark mode. Your choice is saved automatically in your browser.
- **Keyboard navigation:** Press `Tab` to move between links, inputs, and buttons. Press `Enter` to submit a form and `Escape` to close a confirmation dialog.

---

## Task 1: Create Your Student Borrower Account (Self-Registration)

*Who performs this task:* New student borrowers.

1. Open the app so you land on the **Sign in** page (`/login`).
2. Click **Create an account** below the sign-in form.
3. Fill in each field:
   - **Username** — 3–50 characters using letters, numbers, spaces, or `. _ - @`.
   - **Email address** — a valid email address that is not already registered.
   - **Password** — at least **8 characters** (up to 72 bytes).
   - **Confirm password** — matches your password exactly.
4. Click **Create account**.

**Expected result:** The app creates your account with the **borrower** role (role escalation via form fields is blocked server-side), signs you in automatically, and opens the **Dashboard** with a welcome confirmation banner.

![Screenshot: Registration and signed-in borrower dashboard](../evidence/TC-01-register-dashboard.png)

*(If your password is shorter than 8 characters, see `../evidence/TC-05-password-boundary.png`. If the email or username already exists, see `../evidence/TC-09-duplicate-email.png`.)*

---

## Task 2: Sign In for the First Time (All Roles)

*Who performs this task:* Student borrowers, custodians, and administrators.

1. Open `/login`.
2. Enter your **Username** or **Email address**.
3. Enter your **Password**. *(Custodians and administrators receive initial credentials from the department maintainer via a secure channel—never via chat or email.)*
4. Click the sign-in button (**Log in**).
5. To sign out when finished, click your **account menu** in the top-right corner and select **Log out**.

**Expected result:** You land on the **Dashboard** (`/dashboard`) showing options matched to your role. Invalid credentials display one generic error message without revealing whether the username or password was wrong.

---

## Task 3: Find Available Equipment

*Who performs this task:* Borrowers, custodians, and administrators.

1. Open the **Dashboard** (`/dashboard`).
2. Use the filter bar above the Equipment Overview table:
   - Type a keyword in the **Search** box (matches name, description, or category).
   - Select a **Category** from the dropdown (for example, `Laptops`, `Projectors`, `Audio/Visual`, `Electronics`, or `General`).
   - Select a **Status** (`Available`, `Borrowed`, `Maintenance`, or `Retired`).
3. Click **Filter**.
4. To reset the list, click the **`×`** button (or **Clear filters** when no results match).

**Expected result:** The table updates to display only matching equipment items along with live available stock counts (`available / total`).

![Screenshot: Searching and filtering equipment with special characters](../evidence/TC-08-special-chars-search.png)

---

## Task 4: Submit a Borrowing Request (Borrower)

*Who performs this task:* Student borrowers.

1. Find an item with status **Available** and stock greater than `0` on the **Dashboard**.
2. Enter the **Quantity** you need (`1` up to the available stock shown).
3. Choose a **Due date** (`YYYY-MM-DD`) set to today or a future date.
4. Enter a clear **Purpose** (at least 5 meaningful letters—for example, `CS301 capstone presentation`). Repeated characters or keyboard-row gibberish such as `asdfgh` are rejected.
5. Click **Request**.

**Expected result:** The page reloads with a confirmation banner listing your requested quantity and equipment name. Your request appears under **My borrowing requests** with status **pending**. If an input is invalid, the form stays on the page (HTTP `422`), displays the exact error message, and keeps what you typed so you can correct it quickly.

![Screenshot: Submitting a valid multi-unit borrowing request](../evidence/TC-02-borrow-request.png)

*(If you enter a past due date, the error alert looks like `../evidence/TC-10-past-due-date.png`.)*

---

## Task 5: Check the Status of Your Requests (Borrower)

*Who performs this task:* Student borrowers.

1. Open the **Dashboard** (`/dashboard`) and scroll to **My borrowing requests**.
2. Review the equipment name, category, quantity, purpose, due date, and status badge:
   - **pending** — waiting for a custodian to approve or reject.
   - **approved** — checked out to you; return the item by the due date (late items display an **Overdue** badge).
   - **returned** — checked back in by a custodian.
   - **rejected** — declined by a custodian.
3. Click a request link (or visit `/requests/<id>`) to view your full request detail record. You can view only your own requests.

**Expected result:** Your request history displays accurately with live due-date and overdue indicators. Attempting to open another borrower's request ID returns `404 Page Not Found`.

---

## Task 6: Add or Edit Equipment in Inventory (Custodian & Admin)

*Who performs this task:* Custodians and administrators.

1. Click **Inventory** in the navigation bar (or **Manage inventory** on the **Dashboard**).
2. **To add a new item:**
   - Fill in **Name**, optional **Description**, **Category**, **Qty** (`1` or more), and initial **Status** (`available`, `maintenance`, or `retired`).
   - Click **Add**.
3. **To edit an existing item:**
   - Change the inline fields (**Name**, **Category**, **Description**, **Quantity**, or **Status**) in the item's row.
   - Click **Save**.

**Expected result:** A green confirmation banner confirms the addition or update, and the updated row displays immediately. You cannot lower quantity below the number of units currently borrowed, and you cannot set an item with active loans to `maintenance` or `retired`.

---

## Task 7: Delete an Unused Equipment Item (Admin Only)

*Who performs this task:* Administrators only.

1. Open **Inventory** (`/inventory`).
2. Click **Delete** on the row of an unused equipment item.
3. Read the item name inside the **Confirm equipment deletion** dialog.
4. Click **Delete permanently** (or click **Cancel** / press `Escape` to keep the item).

**Expected result:** If the item has **no** borrowing history, it is removed permanently. If the item **has** any borrowing history (`pending`, `approved`, `returned`, or `rejected`), deletion is blocked to preserve the audit trail—set its status to **retired** and click **Save** instead.

![Screenshot: Delete confirmation modal](../evidence/TC-12-delete-modal.png)

*(Blocked delete message when history exists: `../evidence/TC-12-delete-blocked.png`.)*

---

## Task 8: Approve, Reject, or Record Returns (Custodian & Admin)

*Who performs this task:* Custodians and administrators.

1. Click **Requests** in the navigation bar to open `/admin/requests`.
2. **To review pending requests:**
   - Check the borrower, equipment, requested **Qty** versus available stock, **Purpose**, and **Due date**.
   - Click **Approve** to check out the item. When remaining available stock reaches `0`, the item automatically changes to **borrowed**.
   - Or click **Reject** to decline the request and move it to History.
3. **To record a returned loan:**
   - Find the loan under **Active loans** (late loans carry a red **Overdue** badge).
   - Click **Mark returned**.

**Expected result:** A confirmation banner updates the remaining stock count. Marking a loan returned stamps `returned_at`, moves the record to **History**, and flips a **borrowed** item back to **available** as soon as available stock is above `0`.

---

## Task 9: Search Borrowing History and Export CSV (Custodian & Admin)

*Who performs this task:* Custodians and administrators.

1. Click **History** in the navigation bar (`/history`).
2. Narrow records using the **Search** box (borrower, email, equipment, category, or purpose), **Category** dropdown, and **Status** dropdown (`returned` or `rejected`).
3. Click **Filter**.
4. Click **Export CSV** in the top-right header.

**Expected result:** Your browser downloads `equipment-borrowing-history.csv` containing **only** the records matching your active filters. Spreadsheet formula characters (`=`, `+`, `-`, `@`) are safely neutralized with a leading apostrophe so the file opens securely in spreadsheet tools.

![Screenshot: Returned borrowing history log](../evidence/TC-03-history-returned.png)

---

## Troubleshooting

| Problem / Message | Likely Cause | What to Do |
| --- | --- | --- |
| `Invalid username or password.` | Mistyped username/email or password, or account not created yet | Re-check spelling (usernames are case-insensitive; passwords are case-sensitive). New borrowers can click **Create an account**. |
| `Too many attempts. Try again in 15 minutes.` | Login (`10 / 15 min`) or registration (`15 / 15 min`) rate limit triggered | Wait 15 minutes before trying again, and verify credentials carefully before submitting. |
| `403 Access Denied — security token (CSRF) is invalid or has expired` | Your browser tab sat open past session expiry or a form was submitted without a valid token | Go back, reload the page, and submit the form again. |
| `403 Access Denied — You do not have permission to access this page` | A borrower account tried to open a custodian or administrator route (`/inventory`, `/admin/requests`, `/history`) | Return to the **Dashboard**. If you need staff access, contact your department administrator. |
| `404 Page Not Found` | Mistyped URL, deleted item, or a borrower trying to view another user's request ID | Check the address or click **Back to Dashboard**. |
| `Please enter a clear, meaningful purpose of borrowing...` | Purpose contains too few letters, repeated characters, or keyboard-row mash (e.g., `asdfgh`) | Write a brief, clear reason (at least 5 meaningful letters, such as `Lab 2 circuit demo`). |
| `Requested quantity exceeds available stock.` | Another loan already checked out some or all units | Lower your requested quantity to the available stock shown or wait for active loans to be returned. |
| `Equipment with borrowing history cannot be deleted.` | Audit trail protection prevents removing items referenced by past or active requests | Change the item's status to **retired** and click **Save** instead. |
| Dark mode resets after clearing browser storage | Theme choice is stored locally in `localStorage` | Click the theme toggle button again to restore your preferred mode. |

---

## Accessibility & Responsive Evidence

- **Dark mode desktop view:** `../evidence/TC-18-a11y-dark-desktop.png`
- **Mobile `390×844` light view:** `../evidence/TC-18-a11y-mobile-light.png`
- **200% zoom & greyscale captures:** `../evidence/a11y-200-zoom.png`, `../evidence/a11y-greyscale.png`
- **Lighthouse Accessibility report:** `../evidence/lighthouse-after.png`
