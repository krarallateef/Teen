import { generateEventId } from './helpers';

/**
 * وِحدة تتبع أحداث Meta Pixel و Conversion API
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

export const trackProductEvent = (product) => {
    const eventId = generateEventId();
    const productData = {
        content_ids: [product.id],
        content_name: product.name,
        content_type: 'product',
        value: product.variants?.[0]?.selling_price || 0,
        currency: 'IQD'
    };

    if (window.fbq) {
        window.fbq('track', 'ViewContent', productData, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track('ViewContent', { event_id: eventId, ...productData });
    }
};

// ✅ إضافة التصدير المفقود الذي تسبب في فشل الـ Build
export const trackContactEvent = (method = 'WhatsApp') => {
    const eventId = generateEventId();
    if (window.fbq) {
        window.fbq('track', 'Contact', { content_category: method }, { eventID: eventId });
    }
    if (window.zaraz) {
        window.zaraz.track('Contact', { event_id: eventId, content_category: method });
    }
};