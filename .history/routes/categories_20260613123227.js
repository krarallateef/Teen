// t:\KIDAPro\routes\categories.js
import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { categories } from './schema.js';
import { eq, asc, desc } from 'drizzle-orm';

const router = new Hono();

// دالة مساعدة لمسح كاش الأقسام
const purgeCategoryCache = (c) => {
    const cache = caches.default;
    const origin = new URL(c.req.url).origin;
    return cache.delete(origin + '/api/categories');
};

// جلب جميع الأقسام
router.get('/', async (c) => {
    const cache = caches.default;
    const cacheKey = c.req.url;
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: categories.id,
            name: categories.name,
            name_en: categories.nameEn,
            name_ku: categories.nameKu,
            slug: categories.slug,
            parent_id: categories.parentId,
            description: categories.description,
            description_en: categories.descriptionEn,
            description_ku: categories.descriptionKu,
            image_url: categories.imageUrl,
            sort_order: categories.sortOrder,
            created_at: categories.createdAt
        })
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.parentId), desc(categories.createdAt))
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

// إعادة ترتيب الأقسام
router.post('/reorder', authenticateToken, requireRole('admin'), async (c) => {
    const { items } = await c.req.json();
    if (!items || !Array.isArray(items)) return c.json({ message: 'بيانات غير صالحة' }, 400);
    
    try {
        const db = drizzle(c.env.DB);
        await db.batch(
            items.map(item => db.update(categories).set({ sortOrder: Number(item.sort_order) || 0 }).where(eq(categories.id, item.id)))
        );
        c.executionCtx.waitUntil(purgeCategoryCache(c));
        return c.json({ message: 'تم تحديث الترتيب بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة قسم جديد
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, slug, parent_id, description, description_en, description_ku, image_url } = await c.req.json();
    if (!name) return c.json({ message: 'اسم القسم مطلوب' }, 400);
    
    // 🛡️ حماية XSS وتحديد طول النص
    const safeName = escapeHTML(String(name).substring(0, 100));
    const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
    const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
    const safeDesc = description ? escapeHTML(String(description).substring(0, 500)) : null;
    const safeDescEn = description_en ? escapeHTML(String(description_en).substring(0, 500)) : null;
    const safeDescKu = description_ku ? escapeHTML(String(description_ku).substring(0, 500)) : null;
    const categorySlug = slug && slug.trim() ? slug.trim().replace(/\s+/g, '-') : safeName.trim().replace(/\s+/g, '-');
    
    try {
        const db = drizzle(c.env.DB);
        const [result] = await db.insert(categories).values({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            slug: categorySlug,
            parentId: parent_id ? Number(parent_id) : null,
            description: safeDesc,
            descriptionEn: safeDescEn,
            descriptionKu: safeDescKu,
            imageUrl: image_url
        }).returning({ id: categories.id });
        
        c.executionCtx.waitUntil(purgeCategoryCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ id: result.id, message: 'تم إنشاء القسم بنجاح' }, 201);
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// تحديث قسم
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, slug, parent_id, description, description_en, description_ku, image_url } = await c.req.json();
    const safeName = name ? escapeHTML(String(name).substring(0, 100)) : 'بدون اسم';
    const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
    const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
    const safeDesc = description ? escapeHTML(String(description).substring(0, 500)) : null;
    const safeDescEn = description_en ? escapeHTML(String(description_en).substring(0, 500)) : null;
    const safeDescKu = description_ku ? escapeHTML(String(description_ku).substring(0, 500)) : null;
    const categorySlug = slug && slug.trim() ? slug.trim().replace(/\s+/g, '-') : safeName.trim().replace(/\s+/g, '-');
    try {
        const db = drizzle(c.env.DB);
        await db.update(categories).set({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            slug: categorySlug,
            parentId: parent_id ? Number(parent_id) : null,
            description: safeDesc,
            descriptionEn: safeDescEn,
            descriptionKu: safeDescKu,
            imageUrl: image_url
        }).where(eq(categories.id, parseInt(c.req.param('id'))));
        
        c.executionCtx.waitUntil(purgeCategoryCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث القسم بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// حذف قسم
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.delete(categories).where(eq(categories.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(purgeCategoryCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف القسم بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

export default router;
