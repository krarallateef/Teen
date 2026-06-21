import { test, describe } from 'node:test';
import assert from 'node:assert';
import { Hono } from 'hono';
import couponRouter from '../routes/coupons.js';

describe('Coupon Validation Endpoint', () => {
    const createMockApp = (mockCoupon) => {
        const app = new Hono();
        app.use('*', async (c, next) => {
            c.env = {
                DB: {
                    prepare: () => ({
                        bind: () => ({
                            first: async () => mockCoupon
                        })
                    })
                }
            };
            await next();
        });
        app.route('/api/coupons', couponRouter);
        return app;
    };

    test('should validate a valid coupon', async () => {
        const mockCoupon = {
            id: 1,
            code: 'VALID10',
            discount_type: 'percentage',
            discount_value: 10,
            expiry_date: null,
            usage_count: 0,
            usage_limit: 10,
            is_active: 1
        };
        const app = createMockApp(mockCoupon);

        const res = await app.request('/api/coupons/validate', {
            method: 'POST',
            body: JSON.stringify({ code: 'VALID10' }),
            headers: { 'Content-Type': 'application/json' }
        });

        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.code, 'VALID10');
    });

    test('should return 404 for non-existent or inactive coupon', async () => {
        const app = createMockApp(null);

        const res = await app.request('/api/coupons/validate', {
            method: 'POST',
            body: JSON.stringify({ code: 'INVALID' }),
            headers: { 'Content-Type': 'application/json' }
        });

        assert.strictEqual(res.status, 404);
        const data = await res.json();
        assert.strictEqual(data.message, 'الكوبون غير صالح');
    });

    test('should return 400 for expired coupon', async () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 7);
        const mockCoupon = {
            id: 2,
            code: 'EXPIRED',
            discount_type: 'fixed',
            discount_value: 5,
            expiry_date: pastDate.toISOString(),
            usage_count: 0,
            usage_limit: 10,
            is_active: 1
        };
        const app = createMockApp(mockCoupon);

        const res = await app.request('/api/coupons/validate', {
            method: 'POST',
            body: JSON.stringify({ code: 'EXPIRED' }),
            headers: { 'Content-Type': 'application/json' }
        });

        assert.strictEqual(res.status, 400);
        const data = await res.json();
        assert.strictEqual(data.message, 'الكوبون منتهي الصلاحية');
    });

    test('should return 400 when usage limit is reached', async () => {
        const mockCoupon = {
            id: 3,
            code: 'LIMIT',
            discount_type: 'percentage',
            discount_value: 15,
            expiry_date: null,
            usage_count: 5,
            usage_limit: 5,
            is_active: 1
        };
        const app = createMockApp(mockCoupon);

        const res = await app.request('/api/coupons/validate', {
            method: 'POST',
            body: JSON.stringify({ code: 'LIMIT' }),
            headers: { 'Content-Type': 'application/json' }
        });

        assert.strictEqual(res.status, 400);
        const data = await res.json();
        assert.strictEqual(data.message, 'تم تجاوز حد استخدام هذا الكوبون');
    });

    test('should handle database errors', async () => {
        const app = new Hono();
        app.use('*', async (c, next) => {
            c.env = {
                DB: {
                    prepare: () => ({
                        bind: () => ({
                            first: () => { throw new Error('DB Error'); }
                        })
                    })
                }
            };
            await next();
        });
        app.route('/api/coupons', couponRouter);

        const res = await app.request('/api/coupons/validate', {
            method: 'POST',
            body: JSON.stringify({ code: 'DB_ERROR' }),
            headers: { 'Content-Type': 'application/json' }
        });

        assert.strictEqual(res.status, 500);
        const data = await res.json();
        assert.strictEqual(data.error, 'DB Error');
    });
});
