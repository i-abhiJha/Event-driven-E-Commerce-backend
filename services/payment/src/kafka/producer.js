const kafka = require('./client');

const producer = kafka.producer({ allowAutoTopicCreation: true, idempotent: true });

let connected = false;

async function connect() {
  if (connected) return;
  await producer.connect();
  connected = true;
  console.log('[kafka] producer connected');
}

async function disconnect() {
  if (!connected) return;
  await producer.disconnect();
  connected = false;
}

async function publish(topic, key, value) {
  if (!connected) throw new Error('producer not connected');
  await producer.send({
    topic,
    messages: [
      {
        key: key ? String(key) : null,
        value: JSON.stringify(value),
        headers: { 'content-type': 'application/json' },
      },
    ],
  });
}

module.exports = { connect, disconnect, publish };
