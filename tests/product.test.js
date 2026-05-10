const { api, authedClient } = require('./helpers/api');

describe('Product service', () => {
  let client;

  beforeAll(async () => {
    ({ client } = await authedClient());
  });

  test('GET /api/products returns paginated list (public, no auth)', async () => {
    const res = await api.get('/api/products');
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      items: expect.any(Array),
      page: expect.any(Number),
      limit: expect.any(Number),
      total: expect.any(Number),
    });
  });

  test('POST /api/products requires JWT', async () => {
    const res = await api.post('/api/products', {
      name: 'Unauthorized Pen',
      price: 1,
      category: 'office',
    });
    expect(res.status).toBe(401);
    expect(res.data.error.code).toBe('NO_TOKEN');
  });

  test('POST /api/products creates product, generates slug, sets createdBy', async () => {
    const res = await client.post('/api/products', {
      name: `Test Mouse ${Date.now()}`,
      description: 'Wireless test mouse',
      price: 29.99,
      stock: 50,
      category: 'electronics',
      attributes: { color: 'black' },
    });
    expect(res.status).toBe(201);
    expect(res.data.product).toMatchObject({
      id: expect.any(String),
      slug: expect.stringMatching(/^test-mouse-/),
      price: 29.99,
      attributes: { color: 'black' },
    });
    expect(res.data.product.createdBy).toEqual(expect.any(String));
  });

  describe('Cache-aside (Redis)', () => {
    let productId;
    let slug;

    beforeAll(async () => {
      const create = await client.post('/api/products', {
        name: `Cache Test ${Date.now()}`,
        price: 9.99,
        stock: 100,
        category: 'office',
      });
      productId = create.data.product.id;
      slug = create.data.product.slug;
    });

    test('first read is a MISS, second read is a HIT', async () => {
      const first = await api.get(`/api/products/${slug}`);
      expect(first.status).toBe(200);
      expect(first.headers['x-cache']).toBe('MISS');

      const second = await api.get(`/api/products/${slug}`);
      expect(second.status).toBe(200);
      expect(second.headers['x-cache']).toBe('HIT');
      expect(second.data.product.id).toBe(productId);
    });

    test('PATCH invalidates cache, next read is a MISS', async () => {
      // warm the cache
      await api.get(`/api/products/${slug}`);

      const update = await client.patch(`/api/products/${productId}`, { price: 19.99 });
      expect(update.status).toBe(200);
      expect(update.data.product.price).toBe(19.99);

      const afterUpdate = await api.get(`/api/products/${slug}`);
      expect(afterUpdate.status).toBe(200);
      expect(afterUpdate.headers['x-cache']).toBe('MISS');
      expect(afterUpdate.data.product.price).toBe(19.99);
    });
  });

  test('GET /api/products/:slug returns 404 for nonexistent', async () => {
    const res = await api.get('/api/products/this-product-does-not-exist-zzz');
    expect(res.status).toBe(404);
    expect(res.data.error.code).toBe('NOT_FOUND');
  });
});
