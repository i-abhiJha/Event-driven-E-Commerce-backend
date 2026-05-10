const { query } = require('../config/db');

function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    createdAt: row.created_at.toISOString(),
  };
}

async function createUser({ email, passwordHash, name }) {
  try {
    const { rows } = await query(
      `INSERT INTO users (email, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, password_hash, created_at`,
      [email, name, passwordHash],
    );
    return rowToUser(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      const e = new Error('Email already registered');
      e.code = 'EMAIL_EXISTS';
      throw e;
    }
    throw err;
  }
}

async function findByEmail(email) {
  const { rows } = await query(
    `SELECT id, email, name, password_hash, created_at
     FROM users WHERE email = $1`,
    [email],
  );
  return rowToUser(rows[0]);
}

async function findById(id) {
  const { rows } = await query(
    `SELECT id, email, name, password_hash, created_at
     FROM users WHERE id = $1`,
    [id],
  );
  return rowToUser(rows[0]);
}

module.exports = { createUser, findByEmail, findById };
