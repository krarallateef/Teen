import { Hono } from 'hono';
import { authenticateToken } from '../auth.js';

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
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `).run();
};

// جلب جميع المصروفات
router.get('/', authenticateToken, async (c) => {
    try {
        await initTable(c.env.DB);
        const { results } = await c.env.DB.prepare('SELECT * FROM expenses ORDER BY expense_date DESC LIMIT 1000').all();
        return c.json(results);
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// إضافة مصروف جديد
router.post('/', authenticateToken, async (c) => {
    try {
        await initTable(c.env.DB);
        const body = await c.req.json();
        
        // تحويل المبالغ إلى أرقام لتفادي أخطاء D1_TYPE_ERROR وتحويل الحقول الفارغة لـ null
        const amount = parseFloat(body.amount);
        const category = body.category || 'أخرى';
        const note = body.note || null;
        const expenseDate = body.expense_date || new Date().toISOString();
        
        const result = await c.env.DB.prepare(
            'INSERT INTO expenses (amount, category, note, expense_date) VALUES (?, ?, ?, ?)'
        ).bind(amount, category, note, expenseDate).run();
        
        return c.json({ message: 'تم إضافة المصروف بنجاح', id: result.meta.last_row_id }, 201);
    } catch (err) {
        console.error("Expense Save Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// تحديث مصروف
router.put('/:id', authenticateToken, async (c) => {
    try {
        await initTable(c.env.DB);
        const id = c.req.param('id');
        const body = await c.req.json();
        
        const amount = parseFloat(body.amount);
        const category = body.category || 'أخرى';
        const note = body.note || null;
        const expenseDate = body.expense_date || new Date().toISOString();
        
        await c.env.DB.prepare(
            'UPDATE expenses SET amount = ?, category = ?, note = ?, expense_date = ? WHERE id = ?'
        ).bind(amount, category, note, expenseDate, id).run();
        
        return c.json({ message: 'تم تحديث المصروف بنجاح' });
    } catch (err) {
        console.error("Expense Update Error:", err);
        return c.json({ error: err.message }, 500);
    }
});

// حذف مصروف
router.delete('/:id', authenticateToken, async (c) => {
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