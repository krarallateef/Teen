import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { coupons } from './schema.js';
import { eq, and, desc } from 'drizzle-orm';

const router = new Hono();

// 🛡️ نظام حماية ضد التخمين العشوائي للكوبونات (Rate Limiter)
const couponRateLimiter = async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const windowSecs = 15 * 60; // 15 دقيقة
    const limit = 10; // 10 محاولات فقط كل 15 دقيقة

    const kv = c.env.SETTINGS_KV;
    if (!kv) return await next();

    const key = `rate_limit_coupon_${ip}`;
    const current = await kv.get(key);
    let count = current ? parseInt(current) : 0;

    if (count >= limit) {
        return c.json({ message: 'لقد تجاوزت الحد المسموح لتجربة الكوبونات. يرجى المحاولة لاحقاً.' }, 429);
    }

    await kv.put(key, (count + 1).toString(), { expirationTtl: windowSecs });
    await next();
};

// التحقق من الكوبون (عام - للزبائن)
router.post('/validate', couponRateLimiter, async (c) => {
    const body = await c.req.json();
    // تنظيف الكود وتوحيده للأحرف الكبيرة لتجنب مشاكل حساسية الأحرف (Case Sensitivity)
    const safeCode = String(body.code || '').trim().toUpperCase();
    try {
        const db = drizzle(c.env.DB);
        const [coupon] = await db.select({
            id: coupons.id,
            code: coupons.code,
            discount_type: coupons.discountType,
            discount_value: coupons.discountValue,
            expiry_date: coupons.expiryDate,
            usage_count: coupons.usageCount,
            usage_limit: coupons.usageLimit,
            is_active: coupons.isActive,
            created_at: coupons.createdAt
        })
        .from(coupons)
        .where(and(eq(coupons.code, safeCode), eq(coupons.isActive, 1)))
        .limit(1);

        if (!coupon) {
            return c.json({ message: 'الكوبون غير صالح' }, 404);
        }

        // التحقق من تاريخ الانتهاء
        if (coupon.expiry_date && new Date(coupon.expiry_date) < new Date()) {
            return c.json({ message: 'الكوبون منتهي الصلاحية' }, 400);
        }

        // التحقق من حد الاستخدام
        if (coupon.usage_limit && coupon.usage_count >= coupon.usage_limit) {
            return c.json({ message: 'تم تجاوز حد استخدام هذا الكوبون' }, 400);
        }

        return c.json(coupon);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// جلب جميع الكوبونات (للمدير)
router.get('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: coupons.id,
            code: coupons.code,
            discount_type: coupons.discountType,
            discount_value: coupons.discountValue,
            expiry_date: coupons.expiryDate,
            usage_count: coupons.usageCount,
            usage_limit: coupons.usageLimit,
            is_active: coupons.isActive,
            created_at: coupons.createdAt
        })
        .from(coupons)
        .orderBy(desc(coupons.id))
        .limit(500);
        return c.json(results);
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// إضافة كوبون جديد
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    const { code, discount_type, discount_value, expiry_date, usage_limit } = await c.req.json();
    
    const safeCode = escapeHTML(String(code || '').trim().toUpperCase());
    const safeDiscount = parseFloat(discount_value);
    
    if (!safeCode || isNaN(safeDiscount) || safeDiscount <= 0) return c.json({ message: 'الرمز وقيمة الخصم الصالحة مطلوبان' }, 400);
    
    try {
        const db = drizzle(c.env.DB);
        await db.insert(coupons).values({
            code: safeCode,
            discountType: discount_type,
            discountValue: safeDiscount,
            expiryDate: expiry_date || null,
            usageLimit: usage_limit ? parseInt(usage_limit) : null
        });
        return c.json({ message: 'تم إنشاء الكوبون بنجاح' }, 201);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث كوبون
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { code, discount_type, discount_value, expiry_date, usage_limit, is_active } = await c.req.json();
    
    const safeCode = escapeHTML(String(code || '').trim().toUpperCase());
    const safeDiscount = parseFloat(discount_value);
    
    if (!safeCode || isNaN(safeDiscount) || safeDiscount <= 0) return c.json({ message: 'الرمز وقيمة الخصم الصالحة مطلوبان' }, 400);
    try {
        const db = drizzle(c.env.DB);
        await db.update(coupons).set({
            code: safeCode,
            discountType: discount_type,
            discountValue: safeDiscount,
            expiryDate: expiry_date || null,
            usageLimit: usage_limit ? parseInt(usage_limit) : null,
            isActive: is_active ? 1 : 0
        }).where(eq(coupons.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث الكوبون بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// حذف كوبون
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.delete(coupons).where(eq(coupons.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف الكوبون بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

export default router;