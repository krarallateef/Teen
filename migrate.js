import 'dotenv/config.js';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dbPostgres from './db.js'; // ملف اتصال PostgreSQL

// مسار ملف SQLite القديم
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_PATH = path.resolve(__dirname, 'dress_store.db');
const sqliteDb = new sqlite3.Database(SQLITE_PATH);

// دالة مساعدة لقراءة البيانات من SQLite
const getSqliteData = (query) => {
    return new Promise((resolve, reject) => {
        sqliteDb.all(query, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};

async function migrate() {
    console.log("🚀 بدء عملية نقل البيانات من SQLite إلى PostgreSQL...");

    // ترتيب الجداول مهم جداً بسبب العلاقات (Foreign Keys)
    const tables = [
        { name: 'settings', idCol: 'id' },
        { name: 'blocked_numbers', idCol: null },
        { name: 'properties', idCol: 'id' },
        { name: 'attributes', idCol: 'id' },
        { name: 'categories', idCol: 'id' },
        { name: 'products', idCol: 'id' },
        { name: 'product_variants', idCol: 'id' },
        { name: 'product_images', idCol: 'id' },
        { name: 'orders', idCol: 'id' },
        { name: 'order_items', idCol: 'id' },
        { name: 'coupons', idCol: 'id' }
    ];

    try {
        for (const table of tables) {
            console.log(`📦 نقل جدول: ${table.name}...`);
            
            // 1. جلب البيانات من SQLite
            const rows = await getSqliteData(`SELECT * FROM ${table.name}`);
            
            if (rows.length === 0) {
                console.log(`⚠️ لا توجد بيانات في جدول ${table.name}.`);
                continue;
            }

            // 2. إدراج البيانات في PostgreSQL
            for (const row of rows) {
                const columns = Object.keys(row);
                // تحويل السلاسل النصية الفارغة إلى null فقط للأنواع الرقمية والتواريخ، وإبقاؤها فارغة للنصوص
                const values = Object.values(row).map((val, i) => {
                    if (val === '') {
                        const colName = columns[i];
                        // قائمة الأعمدة الرقمية والتواريخ التي يجب أن تكون null بدلاً من نص فارغ
                        const numericAndDateColumns = [
                            'expiry_date', 'created_at', 'cost_price', 'selling_price', 
                            'sale_price', 'total_amount', 'price', 'usage_limit', 
                            'usage_count', 'stock_quantity', 'parent_id', 'sort_order', 
                            'variant_id', 'is_active', 'is_deleted', 'is_read', 'is_default'
                        ];
                        if (numericAndDateColumns.includes(colName)) return null;
                        return ''; // إبقاء النصوص كـ String فارغ
                    }
                    return val;
                });
                
                // بناء استعلام INSERT متوافق مع Postgres
                const colNames = columns.join(', ');
                const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
                
                // استخدام ON CONFLICT لتجنب الأخطاء في حال وجود بيانات مسبقة
                let conflictClause = '';
                if (table.name === 'product_variants') {
                    conflictClause = `ON CONFLICT (sku) DO NOTHING`;
                } else if (table.name === 'coupons') {
                    conflictClause = `ON CONFLICT (code) DO NOTHING`;
                } else if (table.idCol) {
                    conflictClause = `ON CONFLICT (${table.idCol}) DO NOTHING`;
                } else if (table.name === 'blocked_numbers') {
                    conflictClause = `ON CONFLICT (phone) DO NOTHING`;
                }

                const sql = `INSERT INTO ${table.name} (${colNames}) VALUES (${placeholders}) ${conflictClause}`;
                
                try {
                    await dbPostgres.query(sql, values);
                } catch (insertErr) {
                    console.error(`❌ خطأ في إدراج صف بجدول ${table.name}:`, insertErr.message);
                }
            }
            
            console.log(`✅ تم نقل ${rows.length} صف إلى ${table.name}.`);

            // 3. تحديث الـ Sequence في Postgres (ضروري جداً للأعمدة SERIAL)
            if (table.idCol) {
                const seqQuery = `SELECT setval(pg_get_serial_sequence('${table.name}', '${table.idCol}'), coalesce(max(${table.idCol}), 1), max(${table.idCol}) IS NOT NULL) FROM ${table.name}`;
                await dbPostgres.query(seqQuery);
            }
        }

        console.log("\n✨ تمت عملية الهجرة بنجاح كامل!");
    } catch (error) {
        console.error("\n❌ حدث خطأ كارثي أثناء الهجرة:", error);
    } finally {
        sqliteDb.close();
        process.exit(0);
    }
}

// تشغيل عملية الهجرة مع معالجة الأخطاء
(async () => {
    try {
        await migrate();
    } catch (err) {
        console.error("💥 خطأ غير متوقع أثناء تشغيل السكربت:", err);
        process.exit(1);
    }
})();