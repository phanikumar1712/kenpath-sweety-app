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
