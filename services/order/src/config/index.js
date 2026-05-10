require('dotenv').config();

const required = [
  'JWT_SECRET',
  'DB_HOST',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'KAFKA_BROKERS',
  'PRODUCT_SERVICE_URL',
];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required env var: ${key}`);
  }
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 4003,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwt: { secret: process.env.JWT_SECRET },
  db: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
  kafka: {
    clientId: process.env.KAFKA_CLIENT_ID || 'order-service',
    groupId: process.env.KAFKA_GROUP_ID || 'order-service-status-updater',
    brokers: process.env.KAFKA_BROKERS.split(',').map((b) => b.trim()),
  },
  productServiceUrl: process.env.PRODUCT_SERVICE_URL,
};
