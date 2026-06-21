async function loginUser(email, password) {
    const BASE_URL = 'https://shop.kida-iq.com/api';
    try {
        console.log(`⏳ جاري تسجيل الدخول عبر API: ${email}...`);

        const response = await fetch(`${BASE_URL}/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("❌ خطأ:", data.message || "فشل تسجيل الدخول");
            return;
        }

        console.log("✅ تم تسجيل الدخول بنجاح!");
        console.log("🎫 التوكن الخاص بك (Token):");
        console.log(data.token); 
        
        return data.token;
    } catch (err) {
        console.error("❌ حدث خطأ أثناء الاتصال بالخادم:", err.message);
    } finally {
        process.exit();
    }
}

// تجربة تسجيل الدخول بالحساب الذي أنشأناه في الخطوة السابقة
loginUser('admin@kidashop.com', 'Kida2026@Pass');