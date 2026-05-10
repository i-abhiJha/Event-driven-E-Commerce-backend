const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const authenticate = require('../middleware/authenticate');
const { loginRateLimit } = require('../middleware/rateLimit');

const router = express.Router();

router.post(
  '/signup',
  [
    body('email').isEmail().withMessage('must be a valid email').normalizeEmail(),
    body('password').isLength({ min: 8 }).withMessage('must be at least 8 characters'),
    body('name').isString().trim().notEmpty().withMessage('is required'),
  ],
  authController.signup,
);

router.post(
  '/login',
  loginRateLimit(),
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isString().notEmpty(),
  ],
  authController.login,
);

router.post(
  '/refresh',
  [body('refreshToken').isString().isLength({ min: 32 }).withMessage('is required')],
  authController.refresh,
);

router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.me);

module.exports = router;
