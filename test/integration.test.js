const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { connectDatabase } = require('../src/db');
const { createApp } = require('../src/app');

test('end-to-end REST flows on a fresh, disposable MongoDB database', { timeout: 30000 }, async t => {
  const uri = process.env.TEST_MONGODB_URI;
  assert.ok(uri, 'Set TEST_MONGODB_URI to a disposable MongoDB test instance.');
  const { db, client, database } = await connectDatabase(uri, 'financesafee_test_' + Date.now());
  t.after(async () => { try { await database.dropDatabase(); } finally { await client.close(); } });
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;

  async function req(path, method = 'GET', data, cookie) {
    const headers = {};
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
    return { status: res.status, cookie: res.headers.get('set-cookie'), data: res.status === 204 ? null : await res.json() };
  }
  assert.equal((await fetch(base)).status, 200);
  assert.equal((await fetch(base + '/app.js')).status, 200);
  assert.equal((await req('/api/health')).status, 200);
  assert.equal((await req('/api/dashboard')).status, 401);
  assert.equal((await req('/api/auth/login', 'POST')).status, 415);

  const creds = { name: 'Example Student', email: 'student@example.invalid', password: 'demo-only-secret' };
  const registered = await req('/api/auth/register', 'POST', creds);
  assert.equal(registered.status, 201);
  assert.match(registered.cookie, /HttpOnly/);
  assert.match(registered.cookie, /SameSite=Strict/);
  const cookie = registered.cookie.split(';')[0];
  assert.equal((await req('/api/auth/register', 'POST', creds)).status, 409);
  assert.equal((await req('/api/auth/login', 'POST', { ...creds, password: 'wrong-demo-value' })).status, 401);
  assert.equal((await req('/api/auth/login', 'POST', creds)).status, 200);
  assert.equal((await req('/api/me', 'GET', undefined, cookie)).data.name, creds.name);
  const stored = await db.users.findOne({ email: creds.email });
  assert.equal(stored.password, undefined);
  assert.notEqual(stored.passwordHash, creds.password);
  assert.equal(await db.sessions.countDocuments({ tokenHash: cookie.split('=')[1] }), 0);

  const scan = await req('/api/scans', 'POST', { message: 'Urgent KYC: confirm your OTP immediately.' }, cookie);
  assert.equal(scan.status, 201);
  assert.equal(scan.data.level, 'Critical');
  const history = await req('/api/scans', 'GET', undefined, cookie);
  assert.equal(history.data.length, 1);
  assert.equal(history.data[0].message, undefined);

  const day = new Date().toISOString().slice(0, 10);
  const payload = { merchant: 'Example', type: 'expense', amount: '450.00', category: 'Food', date: day };
  assert.equal((await req('/api/transactions', 'POST', { ...payload, amount: -5 }, cookie)).status, 400);
  for (let i = 0; i < 3; i++) assert.equal((await req('/api/transactions', 'POST', payload, cookie)).status, 201);
  const expense = await req('/api/transactions', 'POST', { ...payload, amount: '2500' }, cookie);
  assert.equal(expense.status, 201);
  assert.equal(expense.data.flagged, true);
  assert.equal((await req('/api/budgets', 'PUT', { category: 'Food', limit: '1500' }, cookie)).status, 200);
  assert.equal((await req('/api/budgets', 'PUT', { category: 'Food', limit: '1600' }, cookie)).status, 200);
  assert.equal(await db.budgets.countDocuments(), 1);
  const summary = await req('/api/dashboard', 'GET', undefined, cookie);
  assert.equal(summary.data.expense, 385000);
  assert.equal(summary.data.alerts.length, 1);
  assert.equal(summary.data.budgetStatus[0].limit, 160000);
  const url = '/api/transactions/' + expense.data._id;
  assert.equal((await req(url + '/review', 'PATCH', {}, cookie)).status, 204);
  assert.equal((await req('/api/dashboard', 'GET', undefined, cookie)).data.alerts.length, 0);
  assert.equal((await req(url, 'PUT', { ...payload, amount: '2600' }, cookie)).data.amount, 260000);

  const second = await req('/api/auth/register', 'POST', { ...creds, email: 'other@example.invalid' });
  const otherCookie = second.cookie.split(';')[0];
  assert.equal((await req('/api/transactions', 'GET', undefined, otherCookie)).data.length, 0);
  assert.equal((await req(url, 'PUT', payload, otherCookie)).status, 404);
  assert.equal((await req(url, 'DELETE', {}, otherCookie)).status, 404);
  assert.equal((await req(url, 'DELETE', {}, cookie)).status, 204);
  const goal = await req('/api/goals', 'POST', { name: 'Book fund', target: '1000', saved: '100', deadline: '2027-06-01' }, cookie);
  const goalPath = '/api/goals/' + goal.data._id;
  assert.equal(goal.status, 201);
  assert.equal((await req(goalPath, 'PATCH', { saved: '200' }, otherCookie)).status, 404);
  assert.equal((await req(goalPath, 'PATCH', { saved: '200' }, cookie)).status, 204);
  assert.equal((await req('/api/goals', 'GET', undefined, cookie)).data[0].saved, 20000);
  assert.equal((await req(goalPath, 'DELETE', {}, cookie)).status, 204);
  assert.equal((await req('/api/budgets/Food', 'DELETE', {}, cookie)).status, 204);
  assert.equal((await req('/api/reports', 'POST', { channel: 'Email', type: 'Suspicious link' }, cookie)).status, 201);
  assert.equal((await req('/api/reports', 'GET', undefined, otherCookie)).data.length, 0);
  assert.equal((await req('/api/quiz', 'GET', undefined, cookie)).data[0].correct, undefined);
  assert.equal((await req('/api/quiz', 'POST', { answers: [1, 0, 2] }, cookie)).data.score, 3);
  assert.equal((await req('/api/simulator', 'POST', { principal: '1000', monthly: '500', rate: '0', months: 12 }, cookie)).data.finalAmount, 700000);
  assert.equal((await req('/api/auth/logout', 'POST', {}, cookie)).status, 204);
  assert.equal((await req('/api/me', 'GET', undefined, cookie)).status, 401);
});
