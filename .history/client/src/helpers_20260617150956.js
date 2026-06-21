import { Capacitor } from '@capacitor/core';

// دالة لتوليد معرف فريد للحدث (لإلغاء التكرار مع CAPI)
export const generateEventId = () => 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11);

// دالة مساعدة لقراءة الكوكيز للحصول على معرّفات التتبع
const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return '';
};

// 🛡️ جلب رابط السيرفر وقص السلاش (/) الزائد من النهاية إذا وجد لضمان عدم تكسر الروابط
let API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
if (API_BASE_URL.endsWith('/')) {
    API_BASE_URL = API_BASE_URL.slice(0, -1);
}
// تصحيح الرابط الحي ليكون مطابقاً للباك إند الفعلي
const ACTIVE_BASE_URL = API_BASE_URL || (Capacitor.isNativePlatform() ? 'https://api.kida-iq.app' : '');

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
export const sanitizeUrl = (url) => {
    if (!url) return '';
    let trimmed = String(url).trim();
    
    // قص النطاق القديم إجبارياً لضمان عمل الصور من الخادم الحالي
    trimmed = trimmed.replace('https://kidapro-backend.krar-allateef.workers.dev', '');
    
    // منع روابط الجافاسكربت
    const cleanUrlForCheck = trimmed.toLowerCase().replace(/[\x00-\x1F\s]/g, '');
    if (cleanUrlForCheck.startsWith('javascript:')) {
        return '#';
    }
    
    // السماح بالروابط الخاصة مثل mailto و tel
    if (/^(mailto:|tel:)/i.test(trimmed)) {
        return trimmed;
    }
    
    // 🛡️ ترقية الروابط تلقائياً إلى HTTPS لمنع حظر أندرويد (Cleartext Traffic) للروابط القديمة
    if (trimmed.startsWith('http://') && !trimmed.includes('localhost') && !trimmed.match(/192\.168\.|172\.16\.|10\./)) {
        trimmed = trimmed.replace('http://', 'https://');
    }

    // إذا كان الرابط محلياً (blob أو data) نرجعه كما هو
    if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
        return trimmed;
    }
    
    // إذا كان الرابط كاملاً (http أو https) نرجعه كما هو
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }
    
    // معالجة المسارات النسبية وإضافة رابط السيرفر الأساسي إن وجد
    let finalPath = trimmed;
    if (!trimmed.startsWith('/') && !trimmed.startsWith('uploads/')) {
        finalPath = `/uploads/${trimmed}`;
    } else if (!trimmed.startsWith('/')) {
        finalPath = `/${trimmed}`;
    }
    
    return ACTIVE_BASE_URL ? `${ACTIVE_BASE_URL}${finalPath}` : finalPath;
};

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

// دالة لتعقيم النصوص ومنع هجمات XSS
export const escapeHTML = (str) => {
    if (!str) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;', '/': '&#x2F;', '`': '&#x60;', '=': '&#x3D;' };
    return String(str).replace(/[&<>"'`=\/]/g, function(m) {
        return map[m];
    });
};

// دالة لضغط الصور قبل الرفع باستخدام HTML5 Canvas
export const compressImage = async (file, maxWidth = 1024, quality = 0.8) => {
    if (!file.type.startsWith('image/')) return file;
    
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                
                // ملء الخلفية باللون الأبيض لمنع تحول الشفافية إلى لون أسود عند التحويل لـ JPEG
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {
                    if (blob) {
                        resolve(new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), { type: 'image/jpeg', lastModified: Date.now() }));
                    } else {
                        resolve(file);
                    }
                }, 'image/jpeg', quality);
            };
            img.onerror = () => resolve(file);
        };
        reader.onerror = () => resolve(file);
    });
};

// دالة جديدة لعرض الوقت بصيغة نسبية (مثل: منذ يومين)
export const formatRelativeTime = (dateString) => {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        // التأكد من أن التاريخ صالح قبل المتابعة
        if (isNaN(date.getTime())) {
            return dateString; // إرجاع النص الأصلي إذا كان التاريخ غير صالح
        }
        
        // استخدام Intl.RelativeTimeFormat المدمج في المتصفحات الحديثة
        const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
        
        const seconds = Math.floor((new Date() - date) / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);
        const months = Math.floor(days / 30.44);
        const years = Math.floor(days / 365.25);

        if (years > 0) return rtf.format(-years, 'year');
        if (months > 0) return rtf.format(-months, 'month');
        if (days > 0) return rtf.format(-days, 'day');
        if (hours > 0) return rtf.format(-hours, 'hour');
        if (minutes > 0) return rtf.format(-minutes, 'minute');
        return 'قبل لحظات';

    } catch (e) {
        return dateString; // في حال حدوث أي خطأ، أرجع التاريخ الأصلي
    }
};

// دالة لضمان قراءة التواريخ القادمة من قاعدة البيانات كتوقيت عالمي (UTC) ومن ثم تحويلها بدقة لتوقيت بغداد
export const getBaghdadTime = (dateString, type = 'full') => {
    if (!dateString) return '';
    try {
        let safeStr = String(dateString);
        if (!safeStr.includes('T') && !safeStr.includes('Z')) safeStr = safeStr.replace(' ', 'T') + 'Z';
        else if (safeStr.includes('T') && !safeStr.includes('Z') && !safeStr.includes('+')) safeStr = safeStr + 'Z';
        
        const date = new Date(safeStr);
        if (isNaN(date.getTime())) return dateString;

        if (type === 'date') return date.toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric' });
        if (type === 'time') return date.toLocaleTimeString('en-US', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hour12: true });
        if (type === 'ar-date') return date.toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad', year: 'numeric', month: 'long', day: 'numeric' });
        
        return date.toLocaleString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
    } catch (e) { return dateString; }
};

// دالة لتشفير البيانات الشخصية (SHA-256) للتوافق مع متطلبات Meta Advanced Matching
export const hashData = async (data) => {
    if (!data) return '';
    const trimmedData = String(data).trim().toLowerCase(); // ميتا تطلب أن تكون البيانات بأحرف صغيرة
    const utf8 = new TextEncoder().encode(trimmedData);
    const hashBuffer = await crypto.subtle.digest('SHA-256', utf8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

// دالة مساعدة لفك تشفير كيانات HTML
export const decodeHTML = (html) => {
    if (!html) return '';
    try {
        const txt = document.createElement('textarea');
        txt.innerHTML = html;
        return txt.value;
    } catch(e) {
        return html;
    }
};

// دالة مساعدة للتحقق مما إذا كان المنتج إكسسواراً
export const isAccessory = (p) => {
    if (!p || !p.category) return false;
    const keywords = ['إكسسوارات', 'حقائب', 'أحذية', 'اكسسوارات', 'حذاء', 'شنطة', 'ربطة', 'جوارب', 'طوق'];
    let pCats = [];
    if (Array.isArray(p.category)) {
        pCats = p.category;
    } else if (typeof p.category === 'string') {
        if (p.category.trim().startsWith('[')) {
            try { pCats = JSON.parse(p.category); } catch (e) { pCats = [p.category]; }
        } else {
            pCats = [p.category];
        }
    }
    return pCats.some(cat => keywords.some(kw => cat && typeof cat === 'string' && cat.includes(kw)));
};

// دالة للتحقق مما إذا كان المنتج يحتوي على التوصيل المجاني
export const isFreeShipping = (product) => {
    if (!product || !product.settings) return false;
    let settings = product.settings;
    if (typeof settings === 'string') {
        try { settings = JSON.parse(settings); } catch(e) { return false; }
    }
    return settings.free_shipping === true || settings.free_shipping === 'true';
};

export const isProductNew = (product) => {
    if (!product || !product.settings) return false;
    return product.settings.is_new === true || product.settings.is_new === 'true';
};

// دالة ذكية لالتقاط بيانات ميتا بيكسل (fbc, fbp) من الكوكيز، أو URL، أو توليدها كـ Fallback
export const getMetaPixelData = () => {
    let fbc = getCookie('_fbc') || localStorage.getItem('_fbc_fallback');
    let fbp = getCookie('_fbp') || localStorage.getItem('_fbp_fallback');

    const urlParams = new URLSearchParams(window.location.search);
    const fbclid = urlParams.get('fbclid');
    const currentTime = Date.now();

    // 1. توليد أو تحديث FBC عند وجود fbclid في الرابط
    if (fbclid && (!fbc || !fbc.includes(fbclid))) {
        fbc = `fb.1.${currentTime}.${fbclid}`;
        localStorage.setItem('_fbc_fallback', fbc);
        // محاولة زرع الكوكي يدوياً لضمان قراءته لاحقاً عبر السيرفر أو البيكسل
        document.cookie = `_fbc=${fbc}; path=/; max-age=7776000; SameSite=Lax`;
    }
    
    // 2. توليد FBP إذا كان غير موجود إطلاقاً كمعرف دائم للمتصفح
    if (!fbp) {
        const randomNum = Math.floor(Math.random() * 9999999999) + 1000000000;
        fbp = `fb.1.${currentTime}.${randomNum}`;
        localStorage.setItem('_fbp_fallback', fbp);
        document.cookie = `_fbp=${fbp}; path=/; max-age=7776000; SameSite=Lax`;
    }

    return { fbc, fbp, fbclid };
};

// دالة لإرسال أحداث CAPI من الفرونت إند (مساعدة)

// دالة مساعدة مركزية لاختيار الحقل المناسب للغة الحالية (DRY Principle)
export const getLocalizedField = (obj, field, activeLang) => {
    if (!obj) return '';
    if (activeLang === 'ar') {
        let val = obj[`${field}_ar`] || obj[field] || '';
        if (val && obj[`${field}_ku`] && String(val).trim() === String(obj[`${field}_ku`]).trim()) {
            val = obj[`${field}_en`] || '';
        }
        return val || obj[`${field}_en`] || obj[field] || '';
    }
    if (activeLang === 'en' && obj?.[`${field}_en`]) return obj[`${field}_en`];
    if (activeLang === 'ku' && obj?.[`${field}_ku`]) return obj[`${field}_ku`];
    return obj?.[field] || '';
};

// دالة مساعدة للترجمة التلقائية باستخدام واجهة جوجل المجانية (للنصوص القصيرة)
export const autoTranslate = async (text, targetLang) => {
    if (!text || !text.trim()) return '';
    try {
        // محرك جوجل يستخدم الرمز 'ckb' للكردية السورانية (بالأحرف العربية) بدلاً من 'ku' (بالأحرف اللاتينية)
        const googleLang = targetLang === 'ku' ? 'ckb' : targetLang;
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=${googleLang}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data && data[0]) {
            return data[0].map(chunk => chunk[0]).join('');
        }
        return text;
    } catch (error) {
        console.error('Translation error:', error);
        return text;
    }
};