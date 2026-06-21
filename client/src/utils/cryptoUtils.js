// دالة لتوليد معرف فريد للحدث (لإلغاء التكرار مع CAPI) - نسخة نقية 100%
export const generateEventId = () => 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11);