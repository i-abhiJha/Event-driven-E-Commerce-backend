const { withTransaction, query } = require('../config/db');

async function createOrderWithItems({ userId, items, total, currency = 'USD' }) {
  return withTransaction(async (client) => {
    const orderRes = await client.query(
      `INSERT INTO orders (user_id, total, currency, status)
       VALUES ($1, $2, $3, 'PENDING')
       RETURNING id, user_id, status, total, currency, created_at`,
      [userId, total, currency],
    );
    const order = orderRes.rows[0];

    const insertedItems = [];
    for (const item of items) {
      const itemRes = await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, product_id, product_name, unit_price, quantity`,
        [order.id, item.productId, item.productName, item.unitPrice, item.quantity],
      );
      insertedItems.push(itemRes.rows[0]);
    }

    return { ...order, items: insertedItems };
  });
}

async function findById(id) {
  const orderRes = await query(
    `SELECT id, user_id, status, total, currency, created_at, updated_at
     FROM orders WHERE id = $1`,
    [id],
  );
  if (orderRes.rows.length === 0) return null;

  const itemsRes = await query(
    `SELECT id, product_id, product_name, unit_price, quantity
     FROM order_items WHERE order_id = $1`,
    [id],
  );

  return { ...orderRes.rows[0], items: itemsRes.rows };
}

async function listForUser(userId) {
  const { rows } = await query(
    `SELECT id, status, total, currency, created_at
     FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
  return rows;
}

async function updateStatusIfPending(orderId, newStatus) {
  const { rowCount } = await query(
    `UPDATE orders
     SET status = $2, updated_at = NOW()
     WHERE id = $1 AND status = 'PENDING'`,
    [orderId, newStatus],
  );
  return rowCount > 0;
}

module.exports = { createOrderWithItems, findById, listForUser, updateStatusIfPending };
