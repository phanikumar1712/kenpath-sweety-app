process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://sweety:sweety@localhost:5432/sweety_test';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, initDb } = require('../src/index');
const { pool } = require('../src/db');

const BASE = 'http://127.0.0.1:4101';
let server;

async function req(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function register(email, password = 'Password1') {
  const { status, data } = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Test User', email, password },
  });
  assert.equal(status, 201, `register ${email}: ${JSON.stringify(data)}`);
  return data;
}

before(async () => {
  await initDb();
  await pool.query('TRUNCATE readings, users RESTART IDENTITY CASCADE');
  server = app.listen(4101);
  await new Promise((resolve) => server.once('listening', resolve));
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('health check', async () => {
  const { status, data } = await req('/api/health');
  assert.equal(status, 200);
  assert.equal(data.status, 'ok');
});

test('auth: register, duplicate email, login, wrong password', async () => {
  const { token } = await register('alice@example.com');
  assert.ok(token);

  const dup = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice 2', email: 'alice@example.com', password: 'Password1' },
  });
  assert.equal(dup.status, 400);

  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'Password1' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);

  const bad = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'WrongPass1' },
  });
  assert.equal(bad.status, 401);
});

test('auth: protected routes reject requests without a token', async () => {
  const { status } = await req('/api/readings');
  assert.equal(status, 401);
});

test('readings: add, list, edit, delete, and user isolation', async () => {
  const a = await register('reader-a@example.com');
  const b = await register('reader-b@example.com');

  const created = await req('/api/readings', {
    token: a.token,
    method: 'POST',
    body: { date: '2026-10-15', slot: 'morning', value: 100 },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.reading.value, 100);
  assert.equal(created.data.reading.slotLabel, 'Morning');
  const id = created.data.reading.id;

  const bList = await req('/api/readings?date=2026-10-15', { token: b.token });
  assert.equal(bList.data.readings.length, 0);

  const edited = await req(`/api/readings/${id}`, {
    token: a.token,
    method: 'PUT',
    body: { value: 110 },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.reading.value, 110);

  const deleted = await req(`/api/readings/${id}`, { token: a.token, method: 'DELETE' });
  assert.equal(deleted.status, 204);

  const afterDelete = await req('/api/readings?date=2026-10-15', { token: a.token });
  assert.equal(afterDelete.data.readings.length, 0);
});

test('validation: exact error messages', async () => {
  const { token } = await register('validator@example.com');
  const date = '2026-10-15';

  const cases = [
    [{ date, slot: 'morning' }, 'Please enter a glucose value.'],
    [{ date, slot: 'morning', value: 39 }, 'Value must be between 40 and 600 mg/dl.'],
    [{ date, slot: 'morning', value: 601 }, 'Value must be between 40 and 600 mg/dl.'],
    [{ date, slot: 'morning', value: 120.5 }, 'Value must be between 40 and 600 mg/dl.'],
    [{ date: '2999-01-01', slot: 'morning', value: 120 }, 'Date cannot be in the future.'],
  ];
  for (const [body, expected] of cases) {
    const { status, data } = await req('/api/readings', { token, method: 'POST', body });
    assert.equal(status, 400, JSON.stringify(body));
    assert.equal(data.error, expected);
  }

  await req('/api/readings', { token, method: 'POST', body: { date, slot: 'after_lunch', value: 120 } });
  const dup = await req('/api/readings', { token, method: 'POST', body: { date, slot: 'after_lunch', value: 130 } });
  assert.equal(dup.status, 400);
  assert.equal(dup.data.error, 'You already have an After lunch reading for this date.');

  await req('/api/readings', { token, method: 'POST', body: { date, slot: 'morning', value: 100 } });
  await req('/api/readings', { token, method: 'POST', body: { date, slot: 'after_breakfast', value: 140 } });
  await req('/api/readings', { token, method: 'POST', body: { date, slot: 'after_dinner', value: 115 } });
  const { data: list } = await req('/api/readings?date=2026-10-15', { token });
  const morning = list.readings.find((r) => r.slot === 'morning');
  const editDup = await req(`/api/readings/${morning.id}`, {
    token,
    method: 'PUT',
    body: { slot: 'after_lunch' },
  });
  assert.equal(editDup.status, 400);
  assert.equal(editDup.data.error, 'You already have an After lunch reading for this date.');
});

test('reports: daily, month-to-date and previous month math', async () => {
  const { token } = await register('reporter@example.com');
  const add = (date, slot, value) =>
    req('/api/readings', { token, method: 'POST', body: { date, slot, value } });

  await add('2026-10-15', 'morning', 100);
  await add('2026-10-15', 'after_breakfast', 140);
  await add('2026-10-15', 'after_lunch', 130);
  await add('2026-10-03', 'morning', 110);
  await add('2026-10-10', 'morning', 120);
  await add('2026-09-20', 'morning', 90);
  await add('2026-09-25', 'morning', 150);

  const { status, data } = await req('/api/reports?date=2026-10-15', { token });
  assert.equal(status, 200);

  assert.deepEqual(data.daily, {
    start: '2026-10-15',
    end: '2026-10-15',
    count: 3,
    highest: 140,
    lowest: 100,
    average: 123.3,
    readings: data.daily.readings,
  });
  assert.equal(data.daily.readings.length, 3);

  assert.equal(data.monthToDate.start, '2026-10-01');
  assert.equal(data.monthToDate.end, '2026-10-15');
  assert.equal(data.monthToDate.count, 5);
  assert.equal(data.monthToDate.highest, 140);
  assert.equal(data.monthToDate.lowest, 100);
  assert.equal(data.monthToDate.average, 120);

  assert.equal(data.monthly.start, '2026-09-01');
  assert.equal(data.monthly.end, '2026-09-30');
  assert.equal(data.monthly.count, 2);
  assert.equal(data.monthly.highest, 150);
  assert.equal(data.monthly.lowest, 90);
  assert.equal(data.monthly.average, 120);

  const empty = await req('/api/reports?date=2026-10-20', { token });
  assert.equal(empty.data.daily.count, 0);
  assert.equal(empty.data.daily.highest, null);
  assert.equal(empty.data.daily.average, null);
});

test('pagination: GET /readings honours page and limit', async () => {
  const { token } = await register('pager@example.com');
  for (let i = 1; i <= 25; i++) {
    const day = String(i).padStart(2, '0');
    const { status } = await req('/api/readings', {
      token,
      method: 'POST',
      body: { date: `2026-10-${day}`, slot: 'morning', value: 100 + i },
    });
    assert.equal(status, 201);
  }
  const page1 = await req('/api/readings?page=1&limit=20', { token });
  assert.equal(page1.data.readings.length, 20);
  assert.equal(page1.data.total, 25);
  assert.equal(page1.data.totalPages, 2);
  const page2 = await req('/api/readings?page=2&limit=20', { token });
  assert.equal(page2.data.readings.length, 5);
  assert.equal(page2.data.page, 2);
});
