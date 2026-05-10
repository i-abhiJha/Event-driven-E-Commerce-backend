const { api, signup, uniqueEmail } = require('./helpers/api');

describe('Auth service', () => {
  describe('POST /api/auth/signup', () => {
    test('creates user and returns access + refresh tokens', async () => {
      const email = uniqueEmail('signup');
      const { res } = await signup({ email });

      expect(res.status).toBe(201);
      expect(res.data.user).toMatchObject({ email, name: 'Test User' });
      expect(res.data.user.id).toEqual(expect.any(String));
      expect(res.data.user).not.toHaveProperty('passwordHash');
      expect(res.data.accessToken.split('.').length).toBe(3); // JWT has 3 parts
      expect(res.data.refreshToken).toMatch(/^[0-9a-f]{64}$/);
    });

    test('rejects duplicate email with 409', async () => {
      const email = uniqueEmail('dup');
      const first = await signup({ email });
      expect(first.res.status).toBe(201);

      const second = await signup({ email });
      expect(second.res.status).toBe(409);
      expect(second.res.data.error.code).toBe('EMAIL_EXISTS');
    });

    test('returns 400 on validation errors', async () => {
      const res = await api.post('/api/auth/signup', {
        email: 'not-an-email',
        password: 'short',
        name: '',
      });
      expect(res.status).toBe(400);
      expect(res.data.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/login', () => {
    test('returns tokens on correct credentials', async () => {
      const email = uniqueEmail('login');
      await signup({ email });

      const res = await api.post('/api/auth/login', {
        email,
        password: 'securepass123',
      });
      expect(res.status).toBe(200);
      expect(res.data.accessToken).toEqual(expect.any(String));
      expect(res.data.refreshToken).toEqual(expect.any(String));
    });

    test('returns 401 on wrong password', async () => {
      const email = uniqueEmail('wrongpw');
      await signup({ email });

      const res = await api.post('/api/auth/login', {
        email,
        password: 'wrongpassword',
      });
      expect(res.status).toBe(401);
      expect(res.data.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('GET /api/auth/me', () => {
    test('returns the user when JWT is valid', async () => {
      const email = uniqueEmail('me');
      const { res: signupRes } = await signup({ email });
      const token = signupRes.data.accessToken;

      const res = await api.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      expect(res.data.user.email).toBe(email);
    });

    test('returns 401 with no token', async () => {
      const res = await api.get('/api/auth/me');
      expect(res.status).toBe(401);
      expect(res.data.error.code).toBe('NO_TOKEN');
    });

    test('returns 401 with invalid token', async () => {
      const res = await api.get('/api/auth/me', {
        headers: { Authorization: 'Bearer garbage.token.here' },
      });
      expect(res.status).toBe(401);
      expect(res.data.error.code).toBe('INVALID_TOKEN');
    });
  });

  describe('Refresh token rotation', () => {
    test('refresh issues new tokens AND revokes the old refresh token', async () => {
      const email = uniqueEmail('rotate');
      const { res: s } = await signup({ email });
      const oldRefresh = s.data.refreshToken;

      const refresh = await api.post('/api/auth/refresh', { refreshToken: oldRefresh });
      expect(refresh.status).toBe(200);
      expect(refresh.data.refreshToken).not.toBe(oldRefresh);

      const reuse = await api.post('/api/auth/refresh', { refreshToken: oldRefresh });
      expect(reuse.status).toBe(401);
      expect(reuse.data.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    test('logout revokes the refresh token', async () => {
      const email = uniqueEmail('logout');
      const { res: s } = await signup({ email });
      const token = s.data.refreshToken;

      const logout = await api.post('/api/auth/logout', { refreshToken: token });
      expect(logout.status).toBe(204);

      const refresh = await api.post('/api/auth/refresh', { refreshToken: token });
      expect(refresh.status).toBe(401);
    });
  });
});
