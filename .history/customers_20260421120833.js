import { Hono } from 'hono';
import { authenticateToken } from '../auth.js';

const router = new Hono();

// جلب جميع الزبائن (المسجلين) لعرضهم في لوحة الإدارة
router.get('/', authenticateToken, async (c) => {
    try {
        const { results } = await c.env.DB.prepare(`
            SELECT id, full_name, email, role, created_at 
            FROM users 
            WHERE role = 'customer' OR role IS NULL 
            ORDER BY created_at DESC
        `).all();
        return c.json(results || []);
    } catch (err) {
        console.error("Error fetching customers:", err);
        return c.json({ error: 'حدث خطأ أثناء جلب بيانات الزبائن' }, 500);
    }
});

// حذف حساب زبون من لوحة التحكم
router.delete('/:id', authenticateToken, async (c) => {
    try {
        const id = c.req.param('id');
        await c.env.DB.prepare('DELETE FROM users WHERE id = ? AND role != "admin"').bind(id).run();
        return c.json({ message: 'تم حذف حساب الزبون بنجاح' });
    } catch (err) {
        console.error("Error deleting customer:", err);
        return c.json({ error: 'حدث خطأ أثناء حذف الحساب' }, 500);
    }
});

export default router;