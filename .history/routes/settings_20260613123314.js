import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { verify } from 'hono/jwt';
import { drizzle } from 'drizzle-orm/d1';
import { settings as settingsTable } from './schema.js';
import { sql } from 'drizzle-orm';
import { hashData } from './helpers.js';

const router = new Hono();

// GET /api/settings - جلب الإعدادات (عام للزوار، ومفصل للمدراء)
router.get('/', async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select().from(settingsTable);
        const settings = results.reduce((acc, { key, value }) => {
            acc[key] = value;
            return acc;
        }, {});

        // التحقق مما إذا كان الطلب قادماً من مدير لعرض الإعدادات الحساسة
        let isAdmin = false;
        const authHeader = c.req.header('Authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
                const token = authHeader.split(' ')[1];
                const payload = await verify(token, c.env.JWT_SECRET, 'HS256');
                if (payload && (payload.role === 'admin' || payload.role === 'super_admin')) {
                    isAdmin = true;
                }
            } catch (e) { /* تجاهل الخطأ إذا كان التوكن غير صالح للزوار */ }
        }

        // 🛡️ إخفاء البيانات الحساسة عن الزوار العاديين لتجنب تسريبها
        if (!isAdmin) {
            const sensitiveKeys = [
                'store_api_token', 
                'meta_access_token', 
                'meta_test_event_code', 
                'woocommerce_consumer_key', 
                'woocommerce_consumer_secret'
            ];
            sensitiveKeys.forEach(k => delete settings[k]);
        }

        return c.json(settings);
    } catch (err) {
        console.error("Settings fetch error:", err);
        return c.json({ error: 'فشل جلب الإعدادات' }, 500);
    }
});

// POST /api/settings - حفظ إعداد واحد (محمي للمدير فقط)
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const { key, value } = await c.req.json();
        if (!key) {
            return c.json({ error: 'المفتاح مطلوب' }, 400);
        }

        if (typeof key !== 'string' || key.length > 100) {
            return c.json({ error: 'صيغة المفتاح غير صالحة' }, 400);
        }
        
        let finalValue = value === undefined ? null : String(value);
        // 🛡️ تشفير التوكن (SHA-256) قبل الحفظ في قاعدة البيانات
        if (key === 'store_api_token' && finalValue) {
            finalValue = await hashData(finalValue);
        }

        const db = drizzle(c.env.DB);
        await db.insert(settingsTable)
            .values({ key, value: finalValue })
            .onConflictDoUpdate({ target: settingsTable.key, set: { value: finalValue } });

        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حفظ الإعداد بنجاح' });
    } catch (err) {
        console.error("Setting save error:", err);
        return c.json({ error: 'فشل حفظ الإعداد' }, 500);
    }
});

// POST /api/settings/bulk - حفظ مجموعة إعدادات (محمي للمدير فقط)
router.post('/bulk', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const settings = await c.req.json();
        if (typeof settings !== 'object' || settings === null) {
            return c.json({ error: 'صيغة البيانات غير صالحة. يجب أن تكون كائن (object).' }, 400);
        }

        const valuesToInsert = await Promise.all(Object.entries(settings).map(async ([key, value]) => {
            let finalValue = value === undefined ? null : String(value);
            // 🛡️ تشفير التوكن (SHA-256) قبل الحفظ في قاعدة البيانات
            if (key === 'store_api_token' && finalValue) {
                finalValue = await hashData(finalValue);
            }
            return { key, value: finalValue };
        }));

        if (valuesToInsert.length > 0) {
            const db = drizzle(c.env.DB);
            await db.insert(settingsTable)
                .values(valuesToInsert)
                .onConflictDoUpdate({ target: settingsTable.key, set: { value: sql`excluded.value` } });
        }
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات

        return c.json({ message: 'تم حفظ الإعدادات بنجاح' });
    } catch (err) {
        console.error("Bulk settings save error:", err);
        return c.json({ error: 'فشل حفظ الإعدادات' }, 500);
    }
});

export default router;