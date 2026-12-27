'use strict';

const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');

const ROOT = path.resolve(__dirname, '..');
const TEMP_DB = path.join(os.tmpdir(), `ebs-live-test-${process.pid}-${Date.now()}.db`);
const TEST_SECRET = 'automated-test-session-secret-minimum-32-chars-long';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function runScript(scriptRelPath, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, scriptRelPath)], {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { out += d.toString(); });
    child.on('close', (code) => {
      if (code === 0) return resolve(out);
      return reject(new Error(`${scriptRelPath} exited with ${code}: ${out}`));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/login`);
      if (res.status === 200) return;
    } catch (_) {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('Timed out waiting for Express server to start.');
}

class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = '';
  }

  async request(urlPath, { method = 'GET', form = null, headers = {} } = {}) {
    const reqHeaders = { ...headers };
    if (this.cookie) reqHeaders.Cookie = this.cookie;

    let body;
    if (form !== null) {
      reqHeaders['Content-Type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(form).toString();
    }

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers: reqHeaders,
      body,
      redirect: 'manual',
    });

    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const pair = raw.split(';')[0];
      if (pair.startsWith('sid=')) {
        this.cookie = pair;
      }
    }

    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      location: res.headers.get('location') || '',
      text,
    };
  }

  extractCsrf(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    assert(match, 'Expected CSRF hidden input in rendered HTML');
    return match[1];
  }
}

function futureDateString(daysAhead = 7) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const futureDate = futureDateString(10);

  console.log(`\nEquipment Borrowing System — Live End-to-End Test Suite`);
  console.log(`Target: ${baseUrl} (isolated temp DB)\n`);

  // Seed admin user into isolated temp DB (also triggers auto-migrations).
  await runScript('scripts/seed-admin.js', {
    DB_PATH: TEMP_DB,
    ADMIN_USERNAME: 'testadmin',
    ADMIN_PASSWORD: 'AdminPassword123!',
  });

  // Boot Express app against temp DB on ephemeral port.
  const server = spawn(process.execPath, [path.join(ROOT, 'app.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: TEMP_DB,
      SESSION_SECRET: TEST_SECRET,
      NODE_ENV: 'development',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverLogs = '';
  server.stderr.on('data', (d) => { serverLogs += d.toString(); });

  const results = [];
  async function runTest(name, fn) {
    try {
      await fn();
      results.push({ name, passed: true });
      console.log(`  [PASS] ✓ ${name}`);
    } catch (err) {
      results.push({ name, passed: false, error: err });
      console.error(`  [FAIL] ✗ ${name}`);
      console.error(`         ${err.message}`);
    }
  }

  const state = {
    admin: new TestClient(baseUrl),
    student1: new TestClient(baseUrl),
    student2: new TestClient(baseUrl),
    laptopId: null,
    sensorId: null,
    adminCsrf: '',
    student1Csrf: '',
    student2Csrf: '',
  };

  try {
    await waitForServer(baseUrl);

    // 1. Security headers (CSP) & 404 page handling
    await runTest('1. Security headers (CSP) & 404 page handling', async () => {
      const guest = new TestClient(baseUrl);
      const loginRes = await guest.request('/login');
      assert.strictEqual(loginRes.status, 200);
      const csp = loginRes.headers.get('content-security-policy') || '';
      assert(csp.includes("default-src 'self'"), 'Missing default-src self in CSP');
      assert(csp.includes("script-src 'self' https://cdn.jsdelivr.net"), 'Missing strict script-src in CSP');
      assert(!/script-src[^;]*'unsafe-inline'/.test(csp), 'script-src must not allow unsafe-inline');
      assert.strictEqual(loginRes.headers.get('x-frame-options'), 'DENY');
      assert.strictEqual(loginRes.headers.get('x-content-type-options'), 'nosniff');

      const notFoundRes = await guest.request('/this-route-does-not-exist');
      assert.strictEqual(notFoundRes.status, 404);
      assert(notFoundRes.text.includes('Page Not Found'), 'Expected styled 404 page');
      assert(notFoundRes.text.includes('Error 404'), 'Expected Error 404 badge');
    });

    // 2. CSRF rejection (403) on invalid/missing token
    await runTest('2. CSRF rejection (403) on invalid/missing token', async () => {
      const guest = new TestClient(baseUrl);
      await guest.request('/register');

      const missingToken = await guest.request('/register', {
        method: 'POST',
        form: {
          username: 'csrfuser',
          email: 'csrf@test.edu',
          password: 'ValidPassword123',
          confirm_password: 'ValidPassword123',
        },
      });
      assert.strictEqual(missingToken.status, 403);
      assert(missingToken.text.includes('Access Denied'), 'Missing CSRF should render custom 403 page');

      const invalidToken = await guest.request('/register', {
        method: 'POST',
        form: {
          _csrf: 'invalid-csrf-token-value',
          username: 'csrfuser',
          email: 'csrf@test.edu',
          password: 'ValidPassword123',
          confirm_password: 'ValidPassword123',
        },
      });
      assert.strictEqual(invalidToken.status, 403);
      assert(invalidToken.text.includes('Error 403'), 'Invalid CSRF should render custom 403 page');
    });

    // 3. Borrower self-registration + privilege escalation block + short password/duplicate email rejection
    await runTest('3. Borrower self-registration, privilege escalation block & validation', async () => {
      const regPage = await state.student1.request('/register');
      assert.strictEqual(regPage.status, 200);
      const csrf = state.student1.extractCsrf(regPage.text);

      const shortPw = await state.student1.request('/register', {
        method: 'POST',
        form: {
          _csrf: csrf,
          username: 'alice_student',
          email: 'alice@school.edu',
          password: 'short',
          confirm_password: 'short',
        },
      });
      assert.strictEqual(shortPw.status, 400);
      assert(shortPw.text.includes('at least 8 characters'), 'Expected short password rejection');

      // Attempt privilege escalation by submitting role=admin.
      const regOk = await state.student1.request('/register', {
        method: 'POST',
        form: {
          _csrf: csrf,
          username: 'alice_student',
          email: 'Alice@School.edu',
          password: 'StudentPassword1!',
          confirm_password: 'StudentPassword1!',
          role: 'admin',
        },
      });
      assert.strictEqual(regOk.status, 302);
      assert(regOk.location.startsWith('/dashboard'), `Expected redirect to /dashboard, got ${regOk.location}`);

      // Verify DB stored hardcoded borrower role and bcrypt hash.
      const db = new Database(TEMP_DB, { readonly: true });
      const row = db.prepare('SELECT username, email, role, password_hash FROM users WHERE username = ?').get('alice_student');
      db.close();
      assert(row, 'Registered user not found in DB');
      assert.strictEqual(row.role, 'borrower', 'Privilege escalation occurred: role must be borrower');
      assert.strictEqual(row.email, 'alice@school.edu');
      assert(row.password_hash.startsWith('$2b$'), 'Password must be bcrypt-hashed');

      // Duplicate email rejection (case-insensitive) + register second borrower.
      const regPage2 = await state.student2.request('/register');
      const csrf2 = state.student2.extractCsrf(regPage2.text);
      const dupEmail = await state.student2.request('/register', {
        method: 'POST',
        form: {
          _csrf: csrf2,
          username: 'bob_student',
          email: 'ALICE@school.edu',
          password: 'StudentPassword2!',
          confirm_password: 'StudentPassword2!',
        },
      });
      assert.strictEqual(dupEmail.status, 409);
      assert(dupEmail.text.includes('email address already exists'), 'Duplicate email not rejected');

      const regOk2 = await state.student2.request('/register', {
        method: 'POST',
        form: {
          _csrf: csrf2,
          username: 'bob_student',
          email: 'bob@school.edu',
          password: 'StudentPassword2!',
          confirm_password: 'StudentPassword2!',
        },
      });
      assert.strictEqual(regOk2.status, 302);

      const s1Dash = await state.student1.request('/dashboard');
      state.student1Csrf = state.student1.extractCsrf(s1Dash.text);
      const s2Dash = await state.student2.request('/dashboard');
      state.student2Csrf = state.student2.extractCsrf(s2Dash.text);
    });

    // 4. RBAC enforcement
    await runTest('4. RBAC enforcement (borrower blocked with 403 on admin/custodian routes)', async () => {
      const restrictedGets = ['/inventory', '/admin/requests', '/history', '/history/export'];
      for (const route of restrictedGets) {
        const res = await state.student1.request(route);
        assert.strictEqual(res.status, 403, `Expected 403 for borrower on GET ${route}, got ${res.status}`);
        assert(res.text.includes('Access Denied'), `Expected custom 403 page on GET ${route}`);
      }

      const restrictedPost = await state.student1.request('/requests/1/approve', {
        method: 'POST',
        form: { _csrf: state.student1Csrf },
      });
      assert.strictEqual(restrictedPost.status, 403, 'Expected 403 for borrower on POST /requests/1/approve');
    });

    // 5. Admin inventory CRUD + category/quantity updates + delete safeguard on items with history
    await runTest('5. Admin inventory CRUD, category/quantity updates & delete safeguard', async () => {
      const loginGet = await state.admin.request('/login');
      const loginPost = await state.admin.request('/login', {
        method: 'POST',
        form: {
          _csrf: state.admin.extractCsrf(loginGet.text),
          username: 'testadmin',
          password: 'AdminPassword123!',
        },
      });
      assert.strictEqual(loginPost.status, 302);
      assert.strictEqual(loginPost.location, '/dashboard');

      const invPage = await state.admin.request('/inventory');
      assert.strictEqual(invPage.status, 200);
      assert(invPage.text.includes('id="deleteEquipmentModal"'), 'Missing delete confirmation modal on /inventory');
      state.adminCsrf = state.admin.extractCsrf(invPage.text);

      // Reject quantity = 0
      const badQty = await state.admin.request('/inventory', {
        method: 'POST',
        form: {
          _csrf: state.adminCsrf,
          name: 'Invalid Qty Item',
          category: 'Electronics',
          quantity: '0',
          status: 'available',
        },
      });
      assert.strictEqual(badQty.status, 302);
      assert(badQty.location.includes('error='), 'Quantity 0 should be rejected');

      // Add multi-unit Laptops item (qty=3), Electronics sensor item (qty=2), and a temp item to update & delete
      const addLaptop = await state.admin.request('/inventory', {
        method: 'POST',
        form: {
          _csrf: state.adminCsrf,
          name: 'ThinkPad X1 Lab',
          description: '14-inch developer laptop',
          category: 'Laptops',
          quantity: '3',
          status: 'available',
        },
      });
      assert(addLaptop.location.includes('success='), 'Adding ThinkPad X1 Lab failed');

      const addSensor = await state.admin.request('/inventory', {
        method: 'POST',
        form: {
          _csrf: state.adminCsrf,
          name: 'Oscilloscope Kit',
          description: 'Digital lab oscilloscope',
          category: 'Electronics',
          quantity: '2',
          status: 'available',
        },
      });
      assert(addSensor.location.includes('success='), 'Adding Oscilloscope Kit failed');

      const addTemp = await state.admin.request('/inventory', {
        method: 'POST',
        form: {
          _csrf: state.adminCsrf,
          name: 'Disposable Cable',
          description: 'HDMI 2m',
          category: 'General',
          quantity: '1',
          status: 'available',
        },
      });
      assert(addTemp.location.includes('success='), 'Adding Disposable Cable failed');

      const db = new Database(TEMP_DB, { readonly: true });
      state.laptopId = db.prepare("SELECT id FROM equipment WHERE name = 'ThinkPad X1 Lab'").get().id;
      state.sensorId = db.prepare("SELECT id FROM equipment WHERE name = 'Oscilloscope Kit'").get().id;
      const tempId = db.prepare("SELECT id FROM equipment WHERE name = 'Disposable Cable'").get().id;
      db.close();

      // Update category and quantity of temp item
      const updTemp = await state.admin.request(`/inventory/${tempId}/update`, {
        method: 'POST',
        form: {
          _csrf: state.adminCsrf,
          name: 'Disposable Cable',
          description: 'HDMI 3m braided',
          category: 'Audio/Visual',
          quantity: '4',
          status: 'available',
        },
      });
      assert(updTemp.location.includes('success='), 'Updating Disposable Cable failed');

      const db2 = new Database(TEMP_DB, { readonly: true });
      const updated = db2.prepare('SELECT category, quantity FROM equipment WHERE id = ?').get(tempId);
      assert.strictEqual(updated.category, 'Audio/Visual');
      assert.strictEqual(updated.quantity, 4);
      db2.close();

      // Delete unused item succeeds
      const delTemp = await state.admin.request(`/inventory/${tempId}/delete`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(delTemp.location.includes('success='), 'Deleting unused item should succeed');

      // Create history on Oscilloscope Kit (submit & reject), then verify delete safeguard blocks deletion
      const reqSensor = await state.student2.request(`/request-borrow/${state.sensorId}`, {
        method: 'POST',
        form: {
          _csrf: state.student2Csrf,
          due_date: futureDate,
          purpose: 'Signal waveform lab test',
          quantity: '1',
        },
      });
      assert(reqSensor.location.includes('success='), 'Sensor borrow request failed');

      const reqsPage = await state.admin.request('/admin/requests');
      const rejectMatch = reqsPage.text.match(/action="\/requests\/(\d+)\/reject"/);
      assert(rejectMatch, 'Pending sensor request not found');
      const rejRes = await state.admin.request(`/requests/${rejectMatch[1]}/reject`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(rejRes.location.includes('success='), 'Rejecting sensor request failed');

      const blockedDel = await state.admin.request(`/inventory/${state.sensorId}/delete`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(blockedDel.location.includes('error='), 'Item with history must not be deletable');

      const db3 = new Database(TEMP_DB, { readonly: true });
      const stillThere = db3.prepare('SELECT id FROM equipment WHERE id = ?').get(state.sensorId);
      db3.close();
      assert(stillThere, 'Item with history was unexpectedly deleted');
    });

    // 6. Borrow request validation (past due date, gibberish purpose, over-stock quantity)
    await runTest('6. Borrow request validation (past date, gibberish purpose, over-stock)', async () => {
      const invalidSubmissions = [
        { label: 'past due date', due_date: '2020-01-01', purpose: 'Valid lab exercise', quantity: '1' },
        { label: 'invalid date', due_date: '2027-02-30', purpose: 'Valid lab exercise', quantity: '1' },
        { label: 'empty purpose', due_date: futureDate, purpose: '   ', quantity: '1' },
        { label: 'numbers-only purpose', due_date: futureDate, purpose: '12345678', quantity: '1' },
        { label: 'symbols-only purpose', due_date: futureDate, purpose: '!@#$%^&*', quantity: '1' },
        { label: 'gibberish repeated purpose', due_date: futureDate, purpose: 'zzzzzzz', quantity: '1' },
        { label: 'zero quantity', due_date: futureDate, purpose: 'Valid lab exercise', quantity: '0' },
        { label: 'over-stock quantity', due_date: futureDate, purpose: 'Valid lab exercise', quantity: '5' },
      ];

      for (const tc of invalidSubmissions) {
        const res = await state.student1.request(`/request-borrow/${state.laptopId}`, {
          method: 'POST',
          form: {
            _csrf: state.student1Csrf,
            due_date: tc.due_date,
            purpose: tc.purpose,
            quantity: tc.quantity,
          },
        });
        assert.strictEqual(res.status, 302, `${tc.label}: expected 302 redirect`);
        assert(res.location.includes('error='), `${tc.label}: expected error redirect, got ${res.location}`);
      }
    });

    // 7. Full multi-unit borrow -> approve -> stock drop to 0 (borrowed) -> return -> restore (available) + /history
    await runTest('7. Multi-unit borrow -> approve -> 0 (borrowed) -> return -> available + /history', async () => {
      // Student 1 requests 2 of 3 units
      const r1 = await state.student1.request(`/request-borrow/${state.laptopId}`, {
        method: 'POST',
        form: {
          _csrf: state.student1Csrf,
          due_date: futureDate,
          purpose: 'CS301 capstone presentation',
          quantity: '2',
        },
      });
      assert(r1.location.includes('success='), `Student 1 borrow request failed: ${r1.location}`);

      // Admin approves Student 1 (2 of 3) -> status stays 'available'
      let reqPage = await state.admin.request('/admin/requests');
      const approve1Id = reqPage.text.match(/action="\/requests\/(\d+)\/approve"/)[1];
      const a1 = await state.admin.request(`/requests/${approve1Id}/approve`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(a1.location.includes('success='), `Approve 1 failed: ${a1.location}`);

      const db = new Database(TEMP_DB, { readonly: true });
      assert.strictEqual(
        db.prepare('SELECT status FROM equipment WHERE id = ?').get(state.laptopId).status,
        'available',
        'Equipment with 1/3 units remaining should stay available',
      );

      // Student 2 requests final remaining unit (with formula prefix to also verify CSV sanitization in test 9)
      const r2 = await state.student2.request(`/request-borrow/${state.laptopId}`, {
        method: 'POST',
        form: {
          _csrf: state.student2Csrf,
          due_date: futureDate,
          purpose: '=SUM robotics showcase demo',
          quantity: '1',
        },
      });
      assert(r2.location.includes('success='), `Student 2 borrow request failed: ${r2.location}`);

      // Admin approves Student 2 (1 of 1 left) -> stock drops to 0 -> flips to 'borrowed'
      reqPage = await state.admin.request('/admin/requests');
      const approve2Id = reqPage.text.match(/action="\/requests\/(\d+)\/approve"/)[1];
      const a2 = await state.admin.request(`/requests/${approve2Id}/approve`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(a2.location.includes('success='), `Approve 2 failed: ${a2.location}`);

      assert.strictEqual(
        db.prepare('SELECT status FROM equipment WHERE id = ?').get(state.laptopId).status,
        'borrowed',
        'Equipment with 0/3 units remaining must automatically switch to borrowed',
      );

      // Return Student 1's 2 units -> flips back to 'available'
      const ret1 = await state.admin.request(`/requests/${approve1Id}/return`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(ret1.location.includes('success='), `Return 1 failed: ${ret1.location}`);
      assert.strictEqual(
        db.prepare('SELECT status FROM equipment WHERE id = ?').get(state.laptopId).status,
        'available',
        'Equipment must flip back to available when stock is restored above 0',
      );

      // Return Student 2's 1 unit -> full 3/3 restored
      const ret2 = await state.admin.request(`/requests/${approve2Id}/return`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(ret2.location.includes('success='), `Return 2 failed: ${ret2.location}`);
      db.close();

      // Verify both returned transactions appear in /history
      const histPage = await state.admin.request('/history?category=Laptops&status=returned');
      assert.strictEqual(histPage.status, 200);
      assert(histPage.text.includes('CS301 capstone presentation'), 'History missing Student 1 record');
      assert(histPage.text.includes('=SUM robotics showcase demo'), 'History missing Student 2 record');
    });

    // 8. Overdue loan detection & Dashboard overdue metric count
    await runTest('8. Overdue loan detection & Dashboard overdue metric count', async () => {
      // Student 1 borrows Oscilloscope Kit and admin approves it
      const reqRes = await state.student1.request(`/request-borrow/${state.sensorId}`, {
        method: 'POST',
        form: {
          _csrf: state.student1Csrf,
          due_date: futureDate,
          purpose: 'Circuit calibration lab session',
          quantity: '1',
        },
      });
      assert(reqRes.location.includes('success='), 'Borrow request for overdue test failed');

      const reqPage = await state.admin.request('/admin/requests');
      const reqId = reqPage.text.match(/action="\/requests\/(\d+)\/approve"/)[1];
      const apprRes = await state.admin.request(`/requests/${reqId}/approve`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(apprRes.location.includes('success='), 'Approve for overdue test failed');

      // Backdate due_date directly in temp DB to simulate an overdue active loan
      const dbWrite = new Database(TEMP_DB);
      dbWrite.prepare("UPDATE requests SET due_date = '2025-01-01' WHERE id = ?").run(Number(reqId));
      dbWrite.close();

      // Check Dashboard overdue metric and Overdue badge
      const dashRes = await state.admin.request('/dashboard');
      assert.strictEqual(dashRes.status, 200);
      assert(dashRes.text.includes('data-stat="overdue">1<'), 'Dashboard overdue metric should equal 1');
      assert(dashRes.text.includes('status-overdue'), 'Dashboard should render Overdue badge');

      // Check Active Loans page also flags Overdue
      const activeLoansRes = await state.admin.request('/admin/requests');
      assert(activeLoansRes.text.includes('status-overdue'), 'Active loans table should render Overdue badge');

      // Return overdue loan and verify Dashboard overdue metric returns to 0
      const retRes = await state.admin.request(`/requests/${reqId}/return`, {
        method: 'POST',
        form: { _csrf: state.adminCsrf },
      });
      assert(retRes.location.includes('success='), 'Returning overdue loan failed');

      const dashAfter = await state.admin.request('/dashboard');
      assert(dashAfter.text.includes('data-stat="overdue">0<'), 'Dashboard overdue metric should reset to 0 after return');
    });

    // 9. Admin CSV export (/history/export) returns valid text/csv with filtered records & formula neutralization
    await runTest('9. Admin CSV export (/history/export) returns valid sanitized text/csv', async () => {
      const csvRes = await state.admin.request('/history/export?category=Laptops&status=returned');
      assert.strictEqual(csvRes.status, 200);
      const contentType = csvRes.headers.get('content-type') || '';
      const disposition = csvRes.headers.get('content-disposition') || '';
      assert(contentType.includes('text/csv'), `Expected text/csv, got ${contentType}`);
      assert(disposition.includes('equipment-borrowing-history.csv'), `Unexpected Content-Disposition: ${disposition}`);

      const lines = csvRes.text.trim().split(/\r?\n/);
      assert(lines.length >= 3, `Expected header + at least 2 laptop rows, got ${lines.length} lines`);
      assert(lines[0].includes('"Request ID"') && lines[0].includes('"Purpose"'), 'CSV header row malformed');
      assert(csvRes.text.includes('"CS301 capstone presentation"'), 'CSV missing expected Laptop record');
      assert(!csvRes.text.includes('"Oscilloscope Kit"'), 'CSV should respect category=Laptops filter');
      assert(
        csvRes.text.includes('"\'=SUM robotics showcase demo"'),
        'CSV must neutralize leading "=" formula prefix with a single quote',
      );
    });
  } finally {
    server.kill();
    await new Promise((r) => setTimeout(r, 250));
    for (const suffix of ['', '-shm', '-wal']) {
      try {
        if (fs.existsSync(TEMP_DB + suffix)) fs.unlinkSync(TEMP_DB + suffix);
      } catch (_) {
        // Ignore transient lock on Windows cleanup.
      }
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`\nSummary: ${passedCount}/${totalCount} tests passed`);

  if (passedCount !== totalCount) {
    if (serverLogs) console.error('\nServer stderr:\n' + serverLogs);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('\nFatal test harness error:', err);
  process.exit(1);
});
