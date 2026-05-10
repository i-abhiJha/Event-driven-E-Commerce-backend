const { authedClient, pollUntil } = require('./helpers/api');

describe('Saga: order placement → payment → status update via Kafka', () => {
  let client;

  beforeAll(async () => {
    ({ client } = await authedClient());
  });

  async function createProduct(price, name) {
    const res = await client.post('/api/products', {
      name: `${name} ${Date.now()}`,
      price,
      stock: 1000,
      category: 'test',
    });
    expect(res.status).toBe(201);
    return res.data.product;
  }

  async function getOrderStatus(orderId) {
    const res = await client.get(`/api/orders/${orderId}`);
    expect(res.status).toBe(200);
    return res.data.order.status;
  }

  test('SUCCESS path: order placed → published → consumed → status flips PENDING → PAID', async () => {
    const product = await createProduct(9.99, 'Cheap saga product');

    const orderRes = await client.post('/api/orders', {
      items: [{ productId: product.id, quantity: 2 }],
    });
    expect(orderRes.status).toBe(201);
    expect(orderRes.data.order.status).toBe('PENDING');
    expect(Number(orderRes.data.order.total)).toBeCloseTo(19.98, 2);

    const orderId = orderRes.data.order.id;

    // Poll for the saga to complete (Kafka events are async)
    const finalStatus = await pollUntil(async () => {
      const status = await getOrderStatus(orderId);
      return status === 'PAID' ? status : null;
    });

    expect(finalStatus).toBe('PAID');
  });

  test('FAILURE path: high-total order ends as FAILED', async () => {
    const product = await createProduct(2500, 'Expensive saga product');

    const orderRes = await client.post('/api/orders', {
      items: [{ productId: product.id, quantity: 1 }],
    });
    expect(orderRes.status).toBe(201);
    expect(orderRes.data.order.status).toBe('PENDING');
    expect(Number(orderRes.data.order.total)).toBe(2500);

    const orderId = orderRes.data.order.id;

    const finalStatus = await pollUntil(async () => {
      const status = await getOrderStatus(orderId);
      return status === 'FAILED' ? status : null;
    });

    expect(finalStatus).toBe('FAILED');
  });

  test('Order is owned by creator (other users get 403)', async () => {
    const { client: other } = await authedClient();

    const product = await createProduct(9.99, 'Privacy test');
    const orderRes = await client.post('/api/orders', {
      items: [{ productId: product.id, quantity: 1 }],
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.data.order.id;

    const otherUserAttempt = await other.get(`/api/orders/${orderId}`);
    expect(otherUserAttempt.status).toBe(403);
    expect(otherUserAttempt.data.error.code).toBe('FORBIDDEN');
  });
});
