const { Kafka, logLevel } = require('kafkajs');
const config = require('../config');

const kafka = new Kafka({
  clientId: config.kafka.clientId,
  brokers: config.kafka.brokers,
  logLevel: logLevel.WARN,
  retry: { initialRetryTime: 300, retries: 8 },
});

const consumer = kafka.consumer({ groupId: config.kafka.groupId });

const TOPICS = ['order.created', 'payment.success', 'payment.failed'];

function fakeEmailFor(topic, event) {
  const orderId = event.orderId || 'unknown';
  if (topic === 'order.created') {
    const lines = (event.items || [])
      .map((i) => `   - ${i.quantity} x ${i.productName} @ $${i.unitPrice}`)
      .join('\n');
    return `[email] To: user ${event.userId}\n  Subject: Order received (${orderId})\n  Total: $${event.total} ${event.currency}\n${lines}`;
  }
  if (topic === 'payment.success') {
    return `[email] To: user (order ${orderId})\n  Subject: Payment successful\n  Amount: $${event.amount} ${event.currency}`;
  }
  if (topic === 'payment.failed') {
    return `[email] To: user (order ${orderId})\n  Subject: Payment FAILED\n  Reason: ${event.reason}\n  Please update your payment method.`;
  }
  return `[email] (unhandled topic ${topic})`;
}

async function start() {
  await consumer.connect();
  for (const topic of TOPICS) {
    await consumer.subscribe({ topic, fromBeginning: false });
  }

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      try {
        const event = JSON.parse(message.value.toString());
        const email = fakeEmailFor(topic, event);
        console.log(`\n[notification] event=${topic}\n${email}\n`);
      } catch (err) {
        console.error(`[notification] error processing ${topic}`, err);
      }
    },
  });

  console.log(`[kafka] notification subscribed to: ${TOPICS.join(', ')}`);
}

async function stop() {
  await consumer.disconnect();
}

module.exports = { start, stop };
