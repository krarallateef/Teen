const db = require('./db');
const bcrypt = require('bcrypt');

async function resetAdminPassword(email, newPassword) {
    try {
        console.log(`⏳ جاري محاولة تحديث كلمة المرور للحساب: ${email}...`);

        // 1. تشفير كلمة المرور الجديدة
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

        // 2. تحديث الحقل في قاعدة البيانات
        const queryText = `
            UPDATE users 
            SET password_hash = $1 
            WHERE email = $2 
            RETURNING id, full_name, email;
        `;
        
        const res = await db.query(queryText, [hashedPassword, email]);

        if (res.rowCount === 0) {
            console.error("❌ خطأ: لم يتم العثور على مستخدم بهذا البريد الإلكتروني في قاعدة البيانات.");
        } else {
            console.log("✅ تم تحديث كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول بالبيانات الجديدة.");
            console.table(res.rows);
        }

    } catch (err) {
        console.error("❌ حدث خطأ أثناء عملية التحديث:", err.message);
    } finally {
        process.exit(0);
    }
}

// قم بتعديل البريد الإلكتروني وكلمة المرور الجديدة هنا
resetAdminPassword('admin@kidashop.com', 'NewSecurePass2026!');