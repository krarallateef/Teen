import sqlite3 from 'sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, 'dress_store.db');
const OUTPUT_FILE = path.resolve(__dirname, 'd1_data_export.sql');

// ترتيب الجداول مهم جداً بسبب العلاقات (Foreign Keys)
const TABLES = [
    'users',
    'categories',
    'properties',
    'attributes',
    'collections',
    'products',
    'product_collections',
    'product_variants',
    'product_images',
    'product_variant_attributes',
    'settings',
    'orders',
    'order_items',
    'blocked_numbers',
    'coupons'
];

async function exportData() {
    const db = new (sqlite3.verbose()).Database(DB_PATH);
    let sqlOutput = `-- KIDAPro D1 Data Export - Generated on ${new Date().toISOString()}\n`;
    sqlOutput += `PRAGMA foreign_keys = OFF;\n\n`;

    const getRows = (table) => {
        return new Promise((resolve, reject) => {
            db.all(`SELECT * FROM ${table}`, [], (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    };

    try {
        for (const table of TABLES) {
            console.log(`📦 جاري معالجة الجدول: ${table}...`);
            
            // التحقق من وجود الجدول قبل محاولة القراءة منه
            const tableExists = await new Promise((resolve) => {
                db.get("SELECT name FROM sqlite_master WHERE type='table' AND name=?", [table], (err, row) => {
                    resolve(!!row);
                });
            });

            if (!tableExists) {
                console.warn(`⚠️ الجدول ${table} غير موجود محلياً، سيتم تخطيه.`);
                continue;
            }

            const rows = await getRows(table);
            
            if (rows.length === 0) continue;

            sqlOutput += `-- Data for ${table}\n`;
            rows.forEach(row => {
                // تنظيف البيانات: إزالة عمود collections من جدول products لأنه تم استبداله بجدول product_collections
                if (table === 'products') {
                    delete row.collections;
                }

                const columns = Object.keys(row).join(', ');
                const values = Object.values(row).map(val => {
                    if (val === null) return 'NULL';
                    if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
                    return val;
                }).join(', ');

                sqlOutput += `INSERT OR IGNORE INTO ${table} (${columns}) VALUES (${values});\n`;
            });
            sqlOutput += `\n`;
        }

        sqlOutput += `PRAGMA foreign_keys = ON;`;

        fs.writeFileSync(OUTPUT_FILE, sqlOutput);
        console.log(`\n✨ تم بنجاح! الملف جاهز هنا: ${OUTPUT_FILE}`);
        console.log(`🚀 للرفع إلى Cloudflare، استخدم الأمر التالي:`);
        console.log(`npx wrangler d1 execute dress_store_db --remote --file=./d1_data_export.sql`);

    } catch (error) {
        console.error("❌ حدث خطأ أثناء التصدير:", error.message);
    } finally {
        db.close();
    }
}

exportData();