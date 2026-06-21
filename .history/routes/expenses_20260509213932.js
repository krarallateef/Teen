import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { expenses } from './schema.js';
import { eq, desc } from 'drizzle-orm';

const router = new Hono();

// جلب جميع المصروفات
router.get('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        // تحديد أسماء الأعمدة لضمان التوافق التام مع الواجهة الأمامية (Frontend)
        const results = await db.select({
            id: expenses.id,
            amount: expenses.amount,
            category: expenses.category,
            note: expenses.note,
            expense_date: expenses.expenseDate,
            tracking_code: expenses.trackingCode,
            created_at: expenses.createdAt
        })
        .from(expenses)
        .orderBy(desc(expenses.expenseDate))
        .limit(1000);
        return c.json(results);
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة مصروف جديد
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const body = await c.req.json();
        
        // 🛡️ حماية: التحقق من أن المبلغ رقم صحيح وموجب
        const amount = parseFloat(body.amount);
        if (isNaN(amount) || amount <= 0) {
            return c.json({ message: 'يرجى إدخال مبلغ صحيح وموجب' }, 400);
        }

        // 🛡️ حماية XSS: تعقيم المدخلات النصية وتحديد طولها الأقصى لمنع استنزاف قاعدة البيانات
        const safeCategory = escapeHTML(String(body.category || 'أخرى').substring(0, 100));
        const safeNote = body.note ? escapeHTML(String(body.note).substring(0, 500)) : null;
        const safeTrackingCode = body.tracking_code ? escapeHTML(String(body.tracking_code).substring(0, 50)) : null;
        
        // 🛡️ حماية: التحقق من صحة التاريخ قبل إدراجه
        let safeDate = new Date().toISOString();
        if (body.expense_date && !isNaN(new Date(body.expense_date).getTime())) {
            safeDate = new Date(body.expense_date).toISOString();
        }

        const db = drizzle(c.env.DB);
        const [result] = await db.insert(expenses).values({
            amount: amount,
            category: safeCategory,
            note: safeNote,
            expenseDate: safeDate,
            trackingCode: safeTrackingCode
        }).returning({ id: expenses.id });
        
        return c.json({ message: 'تم إضافة المصروف بنجاح', id: result.id }, 201);
    } catch (err) {
        console.error("Expense Save Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// تحديث مصروف
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const id = c.req.param('id');
        const body = await c.req.json();
        
        // 🛡️ حماية: التحقق من أن المبلغ رقم صحيح وموجب
        const amount = parseFloat(body.amount);
        if (isNaN(amount) || amount <= 0) {
            return c.json({ message: 'يرجى إدخال مبلغ صحيح وموجب' }, 400);
        }
        
        // 🛡️ حماية XSS: تعقيم المدخلات النصية وتحديد طولها الأقصى
        const safeCategory = escapeHTML(String(body.category || 'أخرى').substring(0, 100));
        const safeNote = body.note ? escapeHTML(String(body.note).substring(0, 500)) : null;
        const safeTrackingCode = body.tracking_code ? escapeHTML(String(body.tracking_code).substring(0, 50)) : null;

        // 🛡️ حماية: التحقق من صحة التاريخ قبل تحديثه
        let safeDate = new Date().toISOString();
        if (body.expense_date && !isNaN(new Date(body.expense_date).getTime())) {
            safeDate = new Date(body.expense_date).toISOString();
        }

        const db = drizzle(c.env.DB);
        await db.update(expenses).set({
            amount: amount,
            category: safeCategory,
            note: safeNote,
            expenseDate: safeDate,
            trackingCode: safeTrackingCode
        }).where(eq(expenses.id, parseInt(id)));
        
        return c.json({ message: 'تم تحديث المصروف بنجاح' });
    } catch (err) {
        console.error("Expense Update Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// حذف مصروف
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const id = parseInt(c.req.param('id'));
        const db = drizzle(c.env.DB);
        await db.delete(expenses).where(eq(expenses.id, id));
        return c.json({ message: 'تم حذف المصروف بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

export default router;