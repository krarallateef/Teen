import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { sendPushNotification, sendTelegramError, sendTelegramOrder } from '../notifications.js';
import { purgeProductCache } from './products.js'; // استيراد دالة مسح الكاش
import { getCookie } from 'hono/cookie';
import { hashData, formatPhone, formatCity, escapeHTML, verifyTurnstile, invalidateFeedCache } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { orders, orderItems, productVariants, products, shipmentItems, blockedNumbers, coupons, settings, abandonedCarts } from './schema.js';
import { eq, inArray, sql, desc, asc, and, or, ne, count } from 'drizzle-orm';

const router = new Hono();

// دالة مساعدة لمسح كاش المنتجات لضمان تحديث الواجهة فوراً عند تغير المخزون
// دالة مساعدة لمعالجة المخزون عند تغير حالة الطلب (إرجاع أو خصم)
async function updateOrderStockOnStatusChange(DB, orderId, oldStatus, newStatus) {
    const db = drizzle(DB);
    const isOldRejected = oldStatus === 'تم رفض الطلب' || oldStatus === 'ملغي';
    const isNewRejected = newStatus === 'تم رفض الطلب' || newStatus === 'ملغي';

    const variantUpdates = [];
    const shipmentUpdates = [];

    if (!isOldRejected && isNewRejected) {
        // حالة الرفض أو الإلغاء: إعادة الكميات إلى المخزون
        const items = await db.select({ variant_id: orderItems.variantId, quantity: orderItems.quantity }).from(orderItems).where(eq(orderItems.orderId, orderId));
        for (const item of items) {
            if (item.variant_id) {
                variantUpdates.push(
                    db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}` }).where(eq(productVariants.id, item.variant_id))
                );
                
                // إرجاع الكميات لدفعات الشحنات (LIFO)
                try {
                    let qtyToReturn = item.quantity;
                    const batches = await db.select({ id: shipmentItems.id, sold_quantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0)` })
                        .from(shipmentItems)
                        .where(and(eq(shipmentItems.variantId, item.variant_id), sql`COALESCE(${shipmentItems.soldQuantity}, 0) > 0`))
                        .orderBy(desc(shipmentItems.id));
                        
                    for (const batch of batches) {
                        if (qtyToReturn <= 0) break;
                        const returnNow = Math.min(batch.sold_quantity, qtyToReturn);
                        shipmentUpdates.push(
                            db.update(shipmentItems).set({ soldQuantity: sql`${shipmentItems.soldQuantity} - ${returnNow}` }).where(eq(shipmentItems.id, batch.id))
                        );
                        qtyToReturn -= returnNow;
                    }
                } catch(e) {}
            }
        }
    } else if (isOldRejected && !isNewRejected) {
        // التراجع عن الرفض (إعادة التفعيل): محاولة خصم الكميات من المخزون مجدداً
        const items = await db.select({ variant_id: orderItems.variantId, quantity: orderItems.quantity, product_name: orderItems.productName }).from(orderItems).where(eq(orderItems.orderId, orderId));
        const tempSuccessfulVariantUpdates = []; // Store successful updates temporarily for rollback
        let stockUpdateFailed = false;
        let failedItemName = '';

        for (const item of items) {
            if (item.variant_id) {
                // Check current stock before attempting to deduct
                const [currentStock] = await db.select({ stockQuantity: productVariants.stockQuantity }).from(productVariants).where(eq(productVariants.id, item.variant_id)).limit(1);
                if (!currentStock || currentStock.stockQuantity < item.quantity) {
                    stockUpdateFailed = true;
                    failedItemName = item.product_name;
                    break;
                } else {
                    variantUpdates.push(
                        db.update(productVariants)
                            .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${item.quantity}` })
                            .where(eq(productVariants.id, item.variant_id))
                    );
                    tempSuccessfulVariantUpdates.push({ id: item.variant_id, quantity: item.quantity });
                    
                    // خصم الكميات من دفعات الشحنات (FIFO)
                    try {
                        let qtyToDeduct = item.quantity;
                        const batches = await db.select({ id: shipmentItems.id, quantity: shipmentItems.quantity, sold_quantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0)`, adjusted_quantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0)` })
                            .from(shipmentItems)
                            .where(and(eq(shipmentItems.variantId, item.variant_id), sql`${shipmentItems.quantity} > (COALESCE(${shipmentItems.soldQuantity}, 0) + COALESCE(${shipmentItems.adjustedQuantity}, 0))`))
                            .orderBy(asc(shipmentItems.id));
                            
                        for (const batch of batches) {
                            if (qtyToDeduct <= 0) break;
                            const availableInBatch = batch.quantity - (batch.sold_quantity + batch.adjusted_quantity);
                            const deductNow = Math.min(availableInBatch, qtyToDeduct);
                            shipmentUpdates.push(
                                db.update(shipmentItems).set({ soldQuantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0) + ${deductNow}` }).where(eq(shipmentItems.id, batch.id))
                            );
                            qtyToDeduct -= deductNow;
                        }
                    } catch(e) {}
                }
            }
        }
        if (stockUpdateFailed) {
            // التراجع (Rollback) في حال فشل الخصم
            for (const update of tempSuccessfulVariantUpdates) { 
                await db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} + ${update.quantity}` }).where(eq(productVariants.id, update.id)); 
            }
            throw new Error(`عذراً، الكمية غير متوفرة للمنتج "${failedItemName}" حالياً لإعادة تفعيل الطلب.`);
        }
    }

    // Execute all collected updates in a single batch
    if (variantUpdates.length > 0 || shipmentUpdates.length > 0) {
        await db.batch([...variantUpdates, ...shipmentUpdates]);
    }

    // تحديث حالة المنتجات (إخفاء/إظهار) بناءً على إجمالي المخزون
    try {
        await db.run(sql`UPDATE products SET is_active = 0 WHERE is_active = 1 AND id IN (SELECT product_id FROM product_variants GROUP BY product_id HAVING SUM(CAST(stock_quantity AS INTEGER)) <= 0)`);
        await db.run(sql`UPDATE products SET is_active = 1 WHERE is_active = 0 AND id IN (SELECT product_id FROM product_variants GROUP BY product_id HAVING SUM(CAST(stock_quantity AS INTEGER)) > 0)`);
    } catch (e) {}
}

// دالة إرسال رسائل واتساب عبر Meta Cloud API
async function sendWhatsAppTemplate(env, toPhone, templateName, components = []) {
    const token = env.WA_ACCESS_TOKEN;
    const phoneId = env.WA_PHONE_NUMBER_ID;
    if (!token || !phoneId || !toPhone) return;

    // تهيئة رقم الهاتف بالصيغة الدولية المعتمدة لدى واتساب (بدون أصفار أو أقواس)
    let cleanPhone = String(toPhone).replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '964' + cleanPhone.substring(1);
    else if (cleanPhone.startsWith('7')) cleanPhone = '964' + cleanPhone;

    const url = `https://graph.facebook.com/v19.0/${phoneId}/messages`;
    const payload = {
        messaging_product: "whatsapp",
        to: cleanPhone,
        type: "template",
        template: {
            name: templateName,
            language: { code: "ar" }
        }
    };

    if (components && components.length > 0) {
        payload.template.components = components;
    }

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            console.error(`❌ WhatsApp API Error for ${templateName}:`, JSON.stringify(data));
        } else {
            console.log(`✅ WhatsApp message (${templateName}) sent successfully to ${cleanPhone}`);
        }
    } catch (err) {
        console.error('❌ WhatsApp Fetch Error:', err);
    }
}

// دالة مساعدة لمعالجة إشعارات الواتساب عند تغير حالة الطلب
async function notifyWhatsAppStatusChange(env, phone, orderId, newStatus) {
    if (!env.WA_ACCESS_TOKEN || !env.WA_PHONE_NUMBER_ID || !phone) return;
    
    let templateName = '';
    
    if (newStatus === 'في الطريق' || newStatus === 'الطلب بطريقه لك' || newStatus === 'تم تسليم لشركة التوصيل') {
        templateName = 'order_shipping_update'; 
    } else if (newStatus === 'تم استلام الطلب' || newStatus === 'مكتمل') {
        templateName = 'order_delivered'; 
    }

    if (templateName) {
        try {
            const db = drizzle(env.DB);
            const [orderData] = await db.select({ totalAmount: orders.totalAmount }).from(orders).where(eq(orders.id, parseInt(orderId))).limit(1);
            const totalText = orderData && orderData.totalAmount ? `${Number(orderData.totalAmount).toLocaleString()} د.ع` : 'غير محدد';

            await sendWhatsAppTemplate(env, phone, templateName, [
                {
                    type: "body",
                    parameters: [
                        { type: "text", text: String(orderId) },
                        { type: "text", text: totalText }
                    ]
                }
            ]);
        } catch (e) {
            console.error('Failed to send WhatsApp status notification:', e);
        }
    }
}

// نظام حماية للطلبات (Rate Limiting) لمنع الـ Spam
const orderRateLimiter = async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const now = Date.now();
    const windowSecs = 60 * 60; // ساعة واحدة
    const limit = 4; // 4 طلبات كحد أقصى في الساعة للـ IP الواحد

    const kv = c.env.SETTINGS_KV;
    if (!kv) return await next();

    const key = `rate_limit_order_${ip}`;
    const current = await kv.get(key);
    let count = current ? parseInt(current) : 0;

    if (count >= limit) {
        return c.json({ error: 'لقد قمت بإنشاء عدد كبير من الطلبات مؤخراً. يرجى المحاولة لاحقاً أو التواصل مع الدعم.' }, 429);
    }

    await kv.put(key, (count + 1).toString(), { expirationTtl: windowSecs });
    await next();
};

// إضافة طلب جديد (مسار عام للزبائن)
router.post('/create', orderRateLimiter, async (c) => {
    const body = await c.req.json();
    
    // 1 & 2. اصطياد المتغيرات القديمة والجديدة بذكاء لتجنب إرسال undefined لفيسبوك
    const incomingPhone = body.customerNumber || body.customer_phone || body.phone || '';
    const incomingEventId = body.event_id || body.eventId;
    const incomingCity = body.governorate || body.city || '';
    console.log("📦 استلام طلب جديد، هاتف:", incomingPhone, " | Event ID:", incomingEventId);
    
    const { landmark, notes, paymentMethod, total, items, couponCode, fcm_token, platform, cf_token } = body;

    // 🛡️ التحقق من Turnstile قبل معالجة أي بيانات في قاعدة البيانات
    const TURNSTILE_SECRET = c.env.TURNSTILE_SECRET_KEY;
    if (TURNSTILE_SECRET) {
        if (!cf_token) return c.json({ error: 'التحقق الأمني مطلوب لإتمام الطلب.' }, 403);
        const ip = c.req.header('cf-connecting-ip') || 'unknown';
        const isValid = await verifyTurnstile(TURNSTILE_SECRET, cf_token, ip);
        if (!isValid) {
            return c.json({ error: 'فشل التحقق الأمني (Bot Detection). يرجى إعادة المحاولة.' }, 403);
        }
    }
    
    // 🤖 اكتشاف المنصة الذكي للنسخ القديمة من التطبيق التي لا ترسل حقل platform
    const variantIdsToFetch = new Set();
    const productIdsToFetch = new Set();

    let detectedPlatform = platform || body.platform;
    const ua = c.req.header('user-agent') || '';
    
    // التصحيح: إذا لم تكن المنصة محددة أو تم إرسالها كـ "web" (الافتراضي للمتصفح)، نعتمد على User-Agent للتفرقة
    if (!detectedPlatform || detectedPlatform === 'web') {
        // إضافة Macintosh و Mac OS لاكتشاف أجهزة الآيباد الحديثة التي ترسل بصمة مشابهة للماك
        const isIOS = ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iPod') || ua.includes('Mac OS') || ua.includes('Macintosh');
        const isAndroid = ua.includes('Android');

        if (isIOS) {
            // تطبيقات الآيفون (WebView) لا تحتوي على كلمة "Safari"، بينما متصفح سفاري العادي يحتوي عليها
            if (!ua.includes('Safari') || ua.includes('Capacitor') || ua.includes('CFNetwork')) {
                detectedPlatform = 'ios'; // تطبيق الآيفون
            } else {
                detectedPlatform = 'web'; // متصفح سفاري العادي
            }
        } else if (isAndroid && ua.includes('wv')) {
            detectedPlatform = 'android'; // تطبيق الأندرويد
        } else {
            detectedPlatform = 'web'; // متصفح ويب عادي
        }
    }
    
    if (!items || !Array.isArray(items) || items.length === 0) {
        return c.json({ error: 'السلة فارغة أو البيانات غير صالحة' }, 400);
    }

    const db = drizzle(c.env.DB);

    try {
        const blockedCheck = await db.select({ phone: blockedNumbers.phone }).from(blockedNumbers).where(eq(blockedNumbers.phone, incomingPhone)).limit(1);
        if (blockedCheck.length > 0) return c.json({ message: 'الرقم محظور' }, 403);
    } catch (e) {
        console.error("💥 خطأ في الخادم:", e.message);
        try { c.executionCtx.waitUntil(sendTelegramError(c.env, 'تحقق الحظر (Create Order)', e.message)); } catch (err) {}
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
 // 🛡️ فحص الطلبات المكررة (Anti-Spam Check) لحماية المخزون من النقرات المزدوجة
    try {
        const safePhoneForCheck = escapeHTML(String(incomingPhone).substring(0, 50));
        const [recentDuplicateOrder] = await db.select({ id: orders.id })
            .from(orders)
            .where(
                and(
                    eq(orders.customerPhone, safePhoneForCheck),
                    sql`${orders.createdAt} >= datetime('now', '-1 minute')`
                )
            )
            .limit(1);

        if (recentDuplicateOrder) {
            console.warn(`🚨 منع طلب مكرر: تم رفض إنشاء طلب ثاني للرقم ${safePhoneForCheck} خلال دقيقة.`);
            return c.json({ error: 'لقد قمنا باستلام طلبك للتو! يرجى الانتظار دقيقة واحدة على الأقل لتجنب تكرار الطلب.' }, 429);
        }
    } catch (e) {
        console.error("خطأ في فحص الطلبات المكررة:", e.message);
        // نتابع التنفيذ بصمت في حال فشل الفحص لضمان عدم تعطل الطلبات السليمة
    }
    try {
        // 1. التحقق من الكوبون (إذا وجد)
        let discountValue = 0;
        let discountType = null;
        let validCouponId = null;
        if (couponCode) {
            const [coupon] = await db.select().from(coupons).where(and(eq(coupons.code, couponCode), eq(coupons.isActive, 1), sql`(${coupons.expiryDate} IS NULL OR ${coupons.expiryDate} >= CURRENT_DATE)`)).limit(1);
            if (coupon && (!coupon.usage_limit || coupon.usage_count < coupon.usage_limit)) {
                discountValue = coupon.discountValue;
                discountType = coupon.discountType;
                validCouponId = coupon.id;
            } else {
                return c.json({ error: 'الكوبون غير صالح أو منتهي' }, 400);
            }
        }

        // 2. التحقق من الأسعار الحقيقية من قاعدة البيانات
        let realSubtotal = 0;
        const validItems = [];
        
        for (const item of items) {
            if (!item.variant || !item.variant.id) continue;

            // 🔴 حماية حاسمة: منع الكميات السالبة أو العشرية أو الصفر
            if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
                return c.json({ error: `الكمية غير صالحة للمنتج "${item.product?.name || 'مجهول'}"` }, 400);
            }

            const [realVariant] = await db.select({
                selling_price: productVariants.sellingPrice,
                sale_price: productVariants.salePrice,
                stock_quantity: productVariants.stockQuantity,
                cost_price: productVariants.costPrice
            }).from(productVariants).where(eq(productVariants.id, item.variant.id)).limit(1);
            
            if (!realVariant) continue;
            
            if (realVariant.stock_quantity < item.quantity) {
                return c.json({ error: `نعتذر، الكمية المطلوبة من "${item.product.name}" غير متوفرة. المتاح: ${realVariant.stock_quantity}` }, 400);
            }

            const realPrice = (realVariant.sale_price > 0 && realVariant.sale_price < realVariant.selling_price) ? realVariant.sale_price : realVariant.selling_price;
            realSubtotal += (realPrice * item.quantity);
            
            validItems.push({
                ...item,
                securePrice: realPrice,
                secureCost: realVariant.cost_price || 0
            });
        }

        // 3. الحساب النهائي والآمن للمجموع في الخادم (تجاهل القيمة المرسلة من العميل تماماً)
        let shippingCost = 5000; // السعر الافتراضي المحدث
        let hasFreeShippingProduct = false;

        for (const vItem of validItems) {
            const productId = vItem.product?.id || vItem.product_id;
            if (productId) {
                const [productRec] = await db.select({ settings: products.settings }).from(products).where(eq(products.id, productId)).limit(1);
                if (productRec && productRec.settings) {
                    let pSet = productRec.settings;
                    if (typeof pSet === 'string') { try { pSet = JSON.parse(pSet); } catch(e){} }
                    if (pSet && (pSet.free_shipping === true || pSet.free_shipping === 'true')) {
                        hasFreeShippingProduct = true;
                        break;
                    }
                }
            }
        }

        try {
            const results = await db.select({ key: settings.key, value: settings.value }).from(settings).where(inArray(settings.key, ['shipping_cost', 'free_shipping_threshold', 'shipping_type', 'governorate_shipping_costs']));
            const dbSettings = {};
            results.forEach(r => { dbSettings[r.key] = r.value; });

            const threshold = dbSettings.free_shipping_threshold ? parseInt(dbSettings.free_shipping_threshold) : null;
            const defaultShippingCost = dbSettings.shipping_cost ? parseInt(dbSettings.shipping_cost) : 5000;

            if (hasFreeShippingProduct) {
                shippingCost = 0;
            } else if (threshold && realSubtotal >= threshold) {
                shippingCost = 0;
            } else if (dbSettings.shipping_type === 'governorate' && dbSettings.governorate_shipping_costs) {
                const govCosts = JSON.parse(dbSettings.governorate_shipping_costs);
            shippingCost = govCosts[incomingCity] ? parseInt(govCosts[incomingCity]) : defaultShippingCost;
            } else {
                shippingCost = defaultShippingCost;
            }
        } catch(e) { console.error('Error fetching shipping settings', e); }

        let finalServerTotal = realSubtotal; // خصم الكوبون يجب أن يطبق على المنتجات فقط وليس التوصيل
        if (discountType === 'percentage') finalServerTotal -= (finalServerTotal * (discountValue / 100));
        else if (discountType === 'fixed') finalServerTotal -= discountValue;
        finalServerTotal = Math.max(0, finalServerTotal); // منع المبالغ السالبة
        finalServerTotal += shippingCost; // إضافة أجور التوصيل بعد تطبيق الخصم

        const customerPhone = incomingPhone;
        const currentPaymentMethod = paymentMethod || body.payment_method || 'cash_on_delivery';

        // 🛡️ حماية XSS: تعقيم المدخلات التي يكتبها الزبون لمنع حقن السكربتات وتحديد طولها الأقصى لمنع الإغراق
        const safePhone = escapeHTML(String(customerPhone).substring(0, 50));
        const safeGov = escapeHTML(String(incomingCity || 'البصرة').substring(0, 100));
        const safeLandmark = escapeHTML(String(landmark || body.landmark || '').substring(0, 255));
        const safeNotes = (notes || body.notes) ? escapeHTML(String(notes || body.notes).substring(0, 1000)) : null;
        const safeCoupon = (couponCode || body.couponCode) ? escapeHTML(String(couponCode || body.couponCode).substring(0, 50)) : null;

        const [orderResult] = await db.insert(orders).values({
            customerPhone: safePhone,
            governorate: safeGov,
            landmark: safeLandmark,
            notes: safeNotes,
            paymentMethod: escapeHTML(String(currentPaymentMethod).substring(0, 50)),
            totalAmount: Number(finalServerTotal || 0),
            couponCode: safeCoupon,
            status: 'بانتظار التأكيد',
            fcmToken: fcm_token || body.fcm_token || null,
            platform: detectedPlatform || 'web'
        }).returning({ id: orders.id });
        
        const orderId = orderResult.id;

        // زيادة عدد الاستخدامات للكوبون بعد ضمان نجاح إدخال الطلب
        if (validCouponId) {
            // حماية التزامن: التأكد من عدم تجاوز الحد حتى في لحظة التحديث نفسها
            const updateCoupon = await db.update(coupons)
                .set({ usageCount: sql`${coupons.usageCount} + 1` })
                .where(and(eq(coupons.id, validCouponId), sql`(${coupons.usageLimit} IS NULL OR ${coupons.usageCount} < ${coupons.usageLimit})`))
                .returning({ id: coupons.id });
                
            if (updateCoupon.length === 0) {
                await db.delete(orders).where(eq(orders.id, orderId));
                return c.json({ error: 'عذراً، هذا الكوبون وصل للحد الأقصى من الاستخدامات للتو.' }, 409);
            }
        }

        let failedItem = null;
        const orderItemValues = [];
        const stockUpdateBatch = [];
        const shipmentUpdateBatch = [];

        for (const item of validItems) {
            const variantDetails = item.variant.attributes ? item.variant.attributes.map(a => a.value).join(' - ') : '';
            
            orderItemValues.push({
                orderId: orderId,
                productName: item.product?.name || 'منتج غير معروف',
                variantDetails: item.variant_details || variantDetails || '',
                quantity: Number(item.quantity || 1),
                price: Number(item.securePrice || item.price || 0),
                variantId: item.variant?.id || null,
                costPrice: Number(item.secureCost || item.cost_price || 0)
            });

            // 🔴 حماية ضد التزامن (Race Condition): الخصم بشرط أن لا ينزل تحت الصفر
            stockUpdateBatch.push(db.update(productVariants)
                .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${item.quantity}` })
                .where(and(eq(productVariants.id, item.variant.id), sql`${productVariants.stockQuantity} >= ${item.quantity}`))
                .returning({ id: productVariants.id }));

            // 🚀 إضافة منطق الـ FIFO لخصم الكميات من دفعات الشحنات (Cost Center Matching)
            try {
                let qtyToDeduct = item.quantity;
                const batches = await db.select({ id: shipmentItems.id, quantity: shipmentItems.quantity, sold_quantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0)`, adjusted_quantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0)` })
                    .from(shipmentItems)
                    .where(and(eq(shipmentItems.variantId, item.variant.id), sql`${shipmentItems.quantity} > (COALESCE(${shipmentItems.soldQuantity}, 0) + COALESCE(${shipmentItems.adjustedQuantity}, 0))`))
                    .orderBy(asc(shipmentItems.id));
                    
                for (const batch of batches) {
                    if (qtyToDeduct <= 0) break;
                    const availableInBatch = batch.quantity - (batch.sold_quantity + batch.adjusted_quantity);
                    const deductNow = Math.min(availableInBatch, qtyToDeduct);
                    stockUpdateBatch.push(
                        db.update(shipmentItems)
                          .set({ soldQuantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0) + ${deductNow}` })
                          .where(eq(shipmentItems.id, batch.id))
                    );
                    qtyToDeduct -= deductNow;
                }
            } catch(e) { console.error("FIFO deduction failed on create:", e); }
        }

        // تنفيذ تحديث المخزون وإدراج العناصر دفعة واحدة
        const stockResults = await db.batch(stockUpdateBatch);
        
        // التحقق من نجاح خصم المخزون لجميع العناصر
        const failedIndex = stockResults.findIndex(r => r.length === 0);
        if (failedIndex !== -1) {
            // منطق التراجع (Rollback) موجود بالفعل في الكود الأصلي
            failedItem = validItems[failedIndex]; 
        } else {
            await db.insert(orderItems).values(orderItemValues);
            // ملاحظة: منطق الـ FIFO للشحنات يمكن معالجته هنا أيضاً في دفعة واحدة لاحقاً
        }
        
        if (failedItem) {
            // 🔄 التراجع عن الطلب (Rollback) لحماية سلامة البيانات بما أن Batch في D1 لا يتراجع تلقائياً عند عدم مطابقة شرط الـ WHERE
            await db.delete(orders).where(eq(orders.id, orderId));
            if (validCouponId) {
                await db.update(coupons).set({ usageCount: sql`${coupons.usageCount} - 1` }).where(eq(coupons.id, validCouponId));
            }
            
            const rollbackBatch = [];
            stockResults.forEach((res, idx) => {
                if (res.length > 0) {
                    const item = validItems[idx];
                    rollbackBatch.push(db.update(productVariants)
                        .set({ stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}` })
                        .where(eq(productVariants.id, item.variant.id)));
                }
            });
            if (rollbackBatch.length > 0) await db.batch(rollbackBatch);

            return c.json({ error: `نعتذر، لقد نفذت كمية المنتج "${failedItem.product?.name || 'المطلوب'}" للتو من قبل زبون آخر. يرجى مراجعة السلة.` }, 409);
        }
        
        // استدعاء وظيفة الإشعارات من سياق Hono
        const notifyAdmins = c.get('notifyAdmins');
        if (notifyAdmins) notifyAdmins({ type: 'NEW_ORDER', orderId });

        // إرسال إيميل تأكيد الطلب من الخادم بشكل آمن جداً ومحمي من التلاعب
        const RESEND_API_KEY = c.env.RESEND_API_KEY; 
        if (RESEND_API_KEY) {
            // بناء قائمة المنتجات بتنسيق HTML أنيق
            let itemsHtml = '<ul style="list-style: none; padding: 0;">';
            validItems.forEach(item => {
                const variantDetails = item.variant?.attributes ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => a.value).join(' - ') : Object.values(item.variant.attributes).map(a => a.value).join(' - ')) : '';
                itemsHtml += `<li style="margin-bottom: 10px; padding: 12px; background: #f9f9f9; border-radius: 8px; border: 1px solid #eee;">
                    <strong>${item.product?.name || 'منتج غير معروف'}</strong> ${variantDetails ? `<span style="color: #666; font-size: 0.9em;">(${variantDetails})</span>` : ''} <br> 
                    <span style="color: #BF651F; font-weight: bold;">الكمية: ${item.quantity || 1}</span> | السعر: ${(item.securePrice || item.price || 0).toLocaleString()} د.ع
                </li>`;
            });
            itemsHtml += '</ul>';

            c.executionCtx.waitUntil(
                fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        from: 'كيدا شوب <orders@kida-iq.app>',
                        to: ['info@kida-iq.app'],
                        subject: `طلب جديد رقم #${orderId}`,
                        html: `<div dir="rtl" style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; max-width: 600px; margin: auto;">
                            <h2 style="color: #BF651F; border-bottom: 2px solid #eee; padding-bottom: 10px;">يوجد طلب جديد! 🎉</h2>
                            <p><strong>رقم الطلب:</strong> #${orderId}</p>
                            <p><strong>الزبون:</strong> <span dir="ltr">${customerPhone}</span></p>
                        <p><strong>العنوان:</strong> ${incomingCity || 'البصرة'} - ${landmark || body.landmark || ''}</p>
                            <p><strong>المبلغ الإجمالي:</strong> <span style="color: #27ae60; font-weight: bold; font-size: 1.2em;">${finalServerTotal.toLocaleString()} د.ع</span></p>
                            <h3 style="margin-top: 25px; color: #555;">محتويات الطلب:</h3>
                            ${itemsHtml}
                        </div>`
                    })
                })
            );
        }

        // إرسال إشعار فوري عبر تيليجرام
        const TELEGRAM_BOT_TOKEN = c.env.TELEGRAM_BOT_TOKEN;
        const TELEGRAM_CHAT_ID = c.env.TELEGRAM_CHAT_ID;
        if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
            try {
                c.executionCtx.waitUntil(sendTelegramOrder(c.env, {
                    orderId: orderId,
                    total: finalServerTotal,
                    customerPhone: customerPhone,
                    governorate: incomingCity || 'البصرة',
                    items: validItems,
                    itemsCount: validItems.length
                }, new URL(c.req.url).origin));
        } catch (e) {
            console.error('Failed to schedule Telegram order notification:', e);
        }
        }

        // إرسال إشعار فوري للزبون عبر واتساب (Order Confirmation)
        if (c.env.WA_ACCESS_TOKEN && c.env.WA_PHONE_NUMBER_ID) {
            try {
                c.executionCtx.waitUntil(sendWhatsAppTemplate(c.env, customerPhone, "order_confirmation", [
                    {
                        type: "body",
                        parameters: [
                            { type: "text", text: String(orderId) },
                            { type: "text", text: `${finalServerTotal.toLocaleString()} د.ع` }
                        ]
                    }
                ]));
            } catch (e) {
                console.error('Failed to schedule WhatsApp order notification:', e);
            }
        }

         // ===== إرسال حدث الشراء (Purchase) إلى Meta Conversions API بشكل مشفر وآمن =====
        c.executionCtx.waitUntil((async () => {
            try {
                // 1. جلب إعدادات فيسبوك بيكسل من قاعدة البيانات ومتغيرات البيئة
                const settingsRes = await db.select({ key: settings.key, value: settings.value }).from(settings).where(inArray(settings.key, ['enable_conversions_api', 'facebook_pixel_id', 'meta_access_token', 'meta_test_event_code']));
                        const settingsObj = {};
                        settingsRes.forEach(r => { settingsObj[r.key] = r.value; });

                        const pixelId = String(settingsObj.facebook_pixel_id || c.env.META_PIXEL_ID || '').trim();
                        const accessToken = String(settingsObj.meta_access_token || c.env.META_ACCESS_TOKEN || '').trim();
                        const testCode = String(settingsObj.meta_test_event_code || c.env.META_TEST_EVENT_CODE || '').trim();

                // ✅ نعتبر الخدمة مفعلة إذا تم تشغيلها من اللوحة، أو إذا لم تُحفظ في اللوحة ولكن المعرفات متوفرة في بيئة العمل
                        const isCapiEnabled = settingsObj.enable_conversions_api === 'true' || c.env.ENABLE_CONVERSIONS_API === 'true' || (!settingsObj.enable_conversions_api && pixelId && accessToken);

                if (!isCapiEnabled || !pixelId || !accessToken) {
                    return; // CAPI غير مفعل صراحةً أو البيانات مفقودة
                }

                // 2. دوال التشفير والتنظيف المطلوبة من Meta (SHA-256)
                const hashVal = async (val) => {
                    if (!val) return undefined;
                    const normalized = String(val).trim().toLowerCase();
                    const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
                    return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('');
                };

                const clientIpAddress = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined;
                const clientUserAgent = c.req.header('user-agent') || undefined;
                const fbc = getCookie(c, '_fbc') || body.fbc || undefined;
                const fbp = getCookie(c, '_fbp') || body.fbp || undefined;

                // 3. استخراج وتشفير بيانات الزبون المتقدمة لرفع جودة المطابقة (Event Match Quality)
                const getGeoData = (gov) => {
                    const cleanGov = String(gov || '').trim();
                    const map = {
                        "بغداد": { ct: "baghdad", st: "bg", zp: "10001" },
                        "البصرة": { ct: "basrah", st: "ba", zp: "61001" },
                        "نينوى": { ct: "mosul", st: "ni", zp: "41001" },
                        "أربيل": { ct: "erbil", st: "ar", zp: "44001" },
                        "النجف": { ct: "najaf", st: "na", zp: "54001" },
                        "ذي قار": { ct: "nasiriyah", st: "dq", zp: "64001" },
                        "كركوك": { ct: "kirkuk", st: "ki", zp: "36001" },
                        "الأنبار": { ct: "ramadi", st: "an", zp: "31001" },
                        "ديالى": { ct: "baqubah", st: "di", zp: "32001" },
                        "بابل": { ct: "hillah", st: "bb", zp: "51001" },
                        "واسط": { ct: "kut", st: "wa", zp: "52001" },
                        "القادسية": { ct: "diwaniyah", st: "qa", zp: "58001" },
                        "السليمانية": { ct: "sulaymaniyah", st: "su", zp: "46001" },
                        "صلاح الدين": { ct: "tikrit", st: "sd", zp: "34001" },
                        "المثنى": { ct: "samawah", st: "mu", zp: "66001" },
                        "ميسان": { ct: "amarah", st: "ma", zp: "62001" },
                        "كربلاء": { ct: "karbala", st: "ka", zp: "56001" },
                        "دهوك": { ct: "duhok", st: "da", zp: "42001" }
                    };
                    return map[cleanGov] || { ct: cleanGov.toLowerCase().replace(/\s/g, ''), st: cleanGov.toLowerCase().replace(/\s/g, ''), zp: "00000" };
                };

            const geo = getGeoData(incomingCity);

                const hashedPhone = await hashVal(formatPhone(customerPhone));
                const hashedCity = await hashVal(geo.ct);
                const hashedState = await hashVal(geo.st);
                const hashedZip = await hashVal(geo.zp);
                const hashedCountry = await hashVal('iq');
                const hashedExternalId = await hashVal(String(orderId)); // تشفير رقم الطلب كـ ID خارجي

                const eventData = {
                    data: [
                        {
                            event_name: 'Purchase',
                            event_time: Math.floor(Date.now() / 1000),
                        event_id: incomingEventId || `evt_order_${orderId}`, // إلغاء التكرار مع المتصفح
                            action_source: 'website',
                            event_source_url: c.req.header('referer') || 'https://www.kida-iq.app/checkout',
                            user_data: {
                                client_ip_address: clientIpAddress,
                                client_user_agent: clientUserAgent,
                                ph: hashedPhone ? [hashedPhone] : undefined,
                                ct: hashedCity ? [hashedCity] : undefined,
                                st: hashedState ? [hashedState] : undefined,
                                zp: hashedZip ? [hashedZip] : undefined,
                                country: hashedCountry ? [hashedCountry] : undefined,
                                external_id: hashedExternalId || undefined, // يجب أن يكون String وليس Array
                                fbc: fbc,
                                fbp: fbp
                            },
                            custom_data: {
                                currency: 'IQD',
                                value: Number(finalServerTotal),
                                content_ids: validItems.map(item => {
                                    const pId = item.product?.id || item.product_id || '';
                                    const vId = item.variant?.id || item.variant_id || '';
                                    return `${pId}_${vId}`;
                                }).filter(id => id !== '_'),
                                contents: validItems.map(item => {
                                    const pId = item.product?.id || item.product_id || '';
                                    const vId = item.variant?.id || item.variant_id || '';
                                    return {
                                        id: String(`${pId}_${vId}`),
                                        quantity: Number(item.quantity || 1),
                                        item_price: Number(item.securePrice || item.price || 0)
                                    };
                                }),
                                content_type: 'product',
                                num_items: validItems.reduce((acc, item) => acc + Number(item.quantity || 1), 0),
                                order_id: String(orderId)
                            }
                        }
                    ]
                };

                if (testCode) {
                    eventData.test_event_code = testCode;
                }

                // 4. الإرسال إلى Meta Graph API
                // ✅ بناء الرابط بشكل آمن وتجريده من الأقواس أو المسافات المخفية
                const targetUrl = new URL(`https://graph.facebook.com/v19.0/${pixelId}/events`);
                targetUrl.searchParams.append('access_token', accessToken);

                const fbResponse = await fetch(targetUrl.toString(), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(eventData)
                });
                
                const fbResult = await fbResponse.json();
                if (!fbResponse.ok) {
                    console.error('❌ Meta CAPI Purchase Error:', fbResult);
                } else {
                    console.log('✅ Meta CAPI Purchase Success (Events Received):', fbResult.events_received);
                }
            } catch (err) {
                console.error('Meta CAPI Purchase Exception:', err.message);
            }
        })());
        // ================================================================================

        // 🧹 بمجرد إتمام الطلب بنجاح، نعتبر أن السلة المتروكة (إن وجدت) قد تم استردادها
        try {
            await db.update(abandonedCarts).set({ isRecovered: 1 }).where(eq(abandonedCarts.phone, safePhone));
        } catch(e) {}

        return c.json({ message: 'Order created', orderId }, 201);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        try { c.executionCtx.waitUntil(sendTelegramError(c.env, 'فشل إنشاء الطلب النهائي', error.message)); } catch (err) {}
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// نظام حماية لمسار التتبع لمنع التخمين العشوائي لأرقام الطلبات
const trackRateLimiter = async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const windowSecs = 10 * 60; // 10 دقائق
    const limit = 60; // 60 محاولة كحد أقصى للـ IP لتجنب حظر الزبائن الطبيعيين

    const kv = c.env.SETTINGS_KV;
    if (!kv) return await next();

    const key = `rate_limit_track_${ip}`;
    const current = await kv.get(key);
    let count = current ? parseInt(current) : 0;

    if (count >= limit) {
        return c.json({ message: 'تم تجاوز الحد المسموح لمحاولات التتبع. يرجى المحاولة لاحقاً.' }, 429);
    }

    await kv.put(key, (count + 1).toString(), { expirationTtl: windowSecs });
    await next();
};

// 🛠️ مسار سري لمسح الحظر الحالي عن الـ IP الخاص بك (مفيد جداً أثناء التطوير والاختبار)
router.get('/clear-track-limit', async (c) => {
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    if (c.env.SETTINGS_KV) {
        await c.env.SETTINGS_KV.delete(`rate_limit_track_${ip}`);
    }
    return c.json({ message: 'تم مسح سجل الحظر عن جهازك بنجاح ✅ يمكنك تجربة الدخول الآن دون انتظار.' });
});

// مسار عام لإلغاء الطلب من قبل الزبون (بشرط أن يكون بانتظار التأكيد)
router.put('/cancel', async (c) => {
    const { phone, orderId } = await c.req.json();
    if (!phone || !orderId) return c.json({ message: 'بيانات غير مكتملة' }, 400);

    try {
        const db = drizzle(c.env.DB);
        const [order] = await db.select({ status: orders.status, notes: orders.notes }).from(orders).where(and(eq(orders.customerPhone, phone), eq(orders.id, parseInt(orderId)))).limit(1);
        
        if (!order) return c.json({ message: 'الطلب غير موجود أو غير مصرح لك بإلغائه' }, 404);
        
        if (!order.status.includes('تأكيد') && !order.status.includes('جديد')) {
            return c.json({ message: 'لا يمكن إلغاء الطلب في هذه المرحلة. يرجى التواصل مع الدعم.' }, 400);
        }

        // إرجاع الكميات للمخزون تلقائياً
        await updateOrderStockOnStatusChange(c.env.DB, orderId, order.status, 'تم رفض الطلب');
        
        // إضافة ملاحظة توضح أن الإلغاء تم من قبل الزبون
        const cancelNote = '⚠️ تم إلغاء الطلب من قبل الزبون';
        const updatedNotes = order.notes ? `${order.notes}\n${cancelNote}` : cancelNote;
        
        // إرجاع حالة القراءة إلى 0 (غير مقروء) لكي يظهر كإشعار/تنبيه جديد للمدير
        await db.update(orders).set({ status: 'تم رفض الطلب', notes: updatedNotes, isRead: 0 }).where(eq(orders.id, parseInt(orderId)));

        return c.json({ message: 'تم إلغاء الطلب بنجاح' });
    } catch (err) {
        return c.json({ error: 'حدث خطأ داخلي' }, 500);
    }
});

// 🔴 التعديل هنا: مسار عام للبحث عن الطلب برقم الهاتف (بدون توكن)
router.get('/track', trackRateLimiter, async (c) => {
    const phone = c.req.query('phone');
    const orderId = c.req.query('orderId'); // المفتاح السري الجديد
    const fetchAll = c.req.query('all') === 'true'; // هل المطلوب جلب كل الطلبات (لصفحة حسابي)؟

    if (!phone || !orderId) {
        return c.json({ message: 'رقم الهاتف ورقم الطلب مطلوبان للتحقق من هويتك' }, 400);
    }

    try {
        const db = drizzle(c.env.DB);
        // التحقق من أن هذا الطلب يعود فعلاً لهذا الرقم (بمثابة تسجيل دخول)
        const [verifyCheck] = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.customerPhone, phone), eq(orders.id, parseInt(orderId)))).limit(1);
        
        if (!verifyCheck || verifyCheck.length === 0) {
            return c.json({ message: 'بيانات التحقق غير مطابقة، يرجى التأكد من رقم الهاتف ورقم الطلب.' }, 401);
        }

        let results;
        if (fetchAll) {
            // إرجاع كل الطلبات (لصفحة حسابي) بعد اجتياز التحقق الأمني أعلاه
            results = await db.select().from(orders).where(eq(orders.customerPhone, phone)).orderBy(desc(orders.createdAt));
        } else {
            // إرجاع الطلب المحدد فقط (لصفحة التتبع المباشر)
            results = await db.select().from(orders).where(and(eq(orders.customerPhone, phone), eq(orders.id, parseInt(orderId))));
        }
        
        // جلب المنتجات لكل طلب لعرضها في حساب الزبون والطباعة (محسن: جلب الكل في استعلام واحد)
        if (results && results.length > 0) {
            const orderIds = results.map(o => o.id);
            
            const allItems = await db.select({
                id: orderItems.id,
                order_id: orderItems.orderId,
                product_name: orderItems.productName,
                variant_details: orderItems.variantDetails,
                quantity: orderItems.quantity,
                price: orderItems.price,
                variant_id: orderItems.variantId,
                product_id: productVariants.productId,
                slug: products.slug
            }).from(orderItems)
              .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
              .leftJoin(products, eq(productVariants.productId, products.id))
              .where(inArray(orderItems.orderId, orderIds));

            const itemsByOrderId = allItems.reduce((acc, item) => {
                if (!acc[item.order_id]) acc[item.order_id] = [];
                acc[item.order_id].push(item);
                return acc;
            }, {});

            for (let order of results) {
                // تصحيح التوقيت ليعتبر UTC ويظهر بتوقيت العراق بشكل سليم في الواجهة
                if (order.created_at && typeof order.created_at === 'string' && !order.created_at.includes('T')) {
                    order.created_at = order.created_at.replace(' ', 'T') + 'Z';
                }
                if (order.date && typeof order.date === 'string' && !order.date.includes('T')) {
                    order.date = order.date.replace(' ', 'T') + 'Z';
                }
                const newItems = itemsByOrderId[order.id];
                if (newItems && newItems.length > 0) {
                    order.items = newItems;
                }
            }
        }
        
        return c.json(results || []);
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// جلب عدد الطلبات غير المقروءة (للتنبيهات الصوتية)
router.get('/unread-count', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const [result] = await db.select({ count: count() }).from(orders).where(or(eq(orders.isRead, 0), sql`${orders.isRead} IS NULL`));
        return c.json({ count: result.count || 0 });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// جلب جميع الطلبات (للمدير)
router.get('/', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);

        // محاولة إضافة أعمدة سلة المحذوفات تلقائياً (تتجاهل الخطأ إذا كانت موجودة مسبقاً)
        try {
            await db.run(sql`ALTER TABLE orders ADD COLUMN is_deleted INTEGER DEFAULT 0`);
            await db.run(sql`ALTER TABLE orders ADD COLUMN deleted_at DATETIME`);
        } catch (e) {}

        // التنظيف التلقائي للطلبات المحذوفة منذ أكثر من 7 أيام في الخلفية لمنع تأخير الاستجابة
        try {
            c.executionCtx.waitUntil((async () => {
                await db.run(sql`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE is_deleted = 1 AND deleted_at <= datetime('now', '-7 days'))`);
                await db.run(sql`DELETE FROM orders WHERE is_deleted = 1 AND deleted_at <= datetime('now', '-7 days')`);
            })());
        } catch (e) { console.error("Orders Cleanup error:", e); }

        const isStats = c.req.query('stats') === 'true';
        // حماية الخادم من الانهيار: وضع سقف أقصى حتى في حالة طلب الإحصائيات
        const limitValue = isStats ? 5000 : 1000;

        const results = await db.select({
            id: orders.id,
            customerNumber: sql`COALESCE(${orders.customerPhone}, '')`,
            governorate: sql`COALESCE(${orders.governorate}, '')`,
            landmark: sql`COALESCE(${orders.landmark}, '')`,
            total: sql`COALESCE(${orders.totalAmount}, 0)`,
            status: orders.status,
            paymentMethod: sql`COALESCE(${orders.paymentMethod}, 'cash_on_delivery')`,
            notes: orders.notes,
            platform: sql`COALESCE(${orders.platform}, 'web')`,
            couponCode: orders.couponCode,
            isRead: orders.isRead,
            created_at: orders.createdAt,
            is_deleted: sql`COALESCE(${orders.isDeleted}, 0)`,
            deleted_at: orders.deletedAt,
            items: sql`(
                SELECT json_group_array(json_object(
                    'id', oi.id,
                    'product_name', oi.product_name,
                    'variant_details', oi.variant_details,
                    'quantity', oi.quantity,
                    'price', oi.price,
                    'variant_id', oi.variant_id,
                    'cost_price', oi.cost_price,
                    'product_id', pv.product_id,
                    'slug', p.slug
                )) FROM order_items oi 
                LEFT JOIN product_variants pv ON oi.variant_id = pv.id
                LEFT JOIN products p ON pv.product_id = p.id
                WHERE oi.order_id = "orders"."id"
            )`
        }).from(orders).orderBy(desc(orders.createdAt)).limit(limitValue);
        
        const parsedResults = results.map(order => {
            let parsedItems = [];
            try {
                parsedItems = typeof order.items === 'string' ? JSON.parse(order.items) : (order.items || []);
                if (parsedItems.length === 1 && parsedItems[0].id === null) parsedItems = [];
            } catch (e) {}
            return { ...order, items: parsedItems };
        });

        return c.json({ orders: parsedResults });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث حالة مجموعة طلبات (Bulk Update)
router.put('/bulk/status', authenticateToken, requireRole('admin'), async (c) => {
    const { orderIds, status } = await c.req.json();
    if (!orderIds || !Array.isArray(orderIds) || !status) {
        return c.json({ message: 'بيانات غير مكتملة' }, 400);
    }
    try {
        const db = drizzle(c.env.DB);
        for (const orderId of orderIds) {
            const [currentOrder] = await db.select({ status: orders.status, fcm_token: orders.fcmToken, customerPhone: orders.customerPhone }).from(orders).where(eq(orders.id, parseInt(orderId))).limit(1);
            if (currentOrder && currentOrder.status !== status) {
                await updateOrderStockOnStatusChange(c.env.DB, orderId, currentOrder.status, status);
                await db.update(orders).set({ status: status }).where(eq(orders.id, parseInt(orderId)));
                if (currentOrder.fcm_token) {
                    c.executionCtx.waitUntil(sendPushNotification(c.env, currentOrder.fcm_token, orderId, status));
                }
                c.executionCtx.waitUntil(notifyWhatsAppStatusChange(c.env, currentOrder.customerPhone, orderId, status));
            }
        }
        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: 'تم تحديث الحالات بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث طلب واحد (شامل)
router.put('/:id', authenticateToken, requireRole('admin'), async (c) => {
    const { status, isRead, customerNumber, governorate, landmark } = await c.req.json();
    const orderId = c.req.param('id');
    try {
        const db = drizzle(c.env.DB);
        
        if (status !== undefined) {
            const [currentOrder] = await db.select({ status: orders.status, fcm_token: orders.fcmToken, customerPhone: orders.customerPhone }).from(orders).where(eq(orders.id, parseInt(orderId))).limit(1);
            if (currentOrder && currentOrder.status !== status) {
                await updateOrderStockOnStatusChange(c.env.DB, orderId, currentOrder.status, status);
                if (currentOrder.fcm_token) {
                    c.executionCtx.waitUntil(sendPushNotification(c.env, currentOrder.fcm_token, orderId, status));
                }
                c.executionCtx.waitUntil(notifyWhatsAppStatusChange(c.env, currentOrder.customerPhone, orderId, status));
            }
        }

        const updateData = {};
        if (status !== undefined) updateData.status = status;
        if (isRead !== undefined) updateData.isRead = isRead ? 1 : 0;
        if (customerNumber !== undefined) updateData.customerPhone = escapeHTML(String(customerNumber).substring(0, 50));
        if (governorate !== undefined) updateData.governorate = escapeHTML(String(governorate).substring(0, 100));
        if (landmark !== undefined) updateData.landmark = escapeHTML(String(landmark).substring(0, 255));

        if (Object.keys(updateData).length === 0) return c.json({ message: 'لا توجد بيانات للتحديث' }, 400);

        await db.update(orders).set(updateData).where(eq(orders.id, parseInt(orderId)));
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث الطلب بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// جلب تفاصيل طلب محدد مع العناصر التابعة له
router.get('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const [order] = await db.select().from(orders).where(eq(orders.id, parseInt(c.req.param('id')))).limit(1);
        if (!order || order.length === 0) return c.json({ message: 'الطلب غير موجود' }, 404);

        if (order.created_at && typeof order.created_at === 'string' && !order.created_at.includes('T')) {
            order.created_at = order.created_at.replace(' ', 'T') + 'Z';
        }

        const items = await db.select({
            id: orderItems.id,
            order_id: orderItems.orderId,
            product_name: orderItems.productName,
            variant_details: orderItems.variantDetails,
            quantity: orderItems.quantity,
            price: orderItems.price,
            variant_id: orderItems.variantId,
            cost_price: orderItems.costPrice,
            product_id: productVariants.productId,
            slug: products.slug
        }).from(orderItems)
          .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
          .leftJoin(products, eq(productVariants.productId, products.id))
          .where(eq(orderItems.orderId, parseInt(c.req.param('id'))));
        
        return c.json({
            ...order,
            items: items
        });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث حالة الطلب (مثلاً: تم الشحن، ملغي، مكتمل)
router.put('/:id/status', authenticateToken, requireRole('admin'), async (c) => {
    const { status } = await c.req.json();
    try {
        const db = drizzle(c.env.DB);
        const [currentOrder] = await db.select({ status: orders.status, fcm_token: orders.fcmToken, customerPhone: orders.customerPhone }).from(orders).where(eq(orders.id, parseInt(c.req.param('id')))).limit(1);
        if (currentOrder && currentOrder.status !== status) {
            await updateOrderStockOnStatusChange(c.env.DB, c.req.param('id'), currentOrder.status, status);
            if (currentOrder.fcm_token) {
                c.executionCtx.waitUntil(sendPushNotification(c.env, currentOrder.fcm_token, c.req.param('id'), status));
            }
            c.executionCtx.waitUntil(notifyWhatsAppStatusChange(c.env, currentOrder.customerPhone, c.req.param('id'), status));
        }
        
        await db.update(orders).set({ status: status }).where(eq(orders.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم تحديث حالة الطلب بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// تحديث حالة القراءة (تستخدم لإزالة علامة "جديد" من لوحة التحكم)
router.put('/:id/read', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.update(orders).set({ isRead: 1 }).where(eq(orders.id, parseInt(c.req.param('id'))));
        return c.json({ message: 'تم تحديث حالة القراءة' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// نقل مجموعة طلبات إلى سلة المحذوفات (Soft Delete)
router.delete('/bulk', authenticateToken, requireRole('admin'), async (c) => {
    const { orderIds } = await c.req.json();
    if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
        return c.json({ message: 'لا توجد طلبات محددة' }, 400);
    }
    try {
        const db = drizzle(c.env.DB);
        for (const orderId of orderIds) {
            const [currentOrder] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, parseInt(orderId))).limit(1);
            if (currentOrder && currentOrder.status !== 'تم رفض الطلب' && currentOrder.status !== 'ملغي') {
                await updateOrderStockOnStatusChange(c.env.DB, orderId, currentOrder.status, 'ملغي');
                await db.update(orders).set({ status: 'ملغي' }).where(eq(orders.id, parseInt(orderId)));
            }
        }
        
        const chunkSize = 90;
        for (let i = 0; i < orderIds.length; i += chunkSize) {
            const chunkIds = orderIds.slice(i, i + chunkSize);
            await db.update(orders).set({ isDeleted: 1, deletedAt: sql`CURRENT_TIMESTAMP` }).where(inArray(orders.id, chunkIds.map(Number)));
        }
        
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم نقل الطلبات إلى سلة المحذوفات' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// الحذف النهائي لمجموعة طلبات (Force Delete)
router.delete('/bulk/force', authenticateToken, requireRole('admin'), async (c) => {
    const { orderIds } = await c.req.json();
    if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
        return c.json({ message: 'لا توجد طلبات محددة' }, 400);
    }
    try {
        const db = drizzle(c.env.DB);
        const chunkSize = 90;
        for (let i = 0; i < orderIds.length; i += chunkSize) {
            const chunkIds = orderIds.slice(i, i + chunkSize).map(Number);
            await db.delete(orderItems).where(inArray(orderItems.orderId, chunkIds));
            await db.delete(orders).where(inArray(orders.id, chunkIds));
        }
        
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم حذف الطلبات بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// استعادة طلب من سلة المحذوفات
router.put('/:id/restore', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        await db.update(orders).set({ isDeleted: 0, deletedAt: null }).where(eq(orders.id, parseInt(c.req.param('id'))));
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم استعادة الطلب بنجاح' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// نقل طلب واحد إلى سلة المحذوفات
router.delete('/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const orderId = parseInt(c.req.param('id'));
        const [currentOrder] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).limit(1);
        if (currentOrder && currentOrder.status !== 'تم رفض الطلب' && currentOrder.status !== 'ملغي') {
            await updateOrderStockOnStatusChange(c.env.DB, orderId, currentOrder.status, 'ملغي');
            await db.update(orders).set({ status: 'ملغي' }).where(eq(orders.id, orderId));
        }
        
        await db.update(orders).set({ isDeleted: 1, deletedAt: sql`CURRENT_TIMESTAMP` }).where(eq(orders.id, orderId));
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: 'تم نقل الطلب إلى سلة المحذوفات' });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث منتجات الطلب (تعديل الكميات، الإضافة، والحذف)
router.put('/:id/update-items', authenticateToken, requireRole('admin'), async (c) => {
    const db = drizzle(c.env.DB);
    const orderId = parseInt(c.req.param('id'));
    const { items, newTotal } = await c.req.json();
    
    try {
        // 1. جلب المنتجات القديمة لإرجاع المخزون الخاص بها
        const oldItems = await db.select({ variant_id: orderItems.variantId, quantity: orderItems.quantity }).from(orderItems).where(eq(orderItems.orderId, orderId));
        
        // 2. إرجاع المخزون القديم
        for (const item of oldItems) {
            if (item.variant_id) {
                await db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}` }).where(eq(productVariants.id, item.variant_id));
            }
        }

        // 3. حذف المنتجات القديمة من الطلب
        await db.delete(orderItems).where(eq(orderItems.orderId, orderId));

        // 4. إدخال المنتجات الجديدة وخصم المخزون الخاص بها
        for (const item of items) {
            const variantDetails = item.variant_details || (item.variant?.attributes ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => a.value).join(' - ') : Object.values(item.variant.attributes).map(a => a.value).join(' - ')) : '');
            const price = item.price !== undefined ? item.price : (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || 0));
            
            await db.insert(orderItems).values({
                orderId: orderId,
                productName: item.product?.name || item.product_name || 'منتج',
                variantDetails: variantDetails,
                quantity: Number(item.quantity || 1),
                price: Number(price),
                variantId: item.variant?.id || item.variant_id || null,
                costPrice: Number(item.cost_price || item.variant?.cost_price || 0)
            });

            // خصم المخزون الجديد
            if (item.variant?.id || item.variant_id) {
                // 🛡️ حماية المخزون: استخدام MAX لضمان عدم نزول المخزون تحت الصفر مطلقاً
                await db.update(productVariants).set({ stockQuantity: sql`MAX(0, ${productVariants.stockQuantity} - ${Number(item.quantity || 1)})` }).where(eq(productVariants.id, item.variant?.id || item.variant_id));
            }
        }

        // 5. تحديث الإجمالي في جدول الطلبات
        await db.update(orders).set({ totalAmount: newTotal }).where(eq(orders.id, orderId));

        // تحديث حالة المنتجات
        await db.run(sql`UPDATE products SET is_active = 0 WHERE is_active = 1 AND id IN (SELECT product_id FROM product_variants GROUP BY product_id HAVING SUM(CAST(stock_quantity AS INTEGER)) <= 0)`);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        c.executionCtx.waitUntil(purgeProductCache(c));

        return c.json({ message: 'تم تحديث الطلب بنجاح' });
    } catch (error) {
        console.error(error);
        return c.json({ error: 'حدث خطأ أثناء تحديث محتويات الطلب' }, 500);
    }
});

// API لالتقاط وحفظ السلات المتروكة (يُستدعى صامتاً من صفحة الدفع)
router.post('/abandoned', async (c) => {
    try {
        const { phone, cart, total } = await c.req.json();
        if (!phone || !cart || cart.length === 0) return c.json({ success: true });

        const db = drizzle(c.env.DB);
        
        // التأكد من بناء الجدول تلقائياً إذا لم يكن موجوداً (Auto-Migration)
        try {
            await db.run(sql`
                CREATE TABLE IF NOT EXISTS abandoned_carts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL,
                    cart_data TEXT NOT NULL,
                    total_amount REAL DEFAULT 0,
                    is_recovered INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
        } catch (e) {}

        const safePhone = escapeHTML(String(phone).substring(0, 50));
        
        // التحقق مما إذا كان لديه سلة سابقة لم يتم استردادها
        const [existing] = await db.select().from(abandonedCarts).where(and(eq(abandonedCarts.phone, safePhone), eq(abandonedCarts.isRecovered, 0))).limit(1);
        
        if (existing) {
            // تحديث السلة الموجودة وإعادة تعيين وقت التحديث
            await db.update(abandonedCarts)
                .set({ cartData: JSON.stringify(cart), totalAmount: Number(total) || 0, updatedAt: sql`CURRENT_TIMESTAMP` })
                .where(eq(abandonedCarts.id, existing.id));
        } else {
            // إنشاء سلة متروكة جديدة
            await db.insert(abandonedCarts).values({
                phone: safePhone,
                cartData: JSON.stringify(cart),
                totalAmount: Number(total) || 0
            });
        }

        return c.json({ success: true });
    } catch (error) {
        console.error("💥 Abandoned Cart Save Error:", error.message);
        return c.json({ error: 'Internal error' }, 500);
    }
});

// API لجلب السلات المتروكة (تُعرض للإدارة فقط)
router.get('/abandoned/list', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        
        // 🧹 التنظيف التلقائي للسلات القديمة لتوفير مساحة التخزين في قاعدة البيانات (D1)
        try {
            c.executionCtx.waitUntil((async () => {
                // 1. مسح السلات التي تم استردادها وشراؤها بالفعل (أقدم من 7 أيام)
                await db.run(sql`DELETE FROM abandoned_carts WHERE is_recovered = 1 AND updated_at <= datetime('now', '-7 days')`);
                // 2. مسح السلات المتروكة التي لم يعد لها فائدة في إعادة الاستهداف (أقدم من 30 يوماً)
                await db.run(sql`DELETE FROM abandoned_carts WHERE is_recovered = 0 AND updated_at <= datetime('now', '-30 days')`);
            })());
        } catch (e) { console.error("Cleanup error:", e); }

        const results = await db.select()
            .from(abandonedCarts)
            .orderBy(desc(abandonedCarts.updatedAt))
            .limit(100);

        // تحويل البيانات لتعمل بسلاسة في الواجهة
        const formatted = results.map(cart => {
            let parsedData = [];
            try { parsedData = JSON.parse(cart.cartData || '[]'); } catch(e) {}
            return {
                ...cart,
                cart_data: parsedData
            };
        });

        return c.json(formatted);
    } catch (error) {
        console.error("💥 Abandoned Carts Fetch Error:", error.message);
        return c.json({ error: 'فشل جلب السلات المتروكة' }, 500);
    }
});

export default router;