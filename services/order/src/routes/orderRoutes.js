const express = require('express');
const { body, param } = require('express-validator');
const orderController = require('../controllers/orderController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  [
    body('items').isArray({ min: 1 }).withMessage('must have at least one item'),
    body('items.*.productId').isString().notEmpty(),
    body('items.*.quantity').isInt({ min: 1 }).withMessage('must be a positive integer'),
  ],
  orderController.createOrder,
);

router.get('/', orderController.listMyOrders);
router.get('/:id', [param('id').isUUID()], orderController.getOrder);

module.exports = router;
