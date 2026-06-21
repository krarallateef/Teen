// دالة مساعدة لإرسال إشعارات للزبون عبر OneSignal لضمان توافقيتها التامة مع الأندرويد والويب
export async function sendPushNotification(env, targetId, orderId, newStatus) {
    const ONESIGNAL_REST_API_KEY = env.ONESIGNAL_REST_API_KEY;
    const ONESIGNAL_APP_ID = env.ONESIGNAL_APP_ID || 'f143a9d5-e755-4f88-8dca-5a5be625e501';

    if (!ONESIGNAL_REST_API_KEY) {
        console.warn("⚠️ مفتاح ONESIGNAL_REST_API_KEY غير متوفر في متغيرات البيئة.");
        return;
    }

    let title = "تحديث بخصوص طلبك 📦";
    let body = `طلبك رقم #${orderId} الآن في حالة: ${newStatus}`;
    
    if (newStatus === 'الطلب بطريقه لك') {
        title = "طلبك في الطريق إليك! 🚚";
        body = `مندوب التوصيل في طريقه إليك لتسليم الطلب رقم #${orderId}. استعد!`;
    } else if (newStatus === 'تم تسليم لشركة التوصيل') {
        title = "تم تسليم طلبك لشركة التوصيل 📦";
        body = `طلبك رقم #${orderId} الآن بعهدة شركة التوصيل وسيبدأ مساره إليك قريباً.`;
    } else if (newStatus === 'تم استلام الطلب' || newStatus === 'مكتمل') {
        title = "تم تسليم الطلب ✅";
        body = `شكراً لتسوقك من كيدا شوب! نتمنى أن تنال المنتجات إعجابك.`;
    } else if (newStatus === 'تم رفض الطلب' || newStatus === 'ملغي') {
        title = "تم إلغاء الطلب ❌";
        body = `نأسف لإبلاغك بأنه تم إلغاء طلبك رقم #${orderId}. تواصل معنا للمزيد من التفاصيل.`;
    }

    try {
        const payload = {
            app_id: ONESIGNAL_APP_ID,
            target_channel: "push",
            include_subscription_ids: [targetId],
            headings: { "en": title, "ar": title },
            contents: { "en": body, "ar": body },
            data: { orderId: String(orderId), status: newStatus }
        };

        const response = await fetch('https://onesignal.com/api/v1/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Basic ${ONESIGNAL_REST_API_KEY}` },
            body: JSON.stringify(payload)
        });
        
        if (!response.ok) console.error("OneSignal Send Error Details:", await response.json());
    } catch (e) {
        console.error("OneSignal Exception:", e);
    }
}

// دالة مساعدة لإرسال الأخطاء الحرجة مباشرة إلى تليجرام للإدارة الفورية
export async function sendTelegramError(env, message, errorDetails) {
    const TELEGRAM_BOT_TOKEN = env.TELEGRAM_BOT_TOKEN;
    const TELEGRAM_CHAT_ID = env.TELEGRAM_CHAT_ID;
    if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
        try {
            const text = `🚨 <b>خطأ حرج في النظام</b>\n\n📌 <b>المشكلة:</b> ${message}\n🔍 <b>التفاصيل:</b> <code>${errorDetails}</code>`;
            await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ chat_id: String(TELEGRAM_CHAT_ID), text: text, parse_mode: 'HTML' }) });
        } catch (e) { console.error('Failed to send Telegram error:', e); }
    }
}

// دالة مساعدة لإرسال إشعارات الطلبات الجديدة مباشرة إلى تليجرام
export async function sendTelegramOrder(env, orderData, origin) {
    const TELEGRAM_BOT_TOKEN = env.TELEGRAM_BOT_TOKEN;
    const TELEGRAM_CHAT_ID = env.TELEGRAM_CHAT_ID;
    if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
        try {
            const itemsCount = orderData.itemsCount || (orderData.items ? orderData.items.length : 0);
            let itemsList = '';
            if (orderData.items && orderData.items.length > 0) {
                itemsList = '\n' + orderData.items.map(item => {
                    const variantDetails = item.variant_details || (item.variant && item.variant.attributes ? item.variant.attributes.map(a => a.value).join(' - ') : '');
                    return `🔹 ${item.product?.name || 'منتج غير معروف'} ${variantDetails ? `(${variantDetails})` : ''} <b>x${item.quantity || 1}</b>`;
                }).join('\n') + '\n\n';
            } else {
                itemsList = '\n\n';
            }

            const telegramMessage = `🎉 <b>طلب جديد وصل!</b>\n\n` +
                                    `📦 <b>رقم الطلب:</b> #${orderData.orderId}\n` +
                                    `💰 <b>الإجمالي:</b> ${Number(orderData.total).toLocaleString()} د.ع\n` +
                                    `📞 <b>الزبون:</b> <code>${orderData.customerPhone}</code>\n` +
                                    `📍 <b>المحافظة:</b> ${orderData.governorate}\n` +
                                    `🛒 <b>المنتجات:</b> ${itemsCount} عنصر\n` +
                                    itemsList +
                                    `🔗 <a href="${origin}/kida-secure-panel/orders?search=${orderData.orderId}"><b>فتح الطلب في لوحة الإدارة</b></a>`;
            
            await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ chat_id: String(TELEGRAM_CHAT_ID), text: telegramMessage, parse_mode: 'HTML' }) });
        } catch (e) { console.error('Failed to send Telegram order notification:', e); }
    }
}