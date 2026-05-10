const axios = require('axios');
const config = require('../config');

const http = axios.create({
  baseURL: config.productServiceUrl,
  timeout: 5000,
});

async function getProduct(idOrSlug) {
  try {
    const { data } = await http.get(`/api/products/${idOrSlug}`);
    return data.product;
  } catch (err) {
    if (err.response && err.response.status === 404) {
      return null;
    }
    const wrapped = new Error(`Product service error: ${err.message}`);
    wrapped.cause = err;
    wrapped.status = 502;
    wrapped.code = 'PRODUCT_SERVICE_UNAVAILABLE';
    throw wrapped;
  }
}

module.exports = { getProduct };
