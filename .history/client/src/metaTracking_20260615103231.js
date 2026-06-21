/**
 * دالة عامة لتتبع أي حدث Meta Pixel و CAPI
 * @param {string} eventName - اسم الحدث (مثال: ViewContent, AddToCart, Contact)
 * @param {object} customData - بيانات مخصصة للحدث (مثل content_ids, value, currency)
 * @param {object} userData - بيانات المستخدم (مثل الهاتف المشفر)
 * @param {string} eventUrl - رابط الصفحة التي تم منها الحدث
 */
export const trackMetaEvent = async (eventName, customData = {}, userData = {}, eventUrl = window.location.href) => {
    // توليد Event ID فريد للمطابقة بين المتصفح والسيرفر (Deduplication)
    const eventId = `evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    // 2. إطلاق حدث البكسل في المتصفح (Browser Pixel)
    if (typeof window !== 'undefined' && window.fbq) {
        window.fbq('track', eventName, customData, { eventID: eventId });
    }

    // 3. إرسال الحدث للـ CAPI Bridge (السيرفر) لضمان وصوله حتى لو توقف البكسل
    try {
        await fetch('/api/integrations/meta-capi/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventName, eventId, eventUrl, customData, userData })
        });
    } catch (err) {
        console.error("Meta CAPI Error:", err);
    }
};

/**
 * دالة هندسية موحدة لتتبع أحداث المنتجات في Meta Pixel و CAPI
 * تضمن تطابق المعرفات مع الكتالوج بصيغة [productId]_[variantId]
 */
export const trackProductEvent = async (eventName, product, selectedVariant, userData = {}) => {
    if (!product?.id || !selectedVariant?.id) return;

    // 1. بناء المعرف المركب ليتطابق 100% مع الكتالوج (productId_variantId)
    const combinedId = `${product.id}_${selectedVariant.id}`;
    const price = Number(selectedVariant.sale_price || selectedVariant.selling_price || 0);

    // توليد Event ID فريد للمطابقة بين المتصفح والسيرفر (Deduplication)
    const eventId = `evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    // 2. إطلاق حدث البكسل في المتصفح (Browser Pixel)
    if (typeof window !== 'undefined' && window.fbq) {
        window.fbq('track', eventName, {
            content_ids: [combinedId], // المعرف المركب
            content_type: 'product',
            value: price,
            currency: 'IQD',
            contents: [{ id: combinedId, quantity: 1 }]
        }, { eventID: eventId });
    }

    // 3. إرسال الحدث للـ CAPI Bridge (السيرفر) لضمان وصوله حتى لو توقف البكسل
    try {
        await fetch('/api/integrations/meta-capi/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                eventName,
                eventId,
                eventUrl: window.location.href,
                customData: {
                    value: price,
                    currency: 'IQD',
                    contents: [{ product_id: product.id, variant_id: selectedVariant.id, quantity: 1 }],
                    content_type: 'product'
                },
                userData // تمرير بيانات العميل إن وجدت
            })
        });
    } catch (err) {
        console.error("Meta CAPI Error:", err);
    }
};

/**
 * دالة لتتبع حدث "Search" من المتصفح والسيرفر
 * @param {string} searchString - الكلمة التي تم البحث عنها
 */
export const trackSearchEvent = async (searchString) => {
    if (!searchString || !searchString.trim()) return;

    const customData = {
        search_string: searchString.trim()
    };

    await trackMetaEvent('Search', customData);
};