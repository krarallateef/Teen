import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { properties, attributes, productVariantAttributes } from './schema.js';
import { eq, asc, sql } from 'drizzle-orm';

const router = new Hono();

// جلب جميع الخصائص مع سماتها
router.get('/', async (c) => {
    try {
        const db = drizzle(c.env.DB);
        
        const propsList = await db.select({
            id: properties.id,
            name: properties.name,
            name_en: properties.nameEn,
            name_ku: properties.nameKu,
            slug: properties.slug,
            type: properties.type,
            sort_order: properties.sortOrder
        }).from(properties).orderBy(asc(properties.sortOrder), asc(properties.id)).limit(200);
        
        const attrsList = await db.select({
            id: attributes.id,
            property_id: attributes.propertyId,
            value: attributes.value,
            value_en: attributes.valueEn,
            value_ku: attributes.valueKu,
            display_value: attributes.displayValue,
            sort_order: attributes.sortOrder,
            is_default: attributes.isDefault,
            usage_count: sql`COUNT(${productVariantAttributes.variantId})`
        })
        .from(attributes)
        .leftJoin(productVariantAttributes, eq(attributes.id, productVariantAttributes.attributeId))
        .groupBy(attributes.id)
        .orderBy(asc(attributes.sortOrder), asc(attributes.id))
        .limit(2000);
        
        const data = propsList.map(prop => ({
            ...prop,
            attributes: attrsList.filter(attr => attr.property_id === prop.id)
        }));

        return c.json(data);
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// إعادة ترتيب الخصائص
router.post('/reorder', authenticateToken, requireRole('admin'), async (c) => {
    const { items } = await c.req.json();
    if (!items || !Array.isArray(items)) return c.json({ message: 'بيانات غير صالحة' }, 400);
    
    try {
        const db = drizzle(c.env.DB);
        await db.batch(
            items.map(item => db.update(properties).set({ sortOrder: Number(item.sort_order) || 0 }).where(eq(properties.id, item.id)))
        );
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث ترتيب الخصائص' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إعادة ترتيب السمات (القيم)
router.post('/attributes/reorder', authenticateToken, requireRole('admin'), async (c) => {
    const { items } = await c.req.json();
    if (!items || !Array.isArray(items)) return c.json({ message: 'بيانات غير صالحة' }, 400);
    
    try {
        const db = drizzle(c.env.DB);
        await db.batch(
            items.map(item => db.update(attributes).set({ sortOrder: Number(item.sort_order) || 0 }).where(eq(attributes.id, item.id)))
        );
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث ترتيب القيم' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// تعيين سمة كافتراضية
router.put('/attributes/:id/default', authenticateToken, requireRole('admin'), async (c) => {
    const attributeId = parseInt(c.req.param('id'));
    const { propertyId } = await c.req.json();
    
    try {
        const db = drizzle(c.env.DB);
        await db.batch([
            db.update(attributes).set({ isDefault: 0 }).where(eq(attributes.propertyId, propertyId)),
            db.update(attributes).set({ isDefault: 1 }).where(eq(attributes.id, attributeId))
        ]);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تعيين القيمة الافتراضية' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة خاصية جديدة
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, slug, type } = await c.req.json();
    if (!name || !type) return c.json({ message: 'الاسم والنوع مطلوبان' }, 400);
    
    const safeName = escapeHTML(String(name).substring(0, 100));
    const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
    const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
    const safeSlug = slug ? escapeHTML(String(slug).substring(0, 100)) : null;
    const safeType = escapeHTML(String(type).substring(0, 50));
    
    try {
        const db = drizzle(c.env.DB);
        const [result] = await db.insert(properties).values({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            slug: safeSlug,
            type: safeType
        }).returning({ id: properties.id });
        return c.json({ id: result.id, message: 'تم إنشاء الخاصية بنجاح' }, 201);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// تحديث خاصية
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { name, name_en, name_ku, slug, type } = await c.req.json();
    const id = parseInt(c.req.param('id'));
    
    const safeName = name ? escapeHTML(String(name).substring(0, 100)) : 'بدون اسم';
    const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 100)) : null;
    const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 100)) : null;
    const safeSlug = slug ? escapeHTML(String(slug).substring(0, 100)) : null;
    const safeType = type ? escapeHTML(String(type).substring(0, 50)) : 'text';
    
    try {
        const db = drizzle(c.env.DB);
        await db.update(properties).set({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            slug: safeSlug,
            type: safeType
        }).where(eq(properties.id, id));
        return c.json({ message: 'تم تحديث الخاصية بنجاح' });
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة سمة جديدة لخاصية
router.post('/:propertyId/attributes', authenticateToken, requireRole('admin'), async (c) => {
    const { value, value_en, value_ku, display_value } = await c.req.json();
    const propertyId = parseInt(c.req.param('propertyId'));
    if (!value) return c.json({ message: 'القيمة مطلوبة' }, 400);
    
    const safeValue = escapeHTML(String(value).substring(0, 100));
    const safeValueEn = value_en ? escapeHTML(String(value_en).substring(0, 100)) : null;
    const safeValueKu = value_ku ? escapeHTML(String(value_ku).substring(0, 100)) : null;
    const safeDisplay = display_value ? escapeHTML(String(display_value).substring(0, 100)) : null;
    
    try {
        const db = drizzle(c.env.DB);
        const [result] = await db.insert(attributes).values({
            propertyId: propertyId,
            value: safeValue,
            valueEn: safeValueEn,
            valueKu: safeValueKu,
            displayValue: safeDisplay
        }).returning({ id: attributes.id });
        return c.json({ id: result.id, message: 'تمت إضافة السمة بنجاح' }, 201);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// تحديث سمة (قيمة)
router.put('/attributes/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { value, value_en, value_ku, display_value } = await c.req.json();
    const id = parseInt(c.req.param('id'));
    if (!value) return c.json({ message: 'القيمة مطلوبة' }, 400);
    
    const safeValue = escapeHTML(String(value).substring(0, 100));
    const safeValueEn = value_en ? escapeHTML(String(value_en).substring(0, 100)) : null;
    const safeValueKu = value_ku ? escapeHTML(String(value_ku).substring(0, 100)) : null;
    const safeDisplay = display_value ? escapeHTML(String(display_value).substring(0, 100)) : null;
    
    try {
        const db = drizzle(c.env.DB);
        await db.update(attributes).set({
            value: safeValue,
            valueEn: safeValueEn,
            valueKu: safeValueKu,
            displayValue: safeDisplay
        }).where(eq(attributes.id, id));
        return c.json({ message: 'تم تحديث السمة بنجاح' });
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// حذف خاصية
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.delete(properties).where(eq(properties.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف الخاصية بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// حذف سمة
router.delete('/attributes/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.delete(attributes).where(eq(attributes.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف السمة بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

export default router;