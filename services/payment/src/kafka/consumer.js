const kafka = require('./client');
const config = require('../config');
const paymentStore = require('../store/paymentStore');
const producer = require('./producer');

const consumer = kafka.consumer({ groupId: config.kafka.groupId });

async function processOrderCreated(event) {
  const { orderId, total, currency = 'USD' } = event;
  const willFail = Number(total) >= config.failureThreshold;

  const status = willFail ? 'FAILED' : 'SUCCESS';
  const failureReason = willFail
    ? `Amount ${total} ${currency} exceeds threshold ${config.failureThreshold}`
    : null;

  const { row, duplicate } = await paymentStore.recordAttempt({
    orderId,
    amount: total,
    currency,
    status,
    failureReason,
  });

  if (duplicate) {
    console.log(`[payment] duplicate event for order ${orderId} — skipping publish`);
    return;
  }

  console.log(
    `[payment] order ${orderId} amount=${total} -> ${status}${failureReason ? ` (${failureReason})` : ''}`,
  );

  if (willFail) {
    await producer.publish('payment.failed', orderId, {
      eventType: 'payment.failed',
      eventVersion: 1,
      paymentId: row.id,
      orderId,
      amount: Number(row.amount),
      currency,
      reason: failureReason,
      occurredAt: new Date().toISOString(),
    });
  } else {
    await producer.publish('payment.success', orderId, {
      eventType: 'payment.success',
      eventVersion: 1,
      paymentId: row.id,
      orderId,
      amount: Number(row.amount),
      currency,
      occurredAt: new Date().toISOString(),
    });
  }
}

async function start() {
  await consumer.connect();
  await consumer.subscribe({ topic: 'order.created', fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      try {
        const event = JSON.parse(message.value.toString());
        await processOrderCreated(event);
      } catch (err) {
        console.error(`[payment] error processing ${topic}/${partition} offset=${message.offset}`, err);
      }
    },
  });

  console.log('[kafka] consumer subscribed to order.created');
}

async function stop() {
  await consumer.disconnect();
}

module.exports = { start, stop };
