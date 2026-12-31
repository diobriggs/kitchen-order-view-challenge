import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';

const app = express();
// The defaults are for normal use; the tests override them to run in isolation.
const PORT = Number(process.env.PORT) || 3001;
const DB_PATH = process.env.DB_PATH || './kitchen.db';

const FRONTEND_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const STATUSES = ['pending', 'preparing', 'ready'];
// The status an order must currently have before it can move to the key status.
const REQUIRED_STATUS = { preparing: 'pending', ready: 'preparing' };
const ORDER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const SELECT_ORDERS = `
  SELECT o.id, o.orderNumber, o.orderType, o.status, o.customerName, o.tableNumber, o.createdAt,
         i.id AS itemId, i.name, i.quantity, i.modifiers, i.specialInstructions
  FROM orders o
  LEFT JOIN order_items i ON i.orderId = o.id
`;

// Middleware
app.use(cors({ origin: FRONTEND_ORIGINS, methods: ['GET', 'PATCH'] }));
app.use(express.json({ limit: '10kb' }));

// Database connection. OPEN_READWRITE (without OPEN_CREATE) makes a wrong path
// fail here instead of silently creating an empty database.
const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READWRITE, (err) => {
  if (err) {
    console.error(`Error opening database "${DB_PATH}". Start the server from the server folder.`, err);
    process.exit(1);
  }
  console.log('Connected to SQLite database');
});
db.configure('busyTimeout', 3000);

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

/** Runs a write and resolves with the number of rows changed. */
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this.changes);
    });
  });
}

/** Modifiers are stored as a JSON array in a text column. */
function parseModifiers(text) {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text);
    if (Array.isArray(value)) return value.map(String);
  } catch {
    // Fall through: the text is not JSON.
  }
  // Show unexpected text as-is: a kitchen must never lose a preparation request.
  return [text];
}

/** Groups joined rows (one per item) into the Order shape from src/types.ts. */
function rowsToOrders(rows) {
  const orders = new Map();
  for (const row of rows) {
    if (!orders.has(row.id)) {
      orders.set(row.id, {
        id: row.id,
        orderNumber: row.orderNumber,
        orderType: row.orderType,
        status: row.status,
        items: [],
        createdAt: row.createdAt,
        // undefined fields are left out of the JSON, matching the optional types.
        customerName: row.customerName ?? undefined,
        tableNumber: row.tableNumber ?? undefined,
      });
    }
    // An order without items still produces one row, with no item in it.
    if (row.itemId !== null) {
      orders.get(row.id).items.push({
        name: row.name,
        quantity: row.quantity,
        modifiers: parseModifiers(row.modifiers),
        specialInstructions: row.specialInstructions ?? undefined,
      });
    }
  }
  return [...orders.values()];
}

async function findOrder(id) {
  const rows = await all(`${SELECT_ORDERS} WHERE o.id = ? ORDER BY i.id`, [id]);
  return rowsToOrders(rows)[0];
}

// List all orders, oldest first
app.get('/api/orders', async (req, res, next) => {
  try {
    const rows = await all(`${SELECT_ORDERS} ORDER BY o.createdAt, o.id, i.id`);
    res.json(rowsToOrders(rows));
  } catch (err) {
    next(err);
  }
});

// Move an order one step forward: pending -> preparing -> ready
app.patch('/api/orders/:id/status', async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body?.status;

    if (!ORDER_ID_PATTERN.test(id)) {
      return res.status(400).json({ error: 'Invalid order id' });
    }
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }

    // The check and the write are one statement, so two simultaneous requests
    // cannot both succeed. Nothing leads to "pending", so it never matches.
    const changes = await run('UPDATE orders SET status = ? WHERE id = ? AND status = ?', [
      status,
      id,
      REQUIRED_STATUS[status] ?? null,
    ]);

    const order = await findOrder(id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    if (changes === 0) {
      return res.status(409).json({ error: `Cannot change order from ${order.status} to ${status}` });
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Express recognises error handlers by their four parameters.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  // Malformed JSON, oversized bodies and undecodable URLs carry a 4xx status.
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Invalid request' });
  }
  console.error('Request failed:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server. Binding to localhost keeps it off the network.
const server = app.listen(PORT, 'localhost', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Stop the other process first.` : err
  );
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  db.close(() => {
    console.log('\nDatabase connection closed');
    process.exit(0);
  });
});
