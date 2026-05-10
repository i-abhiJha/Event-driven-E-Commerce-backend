const { validationResult } = require('express-validator');
const orderStore = require('../store/orderStore');
const productClient = require('../clients/productClient');
const kafkaProducer = require('../kafka/producer');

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

async function createOrder(req, res, next) {
  try {
    checkValidation(req);
    const { items: requestItems } = req.body;

    const enrichedItems = [];
    let total = 0;

    for (const requested of requestItems) {
      const product = await productClient.getProduct(requested.productId);
      if (!product) {
        const err = new Error(`Product ${requested.productId} not found`);
        err.status = 404;
        err.code = 'PRODUCT_NOT_FOUND';
        throw err;
      }
      if (product.stock < requested.quantity) {
        const err = new Error(`Insufficient stock for ${product.name}`);
        err.status = 409;
        err.code = 'INSUFFICIENT_STOCK';
        throw err;
      }
      enrichedItems.push({
        productId: product.id,
        productName: product.name,
        unitPrice: product.price,
        quantity: requested.quantity,
      });
      total += product.price * requested.quantity;
    }

    total = Math.round(total * 100) / 100;

    const order = await orderStore.createOrderWithItems({
      userId: req.user.id,
      items: enrichedItems,
      total,
    });

    try {
      await kafkaProducer.publish('order.created', order.id, {
        eventType: 'order.created',
        eventVersion: 1,
        orderId: order.id,
        userId: order.user_id,
        status: order.status,
        total: Number(order.total),
        currency: order.currency,
        items: order.items.map((i) => ({
          productId: i.product_id,
          productName: i.product_name,
          unitPrice: Number(i.unit_price),
          quantity: i.quantity,
        })),
        occurredAt: new Date().toISOString(),
      });
    } catch (publishErr) {
      console.error('[order] failed to publish order.created', publishErr);
    }

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
}

async function getOrder(req, res, next) {
  try {
    const order = await orderStore.findById(req.params.id);
    if (!order) {
      const err = new Error('Order not found');
      err.status = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (order.user_id !== req.user.id) {
      const err = new Error('Forbidden');
      err.status = 403;
      err.code = 'FORBIDDEN';
      throw err;
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

async function listMyOrders(req, res, next) {
  try {
    const orders = await orderStore.listForUser(req.user.id);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
}

module.exports = { createOrder, getOrder, listMyOrders };
