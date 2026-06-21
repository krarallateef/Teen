import { test, describe } from 'node:test';
import assert from 'node:assert';
import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import { authenticateToken } from '../auth.js';

describe('authenticateToken middleware', () => {
    const defaultSecret = 'kida_pro_secret_key';
    const customSecret = 'custom_secret_key';

    const createToken = async (payload, secret) => {
        return await sign(payload, secret, 'HS256');
    };

    test('should authenticate with default secret when JWT_SECRET is not provided', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            // Mock env without JWT_SECRET
            c.env = {};
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        const payload = { sub: 'user123', exp: Math.floor(Date.now() / 1000) + 60 };
        const token = await createToken(payload, defaultSecret);

        const res = await app.request('/protected', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(await res.text(), 'Authenticated');
    });

    test('should authenticate with custom secret from env', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            // Mock env with JWT_SECRET
            c.env = { JWT_SECRET: customSecret };
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        const payload = { sub: 'user123', exp: Math.floor(Date.now() / 1000) + 60 };
        const token = await createToken(payload, customSecret);

        const res = await app.request('/protected', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        assert.strictEqual(res.status, 200);
        assert.strictEqual(await res.text(), 'Authenticated');
    });

    test('should reject request with no Authorization header', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            c.env = {};
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        const res = await app.request('/protected');

        assert.strictEqual(res.status, 401);
    });

    test('should reject request with invalid token', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            c.env = {};
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        const res = await app.request('/protected', {
            headers: {
                Authorization: 'Bearer invalid-token'
            }
        });

        assert.strictEqual(res.status, 401);
    });

    test('should reject request with expired token', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            c.env = {};
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        const payload = { sub: 'user123', exp: Math.floor(Date.now() / 1000) - 60 };
        const token = await createToken(payload, defaultSecret);

        const res = await app.request('/protected', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        assert.strictEqual(res.status, 401);
    });

    test('should reject request signed with wrong secret', async () => {
        const app = new Hono();
        app.use('/protected', (c, next) => {
            c.env = { JWT_SECRET: customSecret };
            return authenticateToken(c, next);
        });
        app.get('/protected', (c) => c.text('Authenticated'));

        // Signed with a different secret
        const payload = { sub: 'user123', exp: Math.floor(Date.now() / 1000) + 60 };
        const token = await createToken(payload, 'wrong-secret');

        const res = await app.request('/protected', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        assert.strictEqual(res.status, 401);
    });
});
