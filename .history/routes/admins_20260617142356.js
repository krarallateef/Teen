import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import bcrypt from 'bcryptjs'; // Ensure bcryptjs is imported if used
import { invalidateFeedCache } from './helpers.js'; // استيراد دالة مسح الكاش
import { drizzle } from 'drizzle-orm/d1';
import { users } from './schema.js';
import { eq, sql } from 'drizzle-orm';
import { escapeHTML } from './helpers.js';
const router = new Hono();

// جلب جميع الحسابات (المدراء)
router.get('/', authenticateToken, async (c) => {
    try {
        const db = drizzle(c.env.DB);

        // إضافة أعمدة جدول المستخدمين تلقائياً لتفادي أخطاء 500
        try {
            await db.run(sql`ALTER TABLE users ADD COLUMN phone TEXT`);
            await db.run(sql`ALTER TABLE users ADD COLUMN page_name TEXT`);
        } catch(e) {}

        const results = await db.select().from(users).limit(100);
        
        // 🛡️ إرسال البيانات المطلوبة فقط وتجنب إرسال كلمة المرور المشفرة
        const safeResults = results.map(u => ({
            id: u.id,
            full_name: u.fullName,
            email: u.email,
            role: u.role || 'super_admin',
            is_active: u.isActive !== undefined ? u.isActive : 1,
            permissions: u.permissions || '[]',
            phone: u.phone || '',
            page_name: u.pageName || '',
            created_at: u.createdAt
        }));
        
        return c.json(safeResults);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// إضافة مستخدم جديد
router.post('/', authenticateToken, requireRole('super_admin'), async (c) => {
    try {
        const { full_name, email, password, role, is_active, permissions, phone, page_name } = await c.req.json();
        
        const db = drizzle(c.env.DB);
        const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
        
        if (existingUser.length > 0) {
            return c.json({ message: 'البريد الإلكتروني مستخدم مسبقاً' }, 400);
        }

        const password_hash = await bcrypt.hash(password, 10);
        
        const safeFullName = full_name ? escapeHTML(String(full_name).substring(0, 100)) : 'الإدارة';
        const safePhone = phone ? escapeHTML(String(phone).substring(0, 50)) : null;
        const safePageName = page_name ? escapeHTML(String(page_name).substring(0, 100)) : null;
        
        await db.insert(users).values({
            fullName: safeFullName,
            email: email,
            passwordHash: password_hash,
            role: role || 'admin',
            isActive: is_active !== undefined ? is_active : 1,
            permissions: permissions || '[]',
            phone: safePhone,
            pageName: safePageName
        });

        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم إضافة الحساب بنجاح' }, 201);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث بيانات مستخدم
router.put('/:id', authenticateToken, requireRole('super_admin'), async (c) => {
    try {
        const payload = c.get('jwtPayload');
        const adminId = c.req.param('id');
        const { full_name, email, password, role, is_active, permissions, phone, page_name } = await c.req.json();
        
        // Prevent disabling oneself
        if (payload.id && payload.id.toString() === adminId.toString() && is_active === 0) {
            return c.json({ message: 'لا يمكنك إيقاف حسابك الشخصي.' }, 400);
        }

        const db = drizzle(c.env.DB);
        const updateData = {
            email: email,
            role: role,
            isActive: is_active,
            permissions: permissions,
            phone: phone ? escapeHTML(String(phone).substring(0, 50)) : null,
            pageName: page_name ? escapeHTML(String(page_name).substring(0, 100)) : null
        };

        if (full_name !== undefined) updateData.fullName = escapeHTML(String(full_name).substring(0, 100));
        if (password) {
            updateData.passwordHash = await bcrypt.hash(password, 10);
        }

        await db.update(users).set(updateData).where(eq(users.id, parseInt(adminId)));

        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث البيانات بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تفعيل/إيقاف مستخدم
router.put('/:id/status', authenticateToken, requireRole('super_admin'), async (c) => {
    try {
        const payload = c.get('jwtPayload');
        const adminId = c.req.param('id');
        const { is_active } = await c.req.json();
        
        // Prevent disabling oneself
        if (payload.id && payload.id.toString() === adminId.toString() && is_active === 0) {
            return c.json({ message: 'لا يمكنك إيقاف حسابك الشخصي.' }, 400);
        }

        const db = drizzle(c.env.DB);
        await db.update(users).set({ isActive: is_active }).where(eq(users.id, parseInt(adminId)));
        
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تغيير حالة الحساب بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// حذف حساب (مدير)
router.delete('/:id', authenticateToken, requireRole('super_admin'), async (c) => {
    try {
        const payload = c.get('jwtPayload');
        const adminId = c.req.param('id');

        // Prevent deleting oneself
        if (payload.id && payload.id.toString() === adminId.toString()) {
            return c.json({ message: 'لا يمكنك حذف حسابك الشخصي.' }, 400);
        }

        const db = drizzle(c.env.DB);
        const result = await db.delete(users).where(eq(users.id, parseInt(adminId))).returning({ id: users.id });

        if (result.length === 0) {
            return c.json({ message: 'الحساب غير موجود' }, 404);
        }

        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف الحساب بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

export default router;