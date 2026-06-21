import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { reviews, products } from './schema.js';
import { eq, and, desc } from 'drizzle-orm';

const router = new Hono();

// 🛡️ نظام حماية لمنع السبام وإغراق السيرفر بالتقييمات الوهمية (Rate Limiting)
const reviewRateLimiter = async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const windowSecs = 60 * 60; // ساعة واحدة
    const limit = 5; // 5 تقييمات كحد أقصى في الساعة لكل جهاز

    const kv = c.env.SETTINGS_KV;
    if (!kv) return await next();

    const key = `rate_limit_review_${ip}`;
    const current = await kv.get(key);
    let count = current ? parseInt(current) : 0;

    if (count >= limit) {
        return c.json({ message: 'لقد أرسلت عدداً كبيراً من التقييمات مؤخراً. يرجى المحاولة لاحقاً.' }, 429);
    }

    await kv.put(key, (count + 1).toString(), { expirationTtl: windowSecs });
    await next();
};

// جلب التقييمات المعتمدة لمنتج معين
router.get('/product/:productId', async (c) => {
    const { productId } = c.req.param();
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: reviews.id,
            product_id: reviews.productId,
            customer_name: reviews.customerName,
            rating: reviews.rating,
            comment: reviews.comment,
            image_url: reviews.imageUrl,
            is_approved: reviews.isApproved,
            is_verified: reviews.isVerified,
            created_at: reviews.createdAt
        }).from(reviews)
          .where(and(eq(reviews.productId, parseInt(productId)), eq(reviews.isApproved, 1)))
          .orderBy(desc(reviews.createdAt))
          .limit(100);
        return c.json(results || []);
    } catch (e) {
        console.error('Error fetching reviews:', e);
        // Fallback in case table doesn't exist yet
        if (e.message && e.message.includes('no such table: reviews')) {
            return c.json([]);
        }
        return c.json({ error: 'Failed to fetch reviews' }, 500);
    }
});

// إضافة تقييم جديد
router.post('/', reviewRateLimiter, async (c) => {
    try {
        const body = await c.req.parseBody({ all: true });
        const { product_id, rating, comment, customer_name } = body;
        const imageFile = body.image;

        if (!product_id || !rating || !customer_name) {
            return c.json({ message: 'البيانات المطلوبة غير مكتملة' }, 400);
        }

        // 🛡️ حماية: التأكد من أن التقييم رقمي ومحصور بين 1 و 5 فقط
        const safeRating = Math.max(1, Math.min(5, Number(rating) || 5));
        
        // 🛡️ حماية XSS: تعقيم المدخلات وتحديد طولها الأقصى لمنع حقن السكربتات الخبيثة
        const safeName = escapeHTML(String(customer_name).substring(0, 100));
        const safeComment = comment ? escapeHTML(String(comment).substring(0, 1000)) : null;

        let imageUrl = null;
        if (imageFile && imageFile instanceof File && imageFile.size > 0) {
            // 🛡️ حماية: تحديد سقف أقصى لحجم الصورة (5 ميجابايت) لمنع استنزاف مساحة التخزين
            if (imageFile.size > 5 * 1024 * 1024) {
                return c.json({ message: 'حجم الصورة كبير جداً. الحد الأقصى المسموح هو 5 ميجابايت.' }, 400);
            }

            // 🛡️ حماية متقدمة: استخدام القاموس لاستخراج الامتداد الآمن بناءً على نوع الملف الفعلي
            const allowedMimeTypes = {
                'image/jpeg': 'jpg',
                'image/png': 'png',
                'image/webp': 'webp',
                'image/gif': 'gif'
            };
            if (!allowedMimeTypes[imageFile.type]) {
                return c.json({ message: 'نوع الملف غير مسموح به. يرجى رفع صور فقط.' }, 400);
            }

            const bucket = c.env.BUCKET;
            if (!bucket) {
                console.error('R2 Bucket not configured');
                return c.json({ message: 'فشل رفع الصورة، خطأ في إعدادات الخادم' }, 500);
            }
            // 🛡️ أمان: لا نثق باسم الملف المرسل من المستخدم أبداً
            const safeExt = allowedMimeTypes[imageFile.type];
            const uniqueName = `reviews/${Date.now()}-${Math.random().toString(36).substring(2, 10)}.${safeExt}`;
            
            const buffer = await imageFile.arrayBuffer();
            await bucket.put(uniqueName, buffer, {
                httpMetadata: { contentType: imageFile.type || 'image/jpeg' }
            });
            imageUrl = `/uploads/${uniqueName}`;
        }

        const db = drizzle(c.env.DB);
        await db.insert(reviews).values({
            productId: parseInt(product_id),
            customerName: safeName,
            rating: safeRating,
            comment: safeComment,
            imageUrl: imageUrl
        });

        return c.json({ message: 'تم استلام تقييمك بنجاح، سيظهر بعد المراجعة.' }, 201);
    } catch (e) {
        console.error('Error submitting review:', e);
        return c.json({ message: 'حدث خطأ في الخادم أثناء حفظ التقييم' }, 500);
    }
});

// --- مسارات الإدارة ---

// جلب جميع التقييمات
router.get('/admin', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: reviews.id,
            product_id: reviews.productId,
            customer_name: reviews.customerName,
            rating: reviews.rating,
            comment: reviews.comment,
            image_url: reviews.imageUrl,
            is_approved: reviews.isApproved,
            is_verified: reviews.isVerified,
            created_at: reviews.createdAt,
            product_name: products.name,
            product_image: products.imageUrl
        }).from(reviews)
          .leftJoin(products, eq(reviews.productId, products.id))
          .orderBy(desc(reviews.createdAt))
          .limit(500);
        return c.json(results || []);
    } catch (e) {
        console.error('Error fetching admin reviews:', e);
        if (e.message && e.message.includes('no such table: reviews')) {
            return c.json([]);
        }
        return c.json({ error: 'Failed to fetch reviews for admin' }, 500);
    }
});

// الموافقة والتوثيق
router.put('/admin/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { id } = c.req.param();
    const body = await c.req.json();
    
    const updateData = {};
    if (body.is_approved !== undefined) { updateData.isApproved = body.is_approved ? 1 : 0; }
    if (body.is_verified !== undefined) { updateData.isVerified = body.is_verified ? 1 : 0; }
    
    if (Object.keys(updateData).length === 0) return c.json({ message: 'No fields to update' }, 400);
    
    try {
        const db = drizzle(c.env.DB);
        await db.update(reviews).set(updateData).where(eq(reviews.id, parseInt(id)));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'Review updated successfully' });
    } catch (e) {
        console.error('Error updating review:', e);
        return c.json({ error: 'Failed to update review' }, 500);
    }
});

// حذف التقييم
router.delete('/admin/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { id } = c.req.param();
    try {
        const db = drizzle(c.env.DB);
        await db.delete(reviews).where(eq(reviews.id, parseInt(id)));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'Review deleted successfully' });
    } catch (e) {
        console.error('Error deleting review:', e);
        return c.json({ error: 'Failed to delete review' }, 500);
    }
});

export default router;