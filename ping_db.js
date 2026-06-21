const db = require('./db');

async function pingDatabase() {
    try {
        console.log("⏳ جاري محاولة الاتصال بقاعدة البيانات...");
        
        // تنفيذ استعلام بسيط للتأكد من استجابة القاعدة
        const res = await db.query('SELECT NOW() as current_time, current_database() as db_name');
        
        console.log("✅ تم الاتصال بنجاح!");
        console.log("📊 معلومات الاتصال:");
        console.log(`- قاعدة البيانات: ${res.rows[0].db_name}`);
        console.log(`- توقيت السيرفر: ${res.rows[0].current_time}`);
    } catch (err) {
        console.error("❌ فشل الاتصال بقاعدة البيانات:");
        console.error(err.message);
    } finally {
        process.exit();
    }
}

pingDatabase();