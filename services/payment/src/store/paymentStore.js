const { query } = require('../config/db');

async function recordAttempt({ orderId, amount, currency, status, failureReason }) {
  try {
    const { rows } = await query(
      `INSERT INTO payments (order_id, amount, currency, status, failure_reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, order_id, amount, currency, status, failure_reason, attempted_at`,
      [orderId, amount, currency, status, failureReason || null],
    );
    return { row: rows[0], duplicate: false };
  } catch (err) {
    if (err.code === '23505') {
      return { row: null, duplicate: true };
    }
    throw err;
  }
}

module.exports = { recordAttempt };
