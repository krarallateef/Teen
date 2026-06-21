import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { collections } from './schema.js';
import { eq, asc, sql } from 'drizzle-orm';

const router = new Hono();

// جلب جميع التصنيفات (مرتبة حسب sort_order)
router.get('/', async (c) => {
    const cache = caches.default;
    const cacheKey = c.req.url;
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: collections.id,
            name: collections.name,
            name_en: collections.nameEn,
            name_ku: collections.nameKu,
            description: collections.description,
            description_en: collections.descriptionEn,
            description_ku: collections.descriptionKu,
            image_url: collections.imageUrl,
            is_active: collections.isActive,
            sort_order: collections.sortOrder,
            created_at: collections.createdAt
        })
        .from(collections)
        .orderBy(asc(collections.sortOrder))
        .limit(500);
        
        const response = c.json(results);
        response.headers.set('Cache-Control', 'public, max-age=300');
        c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
        
        return response;
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// إضافة تصنيف جديد
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, description, description_en, description_ku } = await c.req.json();
    
    const safeName = name ? escapeHTML(String(name).substring(0, 100)) : null;
    const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
    const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
    const safeDesc = description ? escapeHTML(String(description).substring(0, 500)) : null;
    const safeDescEn = description_en ? escapeHTML(String(description_en).substring(0, 500)) : null;
    const safeDescKu = description_ku ? escapeHTML(String(description_ku).substring(0, 500)) : null;
    
    if (!safeName) return c.json({ message: 'اسم التصنيف مطلوب' }, 400);
    try {
        // تحديد ترتيب تلقائي (آخر عنصر + 1)
        const db = drizzle(c.env.DB);
        const [maxOrderResult] = await db.select({ maxOrder: sql`MAX(sort_order)` }).from(collections);
        const nextOrder = (maxOrderResult?.maxOrder || 0) + 1;

        const [result] = await db.insert(collections).values({ 
            name: safeName, 
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            description: safeDesc,
            descriptionEn: safeDescEn,
            descriptionKu: safeDescKu,
            sortOrder: nextOrder 
        }).returning({ id: collections.id });
        return c.json({ id: result.id, message: 'تم إنشاء التصنيف بنجاح' }, 201);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// تحديث تصنيف (الاسم أو الحالة)
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, description, description_en, description_ku, is_active } = await c.req.json();
    const id = c.req.param('id');
    
    try {
        const db = drizzle(c.env.DB);
        const updates = {};

        if (name !== undefined) updates.name = escapeHTML(String(name).substring(0, 100));
        if (name_en !== undefined) updates.nameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
        if (name_ku !== undefined) updates.nameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
        
        if (description !== undefined) updates.description = description ? escapeHTML(String(description).substring(0, 500)) : null;
        if (description_en !== undefined) updates.descriptionEn = description_en ? escapeHTML(String(description_en).substring(0, 500)) : null;
        if (description_ku !== undefined) updates.descriptionKu = description_ku ? escapeHTML(String(description_ku).substring(0, 500)) : null;
        
        if (is_active !== undefined) {
            updates.isActive = is_active ? 1 : 0;
        }

        if (Object.keys(updates).length === 0) return c.json({ message: 'لا توجد بيانات للتحديث' }, 400);

        await db.update(collections).set(updates).where(eq(collections.id, parseInt(id)));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث التصنيف بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// حذف تصنيف
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.delete(collections).where(eq(collections.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف التصنيف بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إعادة الترتيب (Swap Order)
router.post('/reorder', authenticateToken, requireRole('admin'), async (c) => {
    const { id1, order1, id2, order2 } = await c.req.json();
    try {
        const db = drizzle(c.env.DB);
        await db.batch([
            db.update(collections).set({ sortOrder: Number(order1) || 0 }).where(eq(collections.id, parseInt(id2))),
            db.update(collections).set({ sortOrder: Number(order2) || 0 }).where(eq(collections.id, parseInt(id1)))
        ]);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تغيير الترتيب' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

export default router;
