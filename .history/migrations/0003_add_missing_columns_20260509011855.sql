-- إنشاء جداول الشحنات إذا لم تكن موجودة لضمان عمل تقرير الأرباح
CREATE TABLE IF NOT EXISTS shipments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_code TEXT UNIQUE NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shipment_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    variant_id INTEGER,
    quantity INTEGER DEFAULT 0,
    sold_quantity INTEGER DEFAULT 0,
    cost_price REAL DEFAULT 0,
    selling_price REAL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- تم إزالة أسطر ALTER TABLE products لأن الأعمدة مضافة بالفعل في القاعدة
-- محاولة إضافتها مرة أخرى تسبب خطأ SQLITE_ERROR: duplicate column name
-- إذا واجهت خطأ (no such column) في جدول المنتجات مستقبلاً، أضف العمود الناقص هنا فقط.
