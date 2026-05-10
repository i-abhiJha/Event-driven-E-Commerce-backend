const mongoose = require('mongoose');
const config = require('./index');

mongoose.set('strictQuery', true);

async function connect() {
  await mongoose.connect(config.mongo.uri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
  });
  console.log('[mongo] connected');
}

mongoose.connection.on('error', (err) => {
  console.error('[mongo] connection error', err);
});

mongoose.connection.on('disconnected', () => {
  console.warn('[mongo] disconnected');
});

async function disconnect() {
  await mongoose.disconnect();
}

module.exports = { connect, disconnect, mongoose };
