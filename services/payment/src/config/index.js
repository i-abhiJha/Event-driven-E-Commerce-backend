require('dotenv').config();

const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'KAFKA_BROKERS'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required env var: ${key}`);
  }
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 4004,
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
  kafka: {
    clientId: process.env.KAFKA_CLIENT_ID || 'payment-service',
    groupId: process.env.KAFKA_GROUP_ID || 'payment-service',
    brokers: process.env.KAFKA_BROKERS.split(',').map((b) => b.trim()),
  },
  failureThreshold: parseFloat(process.env.PAYMENT_FAILURE_THRESHOLD || '1000'),
};
