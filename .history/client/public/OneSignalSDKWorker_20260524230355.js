importScripts('https://cdn.onesignal.com/sdks/OneSignalSDKWorker.js');

// 🚀 التقاط حدث النقر على الإشعارات المحلية (الخاصة بلوحة التحكم) داخل الـ Service Worker
self.addEventListener('notificationclick', function(event) {
    // نتحقق مما إذا كان الإشعار هو إشعار الآدمن المحلي لتجنب التعارض مع إشعارات الزبائن من OneSignal
    if (event.notification.title && event.notification.title.includes('طلب جديد!')) {
        event.notification.close(); // إغلاق الإشعار عند الضغط عليه
        
        // استخراج الرابط الممرر في كائن الـ data، أو استخدام مسار افتراضي
        let urlToOpen = event.notification.data && event.notification.data.url 
                          ? event.notification.data.url 
                          : '/kida-secure-panel/orders';

        // 🚀 تحويل الرابط النسبي إلى رابط كامل (Absolute URL) لتجنب حظر المتصفحات لفتح النوافذ في الخلفية
        if (urlToOpen.startsWith('/')) {
            urlToOpen = self.location.origin + urlToOpen;
        }

        event.waitUntil(
            clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windowClients) {
                // 1. إذا كانت لوحة الإدارة مفتوحة في إحدى النوافذ، قم بجلبها للمقدمة وتوجيهها
                for (let i = 0; i < windowClients.length; i++) {
                    let client = windowClients[i];
                    if (client.url.includes('/kida-secure-panel') && 'focus' in client) {
                        client.navigate(urlToOpen); // توجيه النافذة الحالية
                        return client.focus();      // التركيز عليها
                    }
                }
                // 2. إذا لم يكن المتجر مفتوحاً نهائياً، قم بفتح نافذة جديدة
                if (clients.openWindow) {
                    return clients.openWindow(urlToOpen);
                }
            })
        );
    }
});