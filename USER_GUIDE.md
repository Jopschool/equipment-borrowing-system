# Equipment Borrowing System — User Guide

Welcome to the **Equipment Borrowing System**. This guide walks **Student Borrowers** and **Admins / Custodians** through every feature step by step.

---

## Roles at a Glance

| Role | What You Can Do |
| --- | --- |
| **Student Borrower** (`borrower`) | Self-register an account, search/filter available equipment, submit borrowing requests with quantity/due date/purpose, and track personal request statuses and due dates. |
| **Custodian** (`custodian`) | View dashboard & overdue metrics, add/edit equipment categories/quantities/statuses, approve or reject pending requests, mark active loans returned, filter borrowing history, and export history to CSV. |
| **Administrator** (`admin`) | Everything a Custodian can do, plus permanently deleting unused equipment items (via confirmation modal) and managing privileged accounts via server scripts. |

---

## Appearance & Accessibility Tips (All Users)

- **Dark / Light Mode**: Click the **Dark / Light** toggle button in the top-right corner of the navigation bar (or top-right corner on the Login/Register pages). Your preference is saved automatically in your browser.
- **Keyboard Navigation**: Press `Tab` on any page to reveal the **Skip to main content** shortcut and navigate forms, filters, tables, and modals with clear focus outlines.
- **Mobile Devices**: All tables scroll smoothly horizontally inside responsive containers so layouts stay clean on phones and tablets.

---

## Guide for Student Borrowers

### 1. Creating Your Account
1. Open the application in your browser; you will arrive at the **Sign in** page (`/login`).
2. Click **Create an account** below the login button to open `/register`.
3. Fill in:
   - **Username** (3–50 characters; letters, numbers, spaces, or `. _ - @`).
   - **Email address** (must be a valid email not already registered).
   - **Password** (minimum **8 characters**).
   - **Confirm password** (must match your password).
4. Click **Create account**. You will be signed in automatically as a **Borrower** and taken to the Dashboard.

### 2. Signing In & Out
- On `/login`, enter either your **Username** or your **Email address** along with your password, then click **Log in**.
- To sign out, click your account menu in the top-right corner of the navigation bar and select **Log out**.

### 3. Searching & Filtering Equipment
On the **Dashboard** (`/dashboard`), use the filter bar above the Equipment Overview table:
- **Search box**: Type keywords matching an equipment name, description, or category (e.g., `Dell`, `HDMI`, `Laptops`).
- **Category dropdown**: Narrow results to a specific category (e.g., `Laptops`, `Projectors`, `Audio/Visual`, `Electronics`, `General`).
- **Status dropdown**: Filter by `Available`, `Borrowed`, `Maintenance`, or `Retired`.
- Click **Filter** to apply, or click the **`×`** button to clear all filters.

### 4. Submitting a Borrowing Request
Next to any equipment item with **Available** status and stock greater than `0`:
1. **Quantity**: Enter how many units you need (`1` up to the currently available stock shown in the **Stock** column).
2. **Due date**: Pick today or a future return date (`YYYY-MM-DD`). Past dates are automatically rejected.
3. **Purpose of borrowing**: Enter a clear, meaningful reason (at least 5 meaningful letters—for example, `CS101 capstone presentation` or `Physics lab circuit test`). Empty entries, numbers/symbols only, or gibberish text are rejected with a clear alert message.
4. Click **Request**.

> **Note:** You can hold one active (`pending` or `approved`) request per equipment item at a time. If you need multiple units of the same item, enter the full quantity in one request.

### 5. Tracking Your Requests & Overdue Notices
Scroll down to **My borrowing requests** on `/dashboard` to see:
- The equipment name, category, requested quantity, and purpose.
- Submission timestamp and **Due date**.
- Live **Status**:
  - `pending` — awaiting custodian review.
  - `approved` — checked out to you (return by the due date; late items show an **Overdue** badge).
  - `returned` — checked back in by a custodian.
  - `rejected` — request was not approved.

---

## Guide for Admins & Custodians

### 1. Monitoring Dashboard Metrics
The **Dashboard** (`/dashboard`) displays five live system-wide summary cards:
- **Total items**: Total cataloged equipment entries.
- **Available**: Equipment entries currently open for borrowing (available stock > 0).
- **Borrowed**: Equipment entries whose entire stock is currently checked out (`0` available).
- **Maintenance**: Equipment temporarily unavailable for servicing.
- **Overdue**: Total count of active approved loans whose due date has passed. Overdue items are also highlighted with a red **Overdue** badge in both the Dashboard table and the Active Loans list.

### 2. Managing Inventory (`/inventory`)
Click **Inventory** in the top navigation bar (or **Manage inventory** on the Dashboard):
- **Add new equipment**:
  1. Enter **Name**, optional **Description**, choose a **Category** (e.g., `Laptops`, `Projectors`, `Audio/Visual`, `Electronics`, `General`), set **Qty** (`>= 1`), and choose initial **Status** (`available`, `maintenance`, or `retired`).
  2. Click **Add**.
- **Search & filter inventory**: Use the search bar, category dropdown, and status dropdown to locate items quickly.
- **Edit existing equipment**:
  1. Modify the inline inputs for **Name**, **Category**, **Description**, **Quantity**, or **Status** in the item's row.
  2. Click **Save**.
  3. **Stock guardrails**:
     - You cannot reduce total quantity below the number of units currently checked out on active loans.
     - While active loans exist, status is managed automatically (`available` if remaining stock > 0, `borrowed` if remaining stock = 0). Increasing total quantity on a fully `borrowed` item automatically makes the newly added units `available`.
- **Delete equipment (Admin only)**:
  1. Click **Delete** on the item row.
  2. Review the equipment name inside the **Confirm equipment deletion** modal and click **Delete permanently** (or **Cancel**).
  3. Items with existing borrowing history cannot be deleted to preserve audit integrity—set their status to **retired** instead.

### 3. Processing Borrowing Requests & Returns (`/admin/requests`)
Click **Requests** in the navigation bar:
- **Pending requests**:
  - Review the borrower, equipment + category, requested **Qty** vs. live available stock (`avail / total`), **Purpose**, and **Due date**.
  - Click **Approve** to check out the requested quantity. If remaining stock reaches `0`, the item's status automatically switches to `borrowed`. If remaining stock is still above `0`, the item stays `available` for other borrowers.
  - Click **Reject** to decline a pending request (moves it to History).
- **Active loans**:
  - Displays all currently checked-out loans (including partial multi-unit loans) and flags late loans with an **Overdue** badge.
  - Click **Mark returned** when the borrower returns the equipment. Stock is restored immediately, and if the item was marked `borrowed`, its status automatically flips back to `available`.

### 4. Auditing History & Exporting to CSV (`/history`)
Click **History** in the navigation bar to view all `returned` and `rejected` requests:
1. Use the **Search** input (matches borrower username/email, equipment name, category, or purpose), **Category** dropdown, and **Status** dropdown (`Returned` / `Rejected`) to filter the audit log.
2. Click **Export CSV** in the page header to download `equipment-borrowing-history.csv`.
   - The export automatically respects your active search, category, and status filters.
   - All CSV cells are properly quoted and sanitized against spreadsheet formula injection so reports open safely in Excel, Google Sheets, and LibreOffice Calc.

---

## Troubleshooting & Access Messages

- **403 Access Denied**: Shown when a borrower attempts to visit custodian/admin pages (`/inventory`, `/admin/requests`, `/history`, `/history/export`) or if a form's security token (CSRF) expired. Return to the Dashboard or reload the form page and try again.
- **404 Page Not Found**: Shown when visiting an unrecognized URL. Use the **Back to Dashboard** or **Sign in** buttons to return cleanly.
