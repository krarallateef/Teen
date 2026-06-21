// دالة آمنة جداً لفك تشفير مصفوفة المنتجات مهما كان شكلها في قاعدة البيانات
export const safeParseItems = (itemsRaw) => {
    if (!itemsRaw) return [];
    let parsed = itemsRaw;
    
    try {
        let maxLoops = 3;
        // الاستمرار بفك التشفير طالما أن القيمة لا تزال نصاً (لمواجهة التشفير المتعدد)
        while (typeof parsed === 'string' && maxLoops > 0) {
            maxLoops--;
            try {
                parsed = JSON.parse(parsed);
            } catch (e) {
                // محاولة تنظيف النص إذا كان يحتوي على أخطاء تهريب (تم إزالة new Function لمنع ثغرات RCE)
                try {
                    let cleaned = String(parsed).replace(/\\"/g, '"').replace(/^"|"$/g, '');
                    parsed = JSON.parse(cleaned);
                } catch (e2) {
                    break;
                }
            }
        }
    } catch(e) {
        console.error("Error parsing items:", e);
    }
    
    let itemsArray = [];
    if (Array.isArray(parsed)) {
        itemsArray = parsed;
    } else if (typeof parsed === 'object' && parsed !== null) {
        // البحث عن المصفوفة داخل الكائن أو تحويل قيم الكائن إلى مصفوفة
        itemsArray = parsed.items && Array.isArray(parsed.items) ? parsed.items : 
                     (parsed.cart && Array.isArray(parsed.cart) ? parsed.cart : Object.values(parsed));
    }
    
    // التأكد من فك تشفير أي عنصر داخلي مخزن كنص
    return itemsArray.map(item => {
        if (typeof item === 'string') {
            try { return JSON.parse(item); } catch(e) { return { product: { name: item } }; }
        }
        return item;
    });
};

// دالة مساعدة موحدة للترجمة خارج الحلقات التكرارية لتحسين الأداء
export const getLocalizedFeedValue = (obj, field, lang) => {
    if (!obj) return '';
    if (lang === 'ar') {
        const valAr = obj[`${field}_ar`] || obj[field] || '';
        const valKu = obj[`${field}_ku`] || '';
        const valEn = obj[`${field}_en`] || '';
        // إذا كانت القيمة العربية تطابق الكردية (ربما خطأ إدخال)، جرب الإنجليزية
        if (valAr && valKu && String(valAr).trim() === String(valKu).trim()) {
            return valEn || valAr;
        }
        return valAr || valEn;
    }
    const target = obj[`${field}_${lang}`];
    return (target && String(target).trim() !== '') ? target : (obj[field] || '');
};

// دالة لتعقيم النصوص ومنع هجمات XSS
export const escapeHTML = (str) => {
    if (!str) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;', '/': '&#x2F;', '`': '&#x60;', '=': '&#x3D;' };
    return String(str).replace(/[&<>"'`=\/]/g, function(m) {
        return map[m];
    });
};

// دالة مساعدة لتشفير البيانات بخوارزمية SHA-256 للتوافق مع Meta Conversions API
export const hashData = async (data) => {
    if (!data) return undefined;
    const msgBuffer = new TextEncoder().encode(String(data).trim().toLowerCase());
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

// تنسيق رقم الهاتف ليطابق الصيغة الدولية (العراق)
export const formatPhone = (phone) => {
    if (!phone) return '';
    let p = String(phone).replace(/\D/g, '');
    if (p.startsWith('0')) return '964' + p.substring(1);
    if (p.startsWith('7')) return '964' + p;
    return p;
};

// ترجمة وتنسيق المحافظة إلى الإنجليزية وبحروف صغيرة
export const formatCity = (city) => {
    if (!city) return '';
    const safeCity = String(city).trim();
    const iraqCities = {
        'بغداد': 'baghdad', 'البصرة': 'basrah', 'الموصل': 'mosul', 'نينوى': 'nineveh', 'أربيل': 'erbil', 'اربيل': 'erbil', 'النجف': 'najaf', 'كربلاء': 'karbala', 'كركوك': 'kirkuk', 'الأنبار': 'anbar', 'الانبار': 'anbar', 'ديالى': 'diyala', 'ذي قار': 'dhi qar', 'الناصرية': 'dhi qar', 'المثنى': 'muthanna', 'السماوة': 'muthanna', 'القادسية': 'al qadisiyyah', 'الديوانية': 'al qadisiyyah', 'ميسان': 'maysan', 'العمارة': 'maysan', 'واسط': 'wasit', 'الكوت': 'wasit', 'صلاح الدين': 'saladin', 'تكريت': 'saladin', 'دهوك': 'duhok', 'السليمانية': 'sulaymaniyah', 'بابل': 'babil', 'الحلة': 'babil'
    };
    return iraqCities[safeCity] || safeCity.toLowerCase();
};

// دالة للتحقق من توكن Cloudflare Turnstile
export const verifyTurnstile = async (secretKey, token, ip) => {
    if (!token) return false;
    const formData = new FormData();
    formData.append('secret', secretKey);
    formData.append('response', token);
    formData.append('remoteip', ip);

    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        body: formData,
        method: 'POST',
    });
    const outcome = await result.json();
    return outcome.success;
};

// دالة لتفريغ كاش الخلاصات (Feeds) من KV لضمان تحديث البيانات في فيسبوك وجوجل فوراً عند أي تغيير
export const invalidateFeedCache = async (kv) => {
    if (!kv) return;
    const langs = ['ar', 'en', 'ku'];
    const keys = [];
    langs.forEach(lang => {
        keys.push(`google_feed_${lang}`);
        keys.push(`facebook_feed_${lang}`);
        keys.push(`tiktok_feed_${lang}`);
    });
    keys.push('facebook_localization_feed');
    keys.push('site_settings');
    return Promise.all(keys.map(key => kv.delete(key).catch(() => {})));
};