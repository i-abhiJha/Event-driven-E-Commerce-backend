require('dotenv').config();

const required = ['AUTH_URL', 'PRODUCT_URL', 'ORDER_URL'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required env var: ${key}`);
  }
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  upstream: {
    auth: process.env.AUTH_URL,
    product: process.env.PRODUCT_URL,
    order: process.env.ORDER_URL,
  },
};
