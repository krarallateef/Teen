// t:\KIDAPro\routes\integrations.js
import { Hono } from 'hono';
import { authenticateToken } from '../auth.js'; // Ensure authenticateToken is imported
import { invalidateFeedCache } from './helpers.js'; // استيراد دالة مسح الكاش
import { getCookie } from 'hono/cookie';
import { hashData, formatPhone, formatCity } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { settings as settingsTable, categories, products as productsTable, productImages, productVariants, properties, attributes, productVariantAttributes } from './schema.js';
import { eq, inArray, and, sql } from 'drizzle-orm';

const router = new Hono();

// دالة مساعدة لجلب الإعدادات
const getSettings = async (c) => {
    const db = drizzle(c.env.DB);
    const results = await db.select().from(settingsTable);
    const settingsObj = {};
    results.forEach(row => {
        settingsObj[row.key] = row.value;
    });
    return settingsObj;
};

// دالة مساعدة لإنشاء ترويسة المصادقة لـ WooCommerce
const getWooAuthHeader = (key, secret) => {
    return 'Basic ' + btoa(`${key}:${secret}`);
};

// API لمعاينة المنتجات من WooCommerce
router.post('/woocommerce/preview', authenticateToken, async (c) => {
    try {
        const settings = await getSettings(c);
        const url = settings.woocommerce_url ? settings.woocommerce_url.trim() : '';
        const key = settings.woocommerce_consumer_key ? settings.woocommerce_consumer_key.trim() : '';
        const secret = settings.woocommerce_consumer_secret ? settings.woocommerce_consumer_secret.trim() : '';

        if (!url || !key || !secret) {
            return c.json({ message: 'إعدادات WooCommerce غير مكتملة.' }, 400);
        }

        const baseUrl = url.replace(/\/$/, "");
        
        // جلب المنتجات (أحدث 20 منتج)
        const response = await fetch(`${baseUrl}/wp-json/wc/v3/products?per_page=20&status=publish`, {
            headers: { 
                'Authorization': getWooAuthHeader(key, secret),
                'User-Agent': 'KIDAPro/1.0'
            }
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`WooCommerce API Error: ${response.status} - ${text}`);
        }

        const wooProducts = await response.json();
        
        // التحقق من وجود المنتجات مسبقاً (عن طريق SKU)
        const skus = wooProducts.map(p => p.sku).filter(Boolean);
        let existingSkuSet = new Set();
        
        if (skus.length > 0) {
            const db = drizzle(c.env.DB);
            const results = await db.select({ sku: productVariants.sku }).from(productVariants).where(inArray(productVariants.sku, skus));
            existingSkuSet = new Set(results.map(r => r.sku));
        }

        const previewData = wooProducts.map(p => ({
            ...p,
            exists: p.sku ? existingSkuSet.has(p.sku) : false
        }));

        return c.json(previewData);

    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لحفظ المنتجات المختارة
router.post('/woocommerce/save', authenticateToken, async (c) => {
    const { products } = await c.req.json();
    const settings = await getSettings(c);
    const baseUrl = settings.woocommerce_url ? settings.woocommerce_url.trim().replace(/\/$/, "") : '';
    const authHeader = getWooAuthHeader(settings.woocommerce_consumer_key.trim(), settings.woocommerce_consumer_secret.trim());

    if (!products || !Array.isArray(products)) {
        return c.json({ message: 'بيانات غير صالحة.' }, 400);
    }

    let importedCount = 0;

    try {
        const db = drizzle(c.env.DB);
        for (const p of products) {
            // 1. معالجة الأقسام
            const categoryNames = p.categories.map(cat => cat.name);
            const categoryJson = JSON.stringify(categoryNames);
            
            for (const catName of categoryNames) {
                const existingCat = await db.select({ id: categories.id }).from(categories).where(eq(categories.name, catName)).limit(1);
                if (existingCat.length === 0) {
                    await db.insert(categories).values({ name: catName });
                }
            }

            // 2. إدراج المنتج
            const slug = p.slug || p.name.toLowerCase().replace(/\s+/g, '-') + '-' + Date.now();
            const description = p.description || p.short_description || '';
            const imageUrl = p.images && p.images.length > 0 ? p.images[0].src : '';
            
            const [productRes] = await db.insert(productsTable).values({
                name: p.name,
                description: description,
                imageUrl: imageUrl,
                category: categoryJson,
                brand: 'Generic',
                isActive: 1,
                slug: slug,
                settings: JSON.stringify({ show_price: true, free_shipping: false, allow_reviews: true })
            }).returning({ id: productsTable.id });

            const productId = productRes.id;

            // 3. الصور الإضافية
            if (p.images && p.images.length > 1) {
                const imagesToInsert = [];
                for (let i = 1; i < p.images.length; i++) {
                    imagesToInsert.push({ productId: productId, imageUrl: p.images[i].src });
                }
                if (imagesToInsert.length > 0) {
                    await db.insert(productImages).values(imagesToInsert);
                }
            }

            // 4. المتغيرات
            if (p.type === 'variable') {
                const varRes = await fetch(`${baseUrl}/wp-json/wc/v3/products/${p.id}/variations`, {
                    headers: { 'Authorization': authHeader }
                });
                
                if (varRes.ok) {
                    const variations = await varRes.json();
                    for (const v of variations) {
                        const [variantRes] = await db.insert(productVariants).values({
                            productId: productId,
                            sku: v.sku || `${p.sku}-${v.id}`,
                            sellingPrice: v.regular_price || v.price || 0,
                            salePrice: v.sale_price || null,
                            stockQuantity: v.stock_quantity !== null ? v.stock_quantity : 0,
                            imageUrl: v.image ? v.image.src : imageUrl
                        }).returning({ id: productVariants.id });
                        
                        const variantId = variantRes.id;

                        // ربط السمات
                        for (const attr of v.attributes) {
                            let propId;
                            const [propRow] = await db.select({ id: properties.id }).from(properties).where(eq(properties.name, attr.name)).limit(1);
                            if (propRow) propId = propRow.id;
                            else {
                                const [newProp] = await db.insert(properties).values({ name: attr.name, type: 'text' }).returning({ id: properties.id });
                                propId = newProp.id;
                            }

                            let attrId;
                            const [attrRow] = await db.select({ id: attributes.id }).from(attributes).where(and(eq(attributes.propertyId, propId), eq(attributes.value, attr.option))).limit(1);
                            if (attrRow) attrId = attrRow.id;
                            else {
                                const [newAttr] = await db.insert(attributes).values({ propertyId: propId, value: attr.option }).returning({ id: attributes.id });
                                attrId = newAttr.id;
                            }

                            await db.insert(productVariantAttributes).values({ variantId: variantId, attributeId: attrId });
                        }
                    }
                }
            } else {
                await db.insert(productVariants).values({
                    productId: productId,
                    sku: p.sku || `SKU-${p.id}`,
                    sellingPrice: p.regular_price || p.price || 0,
                    salePrice: p.sale_price || null,
                    stockQuantity: p.stock_quantity !== null ? p.stock_quantity : 0,
                    imageUrl: imageUrl,
                    isDefault: 1
                });
            }
            importedCount++;
        }
        return c.json({ message: `تم استيراد ${importedCount} منتج بنجاح.` });
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لمزامنة المخزون
router.post('/woocommerce/sync-stock', authenticateToken, async (c) => {
    try {
        const settingsObj = await getSettings(c);
        const baseUrl = settingsObj.woocommerce_url ? settingsObj.woocommerce_url.replace(/\/$/, "") : '';
        const authHeader = getWooAuthHeader(settingsObj.woocommerce_consumer_key, settingsObj.woocommerce_consumer_secret);

        const db = drizzle(c.env.DB);
        const localVariants = await db.select({ id: productVariants.id, sku: productVariants.sku, stock_quantity: productVariants.stockQuantity }).from(productVariants).where(sql`${productVariants.sku} IS NOT NULL AND ${productVariants.sku} != ''`);
        if (localVariants.length === 0) return c.json({ message: 'لا توجد منتجات محلية لها SKU للمزامنة.' });

        let updatedCount = 0;
        const response = await fetch(`${baseUrl}/wp-json/wc/v3/products?per_page=100`, { headers: { 'Authorization': authHeader } });
        if (!response.ok) throw new Error('Failed to fetch from WC');
        
        const wcProducts = await response.json();
        const wcStockMap = {};
        wcProducts.forEach(p => { if (p.sku) wcStockMap[p.sku] = p.stock_quantity; });

        for (const v of localVariants) {
            if (wcStockMap[v.sku] !== undefined && wcStockMap[v.sku] !== v.stock_quantity) {
                await db.update(productVariants).set({ stockQuantity: wcStockMap[v.sku] }).where(eq(productVariants.id, v.id));
                updatedCount++;
            }
        }
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        return c.json({ message: `تم تحديث مخزون ${updatedCount} منتج.` });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لإرسال الأحداث يدوياً من الواجهة الأمامية (مثل InitiateCheckout و AddToCart)
router.post('/meta-capi/track', async (c) => {
    console.log('--- 🔵 [CAPI TRACK] Received event request ---');
    const body = await c.req.json();
    const { eventName, eventId, customData, userData, eventUrl } = body;
    
    // الدمج بين إعدادات قاعدة البيانات ومتغيرات البيئة كاحتياط
    const db = drizzle(c.env.DB);
    const settingsRes = await db.select({ key: settingsTable.key, value: settingsTable.value }).from(settingsTable).where(inArray(settingsTable.key, ['enable_conversions_api', 'facebook_pixel_id', 'meta_access_token', 'meta_test_event_code']));
    const settingsObj = {};
    settingsRes.forEach(r => { settingsObj[r.key] = r.value; });

    const META_PIXEL_ID = String(settingsObj.facebook_pixel_id || c.env.META_PIXEL_ID || '').trim();
    const META_ACCESS_TOKEN = String(settingsObj.meta_access_token || c.env.META_ACCESS_TOKEN || '').trim();
    const META_TEST_CODE = String(settingsObj.meta_test_event_code || c.env.META_TEST_EVENT_CODE || '').trim();
    
    // ✅ نعتبر الخدمة مفعلة إذا تم تشغيلها من اللوحة، أو إذا تم تمرير المعرفات في بيئة العمل ولم يتم إيقافها صراحة
    const isCapiEnabled = settingsObj.enable_conversions_api === 'true' || c.env.ENABLE_CONVERSIONS_API === 'true' || (!settingsObj.enable_conversions_api && META_PIXEL_ID && META_ACCESS_TOKEN);
    
    console.log(`[CAPI TRACK] Checking settings... Event: ${eventName}, Enabled: ${isCapiEnabled}, Pixel ID: ${!!META_PIXEL_ID}, Token: ${!!META_ACCESS_TOKEN}`);

    if (!isCapiEnabled || !META_PIXEL_ID || !META_ACCESS_TOKEN) {
        console.log('--- 🟡 [CAPI TRACK] Aborting. CAPI is disabled or credentials missing. ---');
        return c.json({ message: 'CAPI غير مفعل' }, 400);
    }

    try {
        const clientIpAddress = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'unknown';
        const clientUserAgent = c.req.header('user-agent') || '';
        const fbc = getCookie(c, '_fbc') || body.fbc || undefined;
        const fbp = getCookie(c, '_fbp') || body.fbp || undefined;

        let hashedPhone, hashedCity, hashedCountry, hashedExternalId;
        if (userData) {
            if (userData.phone) hashedPhone = await hashData(formatPhone(userData.phone));
            if (userData.city) hashedCity = await hashData(formatCity(userData.city));
            if (userData.externalId) hashedExternalId = await hashData(String(userData.externalId));
            hashedCountry = await hashData('iq');
        }

        // 🛡️ معالجة وتأمين بيانات custom_data لضمان توافقها التام مع متطلبات Meta CAPI
        let formattedCustomData = undefined;
        if (customData && typeof customData === 'object' && Object.keys(customData).length > 0) {
            formattedCustomData = { ...customData };
            
            // إجبار السعر ليكون رقماً كما تشترط خوارزميات فيسبوك لمنع ارتداد الحدث
            if (formattedCustomData.value !== undefined) {
                formattedCustomData.value = Number(formattedCustomData.value) || 0;
            }
            
            // التأكد من إرفاق العملة دائماً إذا وجد السعر
            if (formattedCustomData.value > 0 && !formattedCustomData.currency) {
                formattedCustomData.currency = 'IQD';
            }

            // تأمين مصفوفة المنتجات لضمان تطابق الكتالوج
            if (formattedCustomData.contents && Array.isArray(formattedCustomData.contents)) {
                formattedCustomData.contents = formattedCustomData.contents.map(item => {
                    // 🛡️ التحقق من أن المعرفات أرقام فقط لرفض الـ SKU أو الروابط
                    const extractNum = (val) => {
                        const num = parseInt(val);
                        return !isNaN(num) ? num : '';
                    };

                    const pId = extractNum(item.product_id || item.id);
                    const vId = extractNum(item.variant_id || item.variant?.id || item.variant);
                    
                    const combinedId = (pId && vId) ? `${pId}_${vId}` : String(pId || '');
                    return {
                        id: combinedId,
                        quantity: Number(item.quantity || 1),
                        item_price: Number(item.item_price || item.price || 0)
                    };
                }).filter(item => item.id && item.id !== ''); // حذف أي عنصر فشل في التحقق
                
                formattedCustomData.content_ids = formattedCustomData.contents.map(item => item.id);
            } else if (formattedCustomData.content_ids && Array.isArray(formattedCustomData.content_ids)) {
                // 🛡️ تنظيف content_ids المباشرة (مثل PageView إذا أرسلها المتصفح)
                formattedCustomData.content_ids = formattedCustomData.content_ids.filter(id => /^\d+(_\d+)?$/.test(String(id)));
            }
        }

        const eventPayload = {
            data: [
                {
                    event_name: eventName || 'PageView',
                    event_time: Math.floor(Date.now() / 1000),
                    action_source: 'website',
                    event_source_url: eventUrl || c.req.header('referer') || 'https://www.kida-iq.app/',
                    event_id: eventId,
                    user_data: {
                        client_ip_address: clientIpAddress,
                        client_user_agent: clientUserAgent,
                        ph: hashedPhone ? [hashedPhone] : undefined,
                        ct: hashedCity ? [hashedCity] : undefined,
                        country: hashedCountry ? [hashedCountry] : undefined,
                        external_id: hashedExternalId || undefined, // تصحيح من مصفوفة إلى نص
                        fbc: fbc || undefined,
                        fbp: fbp || undefined
                    },
                    custom_data: formattedCustomData
                }
            ]
        };

        // إضافة كود الاختبار إذا كان موجوداً
        if (META_TEST_CODE) {
            eventPayload.test_event_code = META_TEST_CODE;
        }

        console.log(`--- ▶️ [CAPI TRACK] Sending "${eventName}" event to Meta... Event ID: ${eventId}`);

        // ✅ بناء الرابط بشكل آمن وتجريده من الأقواس أو المسافات المخفية
        const targetUrl = new URL(`https://graph.facebook.com/v19.0/${META_PIXEL_ID}/events`);
        targetUrl.searchParams.append('access_token', META_ACCESS_TOKEN);

        const response = await fetch(targetUrl.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(eventPayload)
        });

        const result = await response.json();
        if (!response.ok) {
            console.error('--- ❌ [CAPI TRACK] Meta API Error:', result);
        } else {
            console.log('--- ✅ [CAPI TRACK] Meta API Success:', result);
        }
        return c.json({ success: true, result });
    } catch (err) {
        console.error('--- 💥 [CAPI TRACK] Exception:', err.message);
        return c.json({ error: 'CAPI Error', details: err.message }, 500);
    }
});

export default router;
