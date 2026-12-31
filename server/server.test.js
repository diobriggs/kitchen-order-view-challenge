// Runs the real server against a temporary database. kitchen.db is never opened.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sqlite3 from 'sqlite3';

const PORT = 3101;
const API = `http://localhost:${PORT}/api/orders`;
const serverDir = dirname(fileURLToPath(import.meta.url));
const tempDir = mkdtempSync(join(tmpdir(), 'kitchen-test-'));
const DB_PATH = join(tempDir, 'test.db');
let server;

async function execSql(sql) {
  const db = new sqlite3.Database(DB_PATH);
  await new Promise((resolve, reject) => db.exec(sql, (err) => (err ? reject(err) : resolve())));
  await new Promise((resolve) => db.close(resolve));
}

async function startServer() {
  server = spawn(process.execPath, ['server.js'], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(PORT), DB_PATH },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  let output = '';
  for await (const chunk of server.stdout.iterator({ destroyOnReturn: false })) {
    output += chunk;
    if (output.includes('Server running')) return;
  }
  throw new Error(`Server did not start: ${output}`);
}

async function stopServer() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, 'exit');
  server.kill();
  await exited;
}

const patch = (id, body) =>
  fetch(`${API}/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const getOrders = async () => (await fetch(API)).json();
const statusOf = async (id) => (await getOrders()).find((order) => order.id === id).status;

before(async () => {
  // Same schema as initDatabase.js.
  await execSql(`
    CREATE TABLE orders (
      id TEXT PRIMARY KEY, orderNumber TEXT NOT NULL,
      orderType TEXT NOT NULL CHECK(orderType IN ('dine-in', 'takeout', 'delivery')),
      status TEXT NOT NULL CHECK(status IN ('pending', 'preparing', 'ready')),
      customerName TEXT, tableNumber TEXT, createdAt TEXT NOT NULL
    );
    CREATE TABLE order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, orderId TEXT NOT NULL, name TEXT NOT NULL,
      quantity INTEGER NOT NULL, modifiers TEXT, specialInstructions TEXT,
      FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
    );
  `);
  await startServer();
});

after(async () => {
  await stopServer();
  rmSync(tempDir, { recursive: true, force: true });
});

test('returns an empty list when there are no orders', async () => {
  const response = await fetch(API);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test('returns orders oldest first with their own items, in the frontend shape', async () => {
  await execSql(`
    INSERT INTO orders VALUES
      ('b', '202', 'takeout', 'preparing', 'Sam', NULL, '2026-01-01T10:05:00.000Z'),
      ('a', '201', 'dine-in', 'pending', NULL, '7', '2026-01-01T10:00:00.000Z'),
      ('c', '203', 'delivery', 'pending', NULL, NULL, '2026-01-01T10:10:00.000Z');
    INSERT INTO order_items (orderId, name, quantity, modifiers, specialInstructions) VALUES
      ('a', 'Burger', 2, '["No Onions","Rare"]', NULL),
      ('b', 'Pad Thai', 1, NULL, 'PEANUT ALLERGY'),
      ('a', 'Fries', 1, 'not json: nut allergy', NULL);
  `);
  assert.deepEqual(await getOrders(), [
    {
      id: 'a', orderNumber: '201', orderType: 'dine-in', status: 'pending', tableNumber: '7',
      createdAt: '2026-01-01T10:00:00.000Z',
      items: [
        { name: 'Burger', quantity: 2, modifiers: ['No Onions', 'Rare'] },
        { name: 'Fries', quantity: 1, modifiers: ['not json: nut allergy'] },
      ],
    },
    {
      id: 'b', orderNumber: '202', orderType: 'takeout', status: 'preparing', customerName: 'Sam',
      createdAt: '2026-01-01T10:05:00.000Z',
      items: [{ name: 'Pad Thai', quantity: 1, specialInstructions: 'PEANUT ALLERGY' }],
    },
    {
      id: 'c', orderNumber: '203', orderType: 'delivery', status: 'pending',
      createdAt: '2026-01-01T10:10:00.000Z', items: [],
    },
  ]);
});

test('rejects invalid requests without changing any data', async () => {
  const original = await getOrders();
  const cases = [
    ['a', { status: 'cooking' }, 400],
    ['a', { status: ['preparing'] }, 400],
    ['a', {}, 400],
    ['a', 'null', 400],
    ['a', '{bad json', 400],
    ['a', { status: 'preparing', pad: 'x'.repeat(20_000) }, 413],
    ['a%20b', { status: 'preparing' }, 400],
    ["a'%20OR%20'1'='1", { status: 'preparing' }, 400],
    ['%zz', { status: 'preparing' }, 400],
    ['missing', { status: 'preparing' }, 404],
    ['a', { status: 'ready' }, 409],
    ['a', { status: 'pending' }, 409],
    ['b', { status: 'pending' }, 409],
  ];
  for (const [id, body, expected] of cases) {
    const response = await patch(id, body);
    const label = `${id} ${JSON.stringify(body).slice(0, 60)}`;
    assert.equal(response.status, expected, label);
    assert.deepEqual(Object.keys(await response.json()), ['error'], label);
  }
  assert.deepEqual(await getOrders(), original);
});

test('only one of many simultaneous identical updates succeeds', async () => {
  const responses = await Promise.all(
    Array.from({ length: 10 }, () => patch('a', { status: 'preparing' }))
  );
  const codes = responses.map((response) => response.status).sort();
  assert.deepEqual(codes, [200, ...Array(9).fill(409)]);
  assert.equal(await statusOf('a'), 'preparing');
  assert.equal(await statusOf('c'), 'pending');
});

test('returns the updated order, and the status survives a restart', async () => {
  const response = await patch('a', { status: 'ready' });
  assert.equal(response.status, 200);
  const order = await response.json();
  assert.equal(order.status, 'ready');
  assert.equal(order.items.length, 2);

  await stopServer();
  await startServer();
  assert.equal(await statusOf('a'), 'ready');
  assert.equal((await getOrders()).length, 3);
});

test('only allows the frontend origin', async () => {
  const allowed = (origin) =>
    fetch(API, { headers: { Origin: origin } }).then((r) => r.headers.get('access-control-allow-origin'));
  assert.equal(await allowed('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(await allowed('http://evil.example'), null);
});

test('hides database details when a query fails', async () => {
  await execSql('DROP TABLE order_items');
  const response = await fetch(API);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Internal server error' });
});
