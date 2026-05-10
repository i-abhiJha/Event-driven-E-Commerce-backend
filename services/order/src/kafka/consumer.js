const { Kafka, logLevel } = require('kafkajs');
const config = require('../config');
const orderStore = require('../store/orderStore');

const kafka = new Kafka({
  clientId: `${config.kafka.clientId}-consumer`,
  brokers: config.kafka.brokers,
  logLevel: logLevel.WARN,
  retry: { initialRetryTime: 300, retries: 8 },
});

const consumer = kafka.consumer({ groupId: config.kafka.groupId });

const TOPICS = ['payment.success', 'payment.failed'];

const TOPIC_TO_STATUS = {
  'payment.success': 'PAID',
  'payment.failed': 'FAILED',
};

async function start() {
  await consumer.connect();
  for (const topic of TOPICS) {
    await consumer.subscribe({ topic, fromBeginning: false });
  }

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      try {
        const event = JSON.parse(message.value.toString());
        const newStatus = TOPIC_TO_STATUS[topic];
        if (!newStatus || !event.orderId) return;

        const updated = await orderStore.updateStatusIfPending(event.orderId, newStatus);
        if (updated) {
          console.log(`[order-consumer] order ${event.orderId} -> ${newStatus}`);
        } else {
          console.log(
            `[order-consumer] order ${event.orderId} skipped (already non-PENDING or missing)`,
          );
        }
      } catch (err) {
        console.error(`[order-consumer] error processing ${topic}`, err);
      }
    },
  });

  console.log(`[kafka] order consumer subscribed to: ${TOPICS.join(', ')}`);
}

async function stop() {
  await consumer.disconnect();
}

module.exports = { start, stop };
