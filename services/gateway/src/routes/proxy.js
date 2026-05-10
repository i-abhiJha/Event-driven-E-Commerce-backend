const { createProxyMiddleware } = require('http-proxy-middleware');
const config = require('../config');

function buildProxy(target, label, mountPrefix) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    xfwd: true,
    proxyTimeout: 10000,
    timeout: 10000,
    pathRewrite: { '^/': `${mountPrefix}/` },
    on: {
      proxyReq: (proxyReq, req) => {
        if (req.requestId) {
          proxyReq.setHeader('x-request-id', req.requestId);
        }
      },
      error: (err, req, res) => {
        console.error(`[gateway] ${label} proxy error: ${err.message}`);
        if (!res.headersSent) {
          res.status(502).json({
            error: {
              code: 'UPSTREAM_UNAVAILABLE',
              message: `${label} service is unavailable`,
            },
          });
        }
      },
    },
  });
}

const authProxy = buildProxy(config.upstream.auth, 'auth', '/api/auth');
const productProxy = buildProxy(config.upstream.product, 'product', '/api/products');
const orderProxy = buildProxy(config.upstream.order, 'order', '/api/orders');

module.exports = { authProxy, productProxy, orderProxy };
