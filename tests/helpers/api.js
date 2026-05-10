const axios = require('axios');

const BASE_URL = process.env.GATEWAY_URL || 'http://localhost:4000';

const api = axios.create({
  baseURL: BASE_URL,
  validateStatus: () => true,
  timeout: 10000,
});

function uniqueEmail(prefix = 'test') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function signup(overrides = {}) {
  const email = overrides.email || uniqueEmail();
  const res = await api.post('/api/auth/signup', {
    email,
    password: 'securepass123',
    name: 'Test User',
    ...overrides,
  });
  return { res, email };
}

async function authedClient() {
  const { res } = await signup();
  if (res.status !== 201) {
    throw new Error(`signup failed in helper: ${res.status} ${JSON.stringify(res.data)}`);
  }
  const { accessToken, refreshToken, user } = res.data;
  const client = axios.create({
    baseURL: BASE_URL,
    validateStatus: () => true,
    timeout: 10000,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return { client, accessToken, refreshToken, user };
}

async function pollUntil(fn, { intervalMs = 300, timeoutMs = 15000 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await fn();
    if (result) return result;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
}

module.exports = { api, BASE_URL, uniqueEmail, signup, authedClient, pollUntil };
