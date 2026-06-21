console.log("🚀 بدء تشغيل سكربت إنشاء الحساب...");

async function registerUser(name, email, password) {
    const BASE_URL = 'https://shop.kida-iq.com/api';
    try {
        console.log(`⏳ جاري إنشاء حساب لـ: ${email} عبر API...`);

        const response = await fetch(`${BASE_URL}/admin/create-temp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("❌ خطأ:", data.message || "فشل إنشاء الحساب");
        } else {
            console.log("✅ تم إنشاء الحساب بنجاح:");
            console.log(data);
        }
    } catch (err) {
        console.error("❌ حدث خطأ أثناء الاتصال بالخادم:", err.message);
    }
}

// تنفيذ العملية بشكل متزامن ومضمون
(async () => {
    try {
        const adminEmail = process.env.ADMIN_EMAIL || 'info@kida-iq.app';
        const adminPassword = process.env.ADMIN_PASSWORD;

        if (!adminPassword) {
            console.error("❌ خطأ: الرجاء تمرير كلمة المرور عبر المتغير البيئي ADMIN_PASSWORD");
            process.exit(1);
        }

        await registerUser('Karrar', adminEmail, adminPassword);
        console.log("🏁 انتهت العملية.");
    } catch (e) {
        console.error("💥 خطأ غير متوقع:", e);
    } finally {
        process.exit(0);
    }
})();