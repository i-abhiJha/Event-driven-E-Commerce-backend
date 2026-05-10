const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');
const userStore = require('../store/userStore');
const refreshTokenStore = require('../store/refreshTokenStore');
const {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} = require('../utils/jwt');
const config = require('../config');

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt };
}

function checkValidation(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const err = new Error('Validation failed');
    err.status = 400;
    err.code = 'VALIDATION_ERROR';
    err.message = errors.array().map((e) => `${e.path}: ${e.msg}`).join(', ');
    throw err;
  }
}

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );
  await refreshTokenStore.create({ userId: user.id, tokenHash, expiresAt });
  return { accessToken, refreshToken };
}

async function signup(req, res, next) {
  try {
    checkValidation(req);
    const { email, password, name } = req.body;

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const user = await userStore.createUser({ email, passwordHash, name });
    const tokens = await issueTokens(user);

    res.status(201).json({ user: publicUser(user), ...tokens });
  } catch (err) {
    if (err.code === 'EMAIL_EXISTS') {
      err.status = 409;
    }
    next(err);
  }
}

async function login(req, res, next) {
  try {
    checkValidation(req);
    const { email, password } = req.body;

    const user = await userStore.findByEmail(email);
    const valid = user && (await bcrypt.compare(password, user.passwordHash));

    if (!valid) {
      const err = new Error('Invalid email or password');
      err.status = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    const tokens = await issueTokens(user);
    res.json({ user: publicUser(user), ...tokens });
  } catch (err) {
    next(err);
  }
}

async function refresh(req, res, next) {
  try {
    checkValidation(req);
    const { refreshToken } = req.body;

    const tokenHash = hashRefreshToken(refreshToken);
    const stored = await refreshTokenStore.findActiveByHash(tokenHash);
    if (!stored) {
      const err = new Error('Refresh token invalid or expired');
      err.status = 401;
      err.code = 'INVALID_REFRESH_TOKEN';
      throw err;
    }

    const user = await userStore.findById(stored.user_id);
    if (!user) {
      const err = new Error('User no longer exists');
      err.status = 401;
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    await refreshTokenStore.revokeByHash(tokenHash);
    const tokens = await issueTokens(user);

    res.json(tokens);
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken);
      await refreshTokenStore.revokeByHash(tokenHash);
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await userStore.findById(req.user.id);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      err.code = 'USER_NOT_FOUND';
      throw err;
    }
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login, refresh, logout, me };
