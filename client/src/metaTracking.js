import { generateEventId } from './utils/cryptoUtils.js';

/**
 * وِحدة تتبع أحداث Meta Pixel و Conversion API المحمية
 */

export const trackPageView = (path) => {
    const eventId = generateEventId();
    if (window.fbq) {
        window.fbq('track', 'PageView', {}, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track('PageView', { event_id: eventId, page_path: path });
    }
};

export const trackSearchEvent = (searchTerm) => {
    const eventId = generateEventId();
    if (window.fbq) {
        window.fbq('track', 'Search', { search_string: searchTerm }, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track('Search', { event_id: eventId, search_string: searchTerm });
    }
};

export const trackProductEvent = (eventName, product, variant = null) => {
    const eventId = generateEventId();
    const currentVariant = variant || (product.variants && product.variants.find(v => v.is_default)) || product.variants?.[0];

    // ✅ المنطق المحمي للمعرف المركب (Product ID + Variant ID) لضمان مطابقة الكتالوج بدقة
    const combinedId = currentVariant ? `${product.id}_${currentVariant.id}` : String(product.id);

    // ✅ حساب السعر الذكي (Sale Price vs Selling Price)
    const price = currentVariant
        ? (currentVariant.sale_price > 0 && currentVariant.sale_price < currentVariant.selling_price
            ? currentVariant.sale_price
            : currentVariant.selling_price)
        : 0;

    const productData = {
        content_ids: [combinedId],
        content_name: product.name,
        content_type: 'product',
        value: price,
        currency: 'IQD',
        contents: [{
            id: combinedId,
            quantity: 1,
            item_price: price
        }]
    };

    if (window.fbq) {
        window.fbq('track', eventName, productData, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track(eventName, { event_id: eventId, ...productData });
    }
    if (window.ttq) {
        window.ttq.track(eventName, {
            content_id: combinedId,
            content_type: 'product',
            content_name: product.name,
            value: price,
            currency: 'IQD',
            event_id: eventId
        });
    }
};

export const trackContactEvent = (params = {}, product = null) => {
    const eventId = generateEventId();
    const productData = product ? {
        content_ids: [String(product.id)],
        content_name: product.name,
        content_type: 'product',
        value: product.variants?.[0]?.selling_price || 0,
        currency: 'IQD'
    } : {};

    if (window.fbq) {
        window.fbq('track', 'Contact', { ...productData, ...params }, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track('Contact', { event_id: eventId, content_category: 'WhatsApp', ...productData, ...params });
    }
};