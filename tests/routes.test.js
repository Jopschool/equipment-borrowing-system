'use strict';

const request = require('supertest');
const app = require('../app');
const { db } = require('../config/database');
const { csrfFrom, loginAs } = require('./helpers/session');

function futureDate(daysAhead = 14) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

describe('HTTP routes and authorization', () => {
  let b1Agent;
  let b2Agent;
  let custodianAgent;
  let adminAgent;
  const dueDate = futureDate(14);

  beforeAll(async () => {
    b1Agent = await loginAs('b1@test.campus.edu');
    b2Agent = await loginAs('b2@test.campus.edu');
    custodianAgent = await loginAs('c1@test.campus.edu');
    adminAgent = await loginAs('admin@test.campus.edu');
  });

  afterAll(() => {
    if (db && db.open) {
      db.close();
    }
  });

  it('GET /health returns 200 { status: "ok" }', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('redirects anonymous access to protected routes to /login', async () => {
    const res = await request(app)
      .get('/dashboard')
      .set('Accept', 'text/html');
    expect([302, 303]).toContain(res.status);
    expect(res.headers.location).toBe('/login');
  });

  it('returns 404 without leaking data when borrower2 accesses borrower1 request #7', async () => {
    const res = await b2Agent
      .get('/requests/7')
      .set('Accept', 'text/html');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('Capstone projector defense');
    expect(res.text).not.toContain('Epson EB-X49 Projector');
    expect(res.text).not.toContain('b1@test.campus.edu');
  });

  it('allows borrower1 to view their own request #7', async () => {
    const res = await b1Agent
      .get('/requests/7')
      .set('Accept', 'text/html');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Capstone projector defense');
    expect(res.text).toContain('Epson EB-X49 Projector');
  });

  it('shows a helpful empty state for borrower2 who has zero requests', async () => {
    const res = await b2Agent
      .get('/dashboard')
      .set('Accept', 'text/html');
    expect(res.status).toBe(200);
    expect(res.text).toContain('You haven’t submitted any borrowing requests yet.');
  });

  it('refuses borrower1 access to /inventory and /history with 403', async () => {
    const invRes = await b1Agent.get('/inventory').set('Accept', 'text/html');
    expect(invRes.status).toBe(403);
    expect(invRes.text).toContain('Access Denied');

    const histRes = await b1Agent.get('/history').set('Accept', 'text/html');
    expect(histRes.status).toBe(403);
    expect(histRes.text).toContain('Access Denied');
  });

  it('allows admin to access /inventory and custodian to access /history', async () => {
    const invRes = await adminAgent.get('/inventory').set('Accept', 'text/html');
    expect(invRes.status).toBe(200);
    expect(invRes.text).toContain('Dell Latitude 5440');

    const histRes = await custodianAgent.get('/history').set('Accept', 'text/html');
    expect(histRes.status).toBe(200);
    expect(histRes.text).toContain('Borrowing history');
  });

  it('rejects POST borrow request with missing or invalid CSRF token (403)', async () => {
    const missingRes = await b1Agent
      .post('/request-borrow/1')
      .set('Accept', 'text/html')
      .type('form')
      .send({
        quantity: '1',
        due_date: dueDate,
        purpose: 'CS301 robotics lab demo',
      });
    expect(missingRes.status).toBe(403);
    expect(missingRes.text).toContain('CSRF');

    const invalidRes = await b1Agent
      .post('/request-borrow/1')
      .set('Accept', 'text/html')
      .type('form')
      .send({
        _csrf: 'invalid-csrf-token-value',
        quantity: '1',
        due_date: dueDate,
        purpose: 'CS301 robotics lab demo',
      });
    expect(invalidRes.status).toBe(403);
    expect(invalidRes.text).toContain('CSRF');
  });

  it('returns 422 on invalid borrow request (below-min purpose), shows exact error, and preserves typed input', async () => {
    const csrf = await csrfFrom(b1Agent, '/dashboard');
    const res = await b1Agent
      .post('/request-borrow/1')
      .set('Accept', 'text/html')
      .type('form')
      .send({
        _csrf: csrf,
        quantity: '2',
        due_date: dueDate,
        purpose: 'Demo',
      });

    expect(res.status).toBe(422);
    expect(res.text).toContain(
      'Purpose of borrowing must include at least 5 meaningful letters (not just numbers or symbols).',
    );
    expect(res.text).toContain('value="Demo"');
    expect(res.text).toContain(`value="${dueDate}"`);
    expect(res.text).toContain('value="2"');
  });

  it('returns 422 on keyboard-row gibberish purpose (DEF-007) and preserves typed input', async () => {
    const csrf = await csrfFrom(b1Agent, '/dashboard');
    const res = await b1Agent
      .post('/request-borrow/1')
      .set('Accept', 'text/html')
      .type('form')
      .send({
        _csrf: csrf,
        quantity: '1',
        due_date: dueDate,
        purpose: 'asdfgh',
      });

    expect(res.status).toBe(422);
    expect(res.text).toContain(
      'Please enter a clear, meaningful purpose of borrowing (avoid repeated characters or gibberish).',
    );
    expect(res.text).toContain('value="asdfgh"');
  });

  it('returns 303 PRG redirect on valid borrow request', async () => {
    const csrf = await csrfFrom(b1Agent, '/dashboard');
    const res = await b1Agent
      .post('/request-borrow/1')
      .set('Accept', 'text/html')
      .type('form')
      .send({
        _csrf: csrf,
        quantity: '2',
        due_date: dueDate,
        purpose: 'CS301 robotics showcase presentation',
      });

    expect(res.status).toBe(303);
    expect(res.headers.location).toContain('/dashboard?success=');
    expect(decodeURIComponent(res.headers.location)).toContain('Dell Latitude 5440');
  });
});
