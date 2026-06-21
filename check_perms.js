import * as db from './db.js';

async function checkPermissions() {
    try {
        console.log("⏳ جاري فحص صلاحيات الكتابة على قاعدة البيانات...");

        // Test write permissions by creating and dropping a temporary table
        await db.run('CREATE TABLE IF NOT EXISTS _permission_test (id INTEGER);');
        console.log("✅ صلاحية إنشاء الجداول: متاحة (نعم)");

        await db.run('DROP TABLE _permission_test;');
        console.log("✅ صلاحية حذف الجداول: متاحة (نعم)");

        console.log("------------------------------------");
        console.log("✅ تم فحص الصلاحيات الأساسية بنجاح.");
        console.log("------------------------------------");

    } catch (err) {
        console.error("❌ فشل فحص الصلاحيات:", err.message);
        console.error("❌ تنبيه: قد لا تملك صلاحيات كافية للكتابة على قاعدة البيانات.");
    } finally {
        if (typeof process !== 'undefined' && process.exit) {
            process.exit(0);
        }
    }
}

checkPermissions();