require('dotenv').config();

if (!process.env.KAFKA_BROKERS) {
  throw new Error('Missing required env var: KAFKA_BROKERS');
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 4005,
  nodeEnv: process.env.NODE_ENV || 'development',
  kafka: {
    clientId: process.env.KAFKA_CLIENT_ID || 'notification-service',
    groupId: process.env.KAFKA_GROUP_ID || 'notification-service',
    brokers: process.env.KAFKA_BROKERS.split(',').map((b) => b.trim()),
  },
};
