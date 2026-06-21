import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { escapeHTML } from './helpers.js';

const router = new Hono();

// دالة مساعدة لإنشاء جدول المصروفات تلقائياً إذا لم يكن موجوداً
const initTable = async (DB) => {
    await DB.prepare(`
        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            amount REAL NOT NULL,
            category TEXT NOT NULL,
            note TEXT,
            expense_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            tracking_code TEXT
        )
    `).run();

    // تحديث الجدول القديم تلقائياً وإضافة عمود رمز التتبع (إذا لم يكن موجوداً)
    try { await DB.prepare("ALTER TABLE expenses ADD COLUMN tracking_code TEXT").run(); } catch(e) {}
};

// جلب جميع المصروفات
router.get('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        await initTable(c.env.DB);
        const { results } = await c.env.DB.prepare('SELECT * FROM expenses ORDER BY expense_date DESC LIMIT 1000').all();
        return c.json(results);
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة مصروف جديد
router.post('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        await initTable(c.env.DB);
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

        const result = await c.env.DB.prepare(
            'INSERT INTO expenses (amount, category, note, expense_date, tracking_code) VALUES (?, ?, ?, ?, ?)'
        ).bind(amount, safeCategory, safeNote, safeDate, safeTrackingCode).run();
        
        return c.json({ message: 'تم إضافة المصروف بنجاح', id: result.meta.last_row_id }, 201);
    } catch (err) {
        console.error("Expense Save Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// تحديث مصروف
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        await initTable(c.env.DB);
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

        await c.env.DB.prepare(
            'UPDATE expenses SET amount = ?, category = ?, note = ?, expense_date = ?, tracking_code = ? WHERE id = ?'
        ).bind(amount, safeCategory, safeNote, safeDate, safeTrackingCode, id).run();
        
        return c.json({ message: 'تم تحديث المصروف بنجاح' });
    } catch (err) {
        console.error("Expense Update Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// حذف مصروف
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        await initTable(c.env.DB);
        const id = c.req.param('id');
        await c.env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run();
        return c.json({ message: 'تم حذف المصروف بنجاح' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

export default router;