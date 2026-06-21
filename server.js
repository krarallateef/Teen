import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sign } from 'hono/jwt';
import bcrypt from 'bcryptjs';
import { setCookie, deleteCookie } from 'hono/cookie';
import { drizzle } from 'drizzle-orm/d1';
import { eq, sql, and, or, inArray, asc, desc } from 'drizzle-orm';
import { users, settings as settingsTable, orders, blockedNumbers, products as productsTable, productVariants, categories, collections, inventoryAdjustments, attributes, productVariantAttributes } from './routes/schema.js';

// استيراد المسارات المتوافقة مع Hono
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import categoryRoutes from './routes/categories.js';
import couponRoutes from './routes/coupons.js';
import propertyRoutes from './routes/properties.js';
import collectionRoutes from './routes/collections.js';
import dashboardRoutes from './routes/dashboard.js';
import settingsRoutes from './routes/settings.js';
import adminRoutes from './routes/admins.js';
import webauthnRoutes from './webauthn.js';
import externalApiRoutes from './routes/external_api.js';
import { authenticateToken, requireRole } from './auth.js'; // Ensure these are imported if not already
import expenseRoutes from './routes/expenses.js';
import reviewRoutes from './routes/reviews.js';
import { sendLowStockBatchAlerts } from './routes/dashboard.js'; // استيراد دالة تنبيهات المخزون
import integrationRoutes from './routes/integrations.js';
import socialSyncRoutes, { handleScheduledSync } from './routes/social_sync.js';
import { hashData, verifyTurnstile, getLocalizedFeedValue } from './routes/helpers.js';

const escapeHtml = (unsafe) => {
    return (unsafe || '').toString()
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
};

const app = new Hono();

// ذاكرة تخزين مؤقتة سريعة جداً ومجانية (In-Memory Cache) لبيانات السيو
const seoMemoryCache = new Map();

// توحيد النطاق (Redirect non-www to www) لضبط OneSignal والـ SEO
// توحيد النطاق فقط على الإنتاج الحقيقي
app.use('*', async (c, next) => {
    const url = new URL(c.req.url);
    const hostHeader = (c.req.header('host') || '').toLowerCase();

    const isLocalRequest =
        hostHeader.startsWith('127.0.0.1') ||
        hostHeader.startsWith('localhost') ||
        url.hostname === '127.0.0.1' ||
        url.hostname === 'localhost';

    const isApiOrStatic =
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/uploads/') ||
        url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/.well-known/');

    if (isLocalRequest || isApiOrStatic) {
        return next();
    }

    if (url.hostname === 'kida-iq.app') {
        url.hostname = 'www.kida-iq.app';
        return c.redirect(url.toString(), 301);
    }

    await next();
});

// --- 🛡️ مصيدة الهاكرز (Honeypot) للحظر التلقائي ---
// أي بوت يحاول البحث عن ثغرات شائعة أو لوحات تحكم تقليدية سيتم إعدامه فوراً
app.use('*', async (c, next) => {
    const url = new URL(c.req.url);
    const pathLower = url.pathname.toLowerCase();
    
    // نصطاد الكلمات الخبيثة، ونصطاد مسار /admin بشرط ألا يكون من ضمن مسارات /api/ الشرعية
    const isMalicious = ['/wp-admin', '/wp-login.php', '/administrator', '/.env', '/.git', '/phpmyadmin', '/magento'].some(p => pathLower.includes(p)) || 
                        (pathLower.startsWith('/admin') && !pathLower.startsWith('/api/admin'));

    if (isMalicious) {
        const ip = c.req.header('cf-connecting-ip') || 'unknown';
        console.log(`🚨 Honeypot triggered! IP: ${ip} tried to access ${url.pathname}`);
        
        // إرسال الـ IP للإعدام في جدار الحماية فوراً دون أي تحذير
        c.executionCtx.waitUntil(banIpInCloudflareWAF(ip, c.env));
        return c.text('Strict Security: Access Denied and IP Banned.', 403);
    }
    await next();
});

// تفعيل CORS لجميع مسارات API
app.use('/api/*', cors({
    origin: (origin) => {
        // إذا كان الطلب من تطبيق جوال (Native) بدون Origin، نسمح به أو نُرجع النطاق الافتراضي
        if (!origin) return 'https://kida-iq.app';

        // 1. قائمة الروابط الثابتة (Production & WebViews)
        const allowedOrigins = [
            'https://www.kida-iq.app', 
            'https://kida-iq.app', 
            'https://localhost', 
            'capacitor://localhost'
        ];

        // 2. السماح للبيئة المحلية (Flutter Web) مع أي منفذ (Port)
        if (origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
            return origin; // نسمح للرابط محلياً أياً كان المنفذ
        }

        // 3. التحقق من القائمة الثابتة
        if (allowedOrigins.includes(origin)) {
            return origin;
        }

        // في حال عدم التطابق، يتم رفض الطلب بإرجاع دومين غير مطابق
        return 'https://kida-iq.app'; 
    },
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'Cache-Control'],
    credentials: true,
}));

// تفعيل CORS لمسار الصور أيضاً لضمان ظهورها عبر النطاقات المختلفة
app.use('/uploads/*', cors({
    origin: '*',
    allowMethods: ['GET', 'OPTIONS'],
}));

app.get('/api/db-check', async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const result = await db.get(sql`SELECT 1`);
        return c.json({ status: "Connected", result });
    } catch (e) {
        return c.json({ error: e.message }, 500);
    }
});

// --- 🛡️ نظام حماية (Rate Limiting) لمسار إتمام الطلبات لمنع السبام ---
app.use('/api/orders/create', async (c, next) => {
    if (c.req.method === 'POST') {
        const ip = c.req.header('cf-connecting-ip') || 'unknown';
        const windowSecs = 5 * 60; // 5 دقائق
        const limit = 4; // 4 طلبات كحد أقصى لكل IP

        const kv = c.env.SETTINGS_KV;
        if (kv) {
            const key = `rate_limit_checkout_${ip}`;
            const current = await kv.get(key);
            let count = current ? parseInt(current) : 0;

            if (count >= limit) {
                return c.json({ error: 'عذراً، لقد قمت بإنشاء طلبات كثيرة في وقت قصير. يرجى المحاولة بعد بضع دقائق.' }, 429);
            }
            await kv.put(key, (count + 1).toString(), { expirationTtl: windowSecs });
        }
    }
    await next();
});

// --- 🛡️ نظام حماية لمسار استعادة كلمة المرور ---
app.use('/api/admin/forgot-password', async (c, next) => {
    if (c.req.method === 'POST') {
        const ip = c.req.header('cf-connecting-ip') || 'unknown';
        const kv = c.env.SETTINGS_KV;
        if (kv) {
            const key = `rate_limit_forgot_${ip}`;
            const current = await kv.get(key);
            let count = current ? parseInt(current) : 0;
            if (count >= 3) return c.json({ message: 'تم تجاوز الحد المسموح. يرجى المحاولة لاحقاً.' }, 429);
            await kv.put(key, (count + 1).toString(), { expirationTtl: 15 * 60 });
        }
    }
    await next();
});

// خدمة ملف الـ assetlinks.json للـ App Links
app.get('/.well-known/assetlinks.json', (c) => {
    const assetLinks = [{
        "relation": ["delegate_permission/common.handle_all_urls"],
        "target": {
            "namespace": "android_app",
            "package_name": "com.kida_iq.shop.official",
            "sha256_cert_fingerprints": ["4F:12:6E:D8:EC:6B:A4:11:23:18:C8:0E:95:75:ED:E6:7A:96:B8:36:55:7D:C0:4E:D4:32:79:99:23:2A:02:65"]
        }
    }];

    return new Response(JSON.stringify(assetLinks), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=3600'
        }
    });
});

// --- 🛡️ دالة مساعدة لحظر الـ IP الخبيث نهائياً في جدار حماية Cloudflare (WAF) ---
async function banIpInCloudflareWAF(ip, env) {
    // لا نطبق الحظر على الـ Localhost أو في حال غياب المفاتيح
    if (!env.CF_API_TOKEN || !env.CF_ZONE_ID || ip === '127.0.0.1' || ip === 'unknown') return;
    try {
        const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/firewall/access_rules/rules`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${env.CF_API_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                mode: 'block',
                configuration: { target: 'ip', value: ip },
                notes: `Auto-banned by Kida Security System (Brute Force)`
            })
        });
        const data = await res.json();
        if (!data.success) console.error(`❌ WAF BAN Error for IP ${ip}:`, data.errors);
        else {
            console.log(`🛡️ WAF BAN SUCCESS: IP ${ip} has been blocked at the network edge.`);
            // إرسال إشعار فوري للمدير عبر تيليجرام
            if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
                const msg = `🚨 *حظر أمني تلقائي (WAF)*\n\nتم إعدام عنوان IP وحظره نهائياً من دخول الموقع لمحاولته تخمين كلمة مرور لوحة الإدارة.\n\n🌐 *الـ IP الخبيث:* \`${ip}\`\n🛡️ *بواسطة:* Kida Security System`;
                await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: msg, parse_mode: 'Markdown' })
                }).catch(() => {});
            }
        }
    } catch (e) { console.error(`❌ WAF API Exception:`, e.message); }
}

// --- مسار تسجيل دخول المدير ---
app.post('/api/admin/login', async (c) => {
    const body = await c.req.json();
    const { email, password, cf_token } = body;
    const ip = c.req.header('cf-connecting-ip') || 'unknown';
    const kv = c.env.SETTINGS_KV;

    // 🛡️ التحقق من Turnstile
    const TURNSTILE_SECRET = c.env.TURNSTILE_SECRET_KEY;
    if (TURNSTILE_SECRET) {
        if (!cf_token) return c.json({ message: 'التحقق الأمني مطلوب.' }, 403);
        const isValid = await verifyTurnstile(TURNSTILE_SECRET, cf_token, ip);
        if (!isValid) return c.json({ message: 'فشل التحقق الأمني. يرجى المحاولة مجدداً.' }, 403);
    }

    // 1. مفاتيح الحظر المزدوجة
    const ipKey = `brute_ip_${ip}`;
    const emailKey = `brute_email_${email.toLowerCase().trim()}`;
    const MAX_ATTEMPTS = 5;
    const WAF_BAN_LIMIT = 15; // 🚨 الحد الأقصى لتفعيل الحظر النهائي في الشبكة
    const LOCKOUT_SECS = 15 * 60; // قفل لمدة 15 دقيقة

    // 2. التحقق من الحظر قبل أي عملية استعلام من قاعدة البيانات
    if (kv) {
        const [ipAttempts, emailAttempts] = await Promise.all([
            kv.get(ipKey),
            kv.get(emailKey)
        ]);

        const ipCount = ipAttempts ? parseInt(ipAttempts) : 0;
        const emailCount = emailAttempts ? parseInt(emailAttempts) : 0;

        if (ipCount >= MAX_ATTEMPTS || emailCount >= MAX_ATTEMPTS) {
            // إذا استمر المهاجم في الطرق على الباب وهو مقفول، نزيد عداد الـ IP بصمت
            if (ipCount >= MAX_ATTEMPTS) {
                const newIpCount = ipCount + 1;
                c.executionCtx.waitUntil(kv.put(ipKey, newIpCount.toString(), { expirationTtl: LOCKOUT_SECS }));
                
                // إرسال أمر الإعدام (Ban) لجدار الحماية عند الوصول للحد الأحمر
                if (newIpCount === WAF_BAN_LIMIT) {
                    c.executionCtx.waitUntil(banIpInCloudflareWAF(ip, c.env));
                }
            }
            return c.json({ message: 'تم قفل الحساب مؤقتاً لحمايتك بسبب كثرة المحاولات الخاطئة. يرجى المحاولة بعد 15 دقيقة.' }, 429);
        }
    }

    try {
        const db = drizzle(c.env.DB);
        const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

        let isMatch = false;
        if (user) {
            isMatch = await bcrypt.compare(password, user.passwordHash);
        }

        // 3. معالجة الفشل (زيادة العدادات)
        if (!user || !isMatch) {
            if (kv) {
                const currentIp = parseInt(await kv.get(ipKey) || 0);
                const currentEmail = parseInt(await kv.get(emailKey) || 0);
                await Promise.all([
                    kv.put(ipKey, (currentIp + 1).toString(), { expirationTtl: LOCKOUT_SECS }),
                    kv.put(emailKey, (currentEmail + 1).toString(), { expirationTtl: LOCKOUT_SECS })
                ]);
            }
            return c.json({ message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' }, 401);
        }
        
        if (user.isActive === 0) {
            return c.json({ message: 'تم إيقاف هذا الحساب. يرجى التواصل مع الإدارة المتمثلة.' }, 403);
        }

        // 4. معالجة النجاح (تصفير العدادات المزدوجة)
        if (kv) {
            await Promise.all([kv.delete(ipKey), kv.delete(emailKey)]);
        }

        const secret = c.env.JWT_SECRET; // استخدام متغير البيئة
        const token = await sign(
            { 
                id: user.id, 
                role: user.role,
                email: user.email,
                exp: Math.floor(Date.now() / 1000) + (8 * 60 * 60) // 8 ساعات من الآن
            },
            secret,
            'HS256'
        );

        // فحص دقيق لبروتوكول HTTPS
        const isProduction = c.req.url.startsWith('https') || c.req.header('x-forwarded-proto') === 'https';
        const cookieName = isProduction ? '__Host-admin_token' : 'admin_token';
        
        // 🛡️ حفظ التوكن في كوكي آمن بتقنية البادئة __Host- 
        setCookie(c, cookieName, token, {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'Strict' : 'Lax',
            maxAge: 8 * 60 * 60, // 8 ساعات
            path: '/',
        });

        return c.json({ token, message: 'تم تسجيل الدخول بنجاح' });

    } catch (err) {
        console.error("Login error:", err);
        return c.json({ message: 'حدث خطأ في الخادم', error: err.message }, 500);
    }
});

// --- مسار تسوية المخزون (مؤقت هنا، يجب نقله إلى routes/products.js) ---
app.post('/api/products/inventory/adjust', authenticateToken, requireRole('admin', 'vendor'), async (c) => {
    try {
        const { productId, variantId, quantity, adjustmentType, reason } = await c.req.json();
        const db = drizzle(c.env.DB);

        // التأكد من بناء الجدول تلقائياً إذا لم يكن موجوداً
        try {
            await db.run(sql`ALTER TABLE shipment_items ADD COLUMN adjusted_quantity INTEGER DEFAULT 0`);
        } catch (e) {}
        try {
            await db.run(sql`
                CREATE TABLE IF NOT EXISTS inventory_adjustments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    product_id INTEGER,
                    variant_id INTEGER,
                    product_name TEXT,
                    variant_details TEXT,
                    quantity INTEGER,
                    adjustment_type TEXT,
                    reason TEXT,
                    is_restored INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
        } catch (e) {}

        if (!productId || !variantId || !quantity || quantity <= 0 || !adjustmentType) {
            return c.json({ error: 'بيانات غير مكتملة أو غير صالحة لتسوية المخزون.' }, 400);
        }

        // Fetch current stock to ensure we don't go negative
        const [variant] = await db.select()
            .from(productVariants)
            .where(eq(productVariants.id, variantId))
            .limit(1);

        if (!variant) {
            return c.json({ error: 'لم يتم العثور على المتغير.' }, 404);
        }

        let newStock = variant.stockQuantity;
        if (adjustmentType === 'damage' || adjustmentType === 'personal') {
            if (newStock < quantity) {
                return c.json({ error: `الكمية المطلوبة (${quantity}) أكبر من المتوفر في المخزون (${newStock}).` }, 400);
            }
            newStock -= quantity;
            
            // نظام محاسبي احترافي: خصم الكمية التالفة من الدفعات (FIFO) لضبط التقارير المالية
            let qtyToDeduct = quantity;
            const batches = await db.select({ id: shipmentItems.id, quantity: shipmentItems.quantity, sold_quantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0)`, adjusted_quantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0)` })
                .from(shipmentItems)
                .where(and(eq(shipmentItems.variantId, variantId), sql`${shipmentItems.quantity} > (COALESCE(${shipmentItems.soldQuantity}, 0) + COALESCE(${shipmentItems.adjustedQuantity}, 0))`))
                .orderBy(asc(shipmentItems.id));

            for (const batch of batches) {
                if (qtyToDeduct <= 0) break;
                const availableInBatch = batch.quantity - (batch.sold_quantity + batch.adjusted_quantity);
                const deductNow = Math.min(availableInBatch, qtyToDeduct);
                await db.update(shipmentItems).set({ adjustedQuantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0) + ${deductNow}` }).where(eq(shipmentItems.id, batch.id));
                qtyToDeduct -= deductNow;
            }
        } else {
            // This path is unlikely given the client-side modal, but good for completeness
            newStock += quantity;
        }

        await db.update(productVariants)
            .set({ stockQuantity: newStock })
            .where(eq(productVariants.id, variantId));

        // جلب اسم المنتج وتفاصيل المتغير لتسجيلها
        const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId)).limit(1);
        
        const variantAttrs = await db.select({ value: attributes.value })
            .from(productVariantAttributes)
            .innerJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
            .where(eq(productVariantAttributes.variantId, variantId));
            
        const variantDetails = variantAttrs.map(a => a.value).join(' - ') || 'الافتراضي';

        // إضافة سجل التسوية
        await db.insert(inventoryAdjustments).values({
            productId: productId,
            variantId: variantId,
            productName: product ? product.name : 'منتج غير معروف',
            variantDetails: variantDetails,
            quantity: quantity,
            adjustmentType: adjustmentType,
            reason: reason || null
        });

        return c.json({ message: 'تمت تسوية المخزون وتوثيق العملية بنجاح.' });
    } catch (e) {
        console.error('Error adjusting inventory:', e);
        return c.json({ error: 'فشل داخلي في الخادم أثناء تسوية المخزون.', details: e.message }, 500);
    }
});

// مسار جلب سجلات التسويات
app.get('/api/products/inventory/adjustments', authenticateToken, requireRole('admin', 'vendor'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select().from(inventoryAdjustments).orderBy(desc(inventoryAdjustments.createdAt)).limit(100);
        
        const formattedResults = results.map(r => ({
            id: r.id,
            product_id: r.productId,
            variant_id: r.variantId,
            product_name: r.productName,
            variant_details: r.variantDetails,
            quantity: r.quantity,
            adjustment_type: r.adjustmentType,
            reason: r.reason,
            is_restored: r.isRestored,
            created_at: r.createdAt
        }));

        return c.json(formattedResults);
    } catch (e) {
        console.error('Error fetching adjustments:', e);
        return c.json([]);
    }
});

// مسار إعادة الكمية المسواة إلى المخزن (إلغاء التسوية)
app.post('/api/products/inventory/adjustments/:id/restore', authenticateToken, requireRole('admin', 'vendor'), async (c) => {
    try {
        const logId = parseInt(c.req.param('id'));
        const db = drizzle(c.env.DB);
        const [log] = await db.select().from(inventoryAdjustments).where(eq(inventoryAdjustments.id, logId)).limit(1);
        if (!log) return c.json({ error: 'سجل التسوية غير موجود.' }, 404);
        if (log.isRestored) return c.json({ error: 'تمت إعادة هذه الكمية مسبقاً.' }, 400);

        await db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} + ${log.quantity}` }).where(eq(productVariants.id, log.variantId));
        await db.update(inventoryAdjustments).set({ isRestored: 1 }).where(eq(inventoryAdjustments.id, logId));

        // نظام محاسبي احترافي: استرجاع الكمية التالفة للدفعات (LIFO) لضبط التقارير المالية
        let qtyToReturn = log.quantity;
        const batches = await db.select({ id: shipmentItems.id, adjusted_quantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0)` })
            .from(shipmentItems)
            .where(and(eq(shipmentItems.variantId, log.variantId), sql`COALESCE(${shipmentItems.adjustedQuantity}, 0) > 0`))
            .orderBy(desc(shipmentItems.id)); // LIFO (من الأحدث للأقدم)

        for (const batch of batches) {
            if (qtyToReturn <= 0) break;
            const returnNow = Math.min(batch.adjusted_quantity, qtyToReturn);
            await db.update(shipmentItems).set({ adjustedQuantity: sql`${shipmentItems.adjustedQuantity} - ${returnNow}` }).where(eq(shipmentItems.id, batch.id));
            qtyToReturn -= returnNow;
        }

        return c.json({ message: 'تم إرجاع الكمية للمخزن بنجاح.' });
    } catch (e) {
        console.error('Error restoring adjustment:', e);
        return c.json({ error: 'فشل إرجاع الكمية.', details: e.message }, 500);
    }
});

// --- مسار تسجيل خروج المدير (مسح الكوكي) ---
app.post('/api/admin/logout', async (c) => {
    // 🛡️ إبطال التوكن الحالي وإضافته للقائمة السوداء
    let token = null;
    // فحص دقيق لبروتوكول HTTPS
    const isProduction = c.req.url.startsWith('https') || c.req.header('x-forwarded-proto') === 'https';
    const cookieName = isProduction ? '__Host-admin_token' : 'admin_token';

    const cookieHeader = c.req.header('Cookie');
    if (cookieHeader && cookieHeader.includes(`${cookieName}=`)) {
        token = cookieHeader.split(`${cookieName}=`)[1].split(';')[0];
    } else {
        const authHeader = c.req.header('Authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.substring(7);
    }
    
    if (token && c.env.SETTINGS_KV) {
        // وضع التوكن في القائمة السوداء لمدة 8 ساعات (تطابق أقصى مدة صلاحية للتوكن)
        await c.env.SETTINGS_KV.put(`revoked_${token}`, 'true', { expirationTtl: 8 * 60 * 60 });
    }

    deleteCookie(c, cookieName, {
        path: '/',
        secure: isProduction,
        sameSite: isProduction ? 'Strict' : 'Lax'
    });
    return c.json({ message: 'تم تسجيل الخروج بنجاح' });
});

// --- مسار جلب بيانات المستخدم الحالي (محمي) ---
app.get('/api/users/me', authenticateToken, async (c) => {
    // الوسيط authenticateToken يوفر بيانات المستخدم (payload)
    const payload = c.get('jwtPayload');
    // يمكن إعادة جلب البيانات من قاعدة البيانات للحصول على أحدث المعلومات، ولكن غالباً ما تكون بيانات التوكن كافية
    return c.json({ user: payload });
});

// --- مسار جلب منتجات التاجر الخاصة به فقط ---
app.get('/api/products/vendor', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'vendor') return c.json({ error: 'Unauthorized' }, 403);
    
    const isTrash = c.req.query('trash') === 'true' ? 1 : 0;
    
    try {
        const { results } = await c.env.DB.prepare(`
            SELECT p.*,
            (
                SELECT COALESCE(SUM(oi.quantity), 0)
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.id
                JOIN product_variants pv2 ON oi.variant_id = pv2.id
                WHERE pv2.product_id = p.id AND o.status != 'تم رفض الطلب' AND o.status != 'ملغي'
            ) as sales_count,
            (
                SELECT json_group_array(json_object(
                    'id', pv.id,
                    'sku', pv.sku,
                    'stock_quantity', pv.stock_quantity,
                    'selling_price', pv.selling_price,
                    'sale_price', pv.sale_price,
                    'cost_price', pv.cost_price,
                    'image_url', pv.image_url,
                    'is_default', pv.is_default,
                    'attributes', (
                        SELECT json_group_array(json_object(
                            'property_type', prop.type,
                            'property_name', prop.name,
                            'value', attr.value,
                            'display_value', attr.display_value
                        ))
                        FROM product_variant_attributes pva
                        JOIN attributes attr ON pva.attribute_id = attr.id
                        JOIN properties prop ON attr.property_id = prop.id
                        WHERE pva.variant_id = pv.id
                    )
                ))
                FROM product_variants pv
                WHERE pv.product_id = p.id
            ) as variants
            FROM products p
            WHERE p.vendor_id = ? AND p.is_deleted = ?
            ORDER BY p.sort_order ASC, p.id DESC
        `).bind(user.id, isTrash).all();

        const parsedResults = results.map(r => {
            let variants = JSON.parse(r.variants || '[]');
            if (variants.length === 1 && variants[0].id === null) variants = [];
            return {
                ...r,
                image_url: r.image_url || r.imageUrl,
                is_active: r.is_active !== undefined ? r.is_active : r.isActive,
                is_deleted: r.is_deleted !== undefined ? r.is_deleted : r.isDeleted,
                variants,
                settings: typeof r.settings === 'string' ? JSON.parse(r.settings) : (r.settings || {}),
                category: typeof r.category === 'string' ? JSON.parse(r.category) : (r.category || [])
            };
        });

        return c.json({ products: parsedResults, pagination: { total: parsedResults.length } });
    } catch(e) {
        console.error("Vendor products error:", e);
        return c.json({ error: e.message }, 500);
    }
});

// --- ربط مسارات API الأخرى ---
app.route('/api/products', productRoutes);
app.route('/api/orders', orderRoutes);
app.route('/api/categories', categoryRoutes);
app.route('/api/coupons', couponRoutes);
app.route('/api/properties', propertyRoutes);
app.route('/api/collections', collectionRoutes);
app.route('/api/dashboard', dashboardRoutes);
app.route('/api/settings', settingsRoutes);
app.route('/api/integrations', integrationRoutes);
app.route('/api/admins', adminRoutes);
app.route('/api/admin/webauthn', webauthnRoutes);
app.route('/api/external', externalApiRoutes);
app.route('/api/expenses', expenseRoutes);
app.route('/api/reviews', reviewRoutes);
app.route('/api/social-sync', socialSyncRoutes);

// --- مسارات API المتقدمة (CAPI & WooCommerce & Tokens) ---
app.post('/api/settings/generate-api-token', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const token = 'kida_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
        const hashedToken = await hashData(token);
        const db = drizzle(c.env.DB);
        await db.insert(settingsTable).values({ key: 'store_api_token', value: hashedToken })
              .onConflictDoUpdate({ target: settingsTable.key, set: { value: hashedToken } });
        return c.json({ token, message: 'تم توليد التوكن بنجاح (يرجى حفظه الآن فلن يتم عرضه مرة أخرى)' });
    } catch (e) {
        return c.json({ message: 'فشل توليد التوكن', error: e.message }, 500);
    }
});

app.post('/api/settings/test-meta-api', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const { pixelId, accessToken, testCode } = await c.req.json();
        if (!pixelId || !accessToken) {
            return c.json({ message: 'البيانات غير مكتملة', error: 'يجب توفير Pixel ID و Access Token' }, 400);
        }
        
        const payload = {
            data: [
                {
                    event_name: 'TestEvent',
                    event_time: Math.floor(Date.now() / 1000),
                    action_source: 'system_generated',
                    user_data: { 
                        client_ip_address: c.req.header('cf-connecting-ip') || '0.0.0.0', 
                        client_user_agent: c.req.header('user-agent') || 'KIDA_Server/1.0'
                    }
                }
            ]
        };
        if (testCode) payload.test_event_code = testCode;

        const response = await fetch(`https://graph.facebook.com/v19.0/${pixelId}/events?access_token=${accessToken}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        if (response.ok) {
            return c.json({ message: `تم الاتصال بـ Meta بنجاح! تم استقبال ${data.events_received} حدث.` });
        } else {
            return c.json({ message: 'فشل الاتصال بسيرفرات Meta', error: data.error }, 400);
        }
    } catch (error) {
        return c.json({ message: 'خطأ داخلي في الخادم', error: error.message }, 500);
    }
});

app.post('/api/integrations/woocommerce/preview', authenticateToken, async (c) => {
    return c.json({ message: 'الميزة قيد التطوير حالياً ولن تقوم بجلب بيانات حقيقية', error: 'Not Implemented' }, 501);
});
app.post('/api/integrations/woocommerce/save', authenticateToken, async (c) => {
    return c.json({ message: 'الميزة قيد التطوير', error: 'Not Implemented' }, 501);
});
app.post('/api/integrations/woocommerce/sync-stock', authenticateToken, async (c) => {
    return c.json({ message: 'الميزة قيد التطوير', error: 'Not Implemented' }, 501);
});

// --- مسار مسح حساب الزبون (للتوافق مع سياسات أبل وجوجل) ---
app.delete('/api/customers/delete-account', async (c) => {
    try {
        const { phone } = await c.req.json();
        if (!phone) return c.json({ error: 'رقم الهاتف مطلوب' }, 400);

        // 🛡️ إخفاء الهوية بالكامل (Data Anonymization) باستخدام سلسلة عشوائية (UUID)
        const db = drizzle(c.env.DB);
        const anonymousId = 'del_' + crypto.randomUUID().split('-')[0];
        await db.update(orders).set({ 
            customerPhone: anonymousId, 
            landmark: 'تم مسح البيانات بناء على طلب الزبون', 
            governorate: 'مجهول', 
            notes: 'حساب محذوف' 
        }).where(eq(orders.customerPhone, phone));
        
        try {
            await db.delete(blockedNumbers).where(eq(blockedNumbers.phone, phone));
        } catch(e) {}

        return c.json({ message: 'تم مسح الحساب بنجاح' }, 200);
    } catch (err) {
        console.error("Error deleting account:", err);
        return c.json({ error: 'حدث خطأ داخلي في الخادم' }, 500);
    }
});

// --- مسار إرسال الإشعارات عبر OneSignal ---
app.post('/api/notifications/send', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const { title, message, url, imageUrl } = await c.req.json();

        if (!title || !message) {
            return c.json({ error: 'يرجى توفير عنوان ونص للإشعار' }, 400);
        }

        // 🛡️ حماية: التأكد من وجود مفتاح OneSignal قبل المتابعة
        const ONESIGNAL_API_KEY = c.env.ONESIGNAL_REST_API_KEY;
        if (!ONESIGNAL_API_KEY) {
            console.error('Security Warning: ONESIGNAL_REST_API_KEY is not set.');
            return c.json({ error: 'خدمة الإشعارات غير مهيأة بشكل صحيح.' }, 500);
        }

        // 🛡️ حماية XSS: تعقيم المدخلات النصية وتحديد طولها الأقصى
        const safeTitle = escapeHtml(String(title).substring(0, 150));
        const safeMessage = escapeHtml(String(message).substring(0, 500));

        // 🛡️ حماية: التحقق من صحة الروابط قبل إرسالها
        let safeUrl = null;
        if (url && url.trim() !== '') {
            try { new URL(url); safeUrl = url; } catch (e) { return c.json({ error: 'الرابط (URL) غير صالح' }, 400); }
        }
        let safeImageUrl = null;
        if (imageUrl && imageUrl.trim() !== '') {
            try { new URL(imageUrl); safeImageUrl = imageUrl; } catch (e) { return c.json({ error: 'رابط الصورة غير صالح' }, 400); }
        }

        // بناء حزمة البيانات بذكاء (تجاهل الحقول الفارغة لتجنب رفض OneSignal)
        const payload = {
            app_id: c.env.ONESIGNAL_APP_ID || 'f143a9d5-e755-4f88-8dca-5a5be625e501',
            included_segments: ['Total Subscriptions'], // المسمى الصحيح والافتراضي في الحسابات الجديدة
            headings: { "en": safeTitle, "ar": safeTitle },
            contents: { "en": safeMessage, "ar": safeMessage }
        };

        if (safeUrl) payload.url = safeUrl;
        if (safeImageUrl) {
            payload.big_picture = safeImageUrl;
            payload.chrome_web_image = safeImageUrl;
            payload.ios_attachments = { "id1": safeImageUrl }; // 🚀 دعم ظهور الصور في إشعارات أجهزة أبل (iOS)
        }

        const response = await fetch('https://onesignal.com/api/v1/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Basic ${ONESIGNAL_API_KEY}` },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (data.id) {
            return c.json({ success: true, message: 'تم بث الإشعار بنجاح' }, 200);
        } else {
            console.error('OneSignal API Error:', data);
            const osError = data.errors ? data.errors.join(' | ') : 'يرجى التأكد من صحة مفتاح OneSignal REST API Key';
            return c.json({ error: `OneSignal: ${osError}`, details: data }, 400);
        }
    } catch (error) {
        console.error('Notification Server Error:', error);
        return c.json({ error: 'حدث خطأ في الخادم أثناء معالجة الإشعار' }, 500);
    }
});

// --- مسار تغذية بيانات Google Shopping (Merchant Center) ---
app.get('/api/google-shopping-feed.xml', async (c) => {
    const lang = c.req.query('lang') || 'ar';
    const kvKey = `google_feed_${lang}`;

    // 1. محاولة جلب الخلاصة من Cloudflare KV
    if (c.env.SETTINGS_KV) {
        const cachedFeed = await c.env.SETTINGS_KV.get(kvKey);
        if (cachedFeed) {
            console.log(`✅ Serving Google Feed for ${lang} from KV.`);
            return c.text(cachedFeed, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=14400' });
        }
    }

    try {
        // استخدام نفس الاستعلام الفعال لجلب المنتجات
        const db = drizzle(c.env.DB);
        const productsList = await db.select({
            id: productsTable.id,
            name: productsTable.name,
            name_en: sql`name_en`,
            name_ku: sql`name_ku`,
            description: productsTable.description,
            description_en: sql`description_en`,
            description_ku: sql`description_ku`,
            seo_description: productsTable.seoDescription,
            seo_description_en: sql`seo_description_en`,
            seo_description_ku: sql`seo_description_ku`,
            image_url: productsTable.imageUrl,
            brand: productsTable.brand,
            slug: productsTable.slug,
            category: productsTable.category,
            variant_id: productVariants.id,
            price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            variant_sku: productVariants.sku,
            variant_image: productVariants.imageUrl
        }).from(productsTable)
          .innerJoin(productVariants, eq(productsTable.id, productVariants.productId))
          .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)))
          .orderBy(asc(productsTable.sortOrder), desc(productsTable.id));
        
        const siteUrl = 'https://www.kida-iq.app';
        const xmlParts = [`<?xml version="1.0" encoding="UTF-8"?>\n
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>${lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب')} - Google Shopping Feed</title>
    <link>${siteUrl}</link>
    <description>Product catalog for Kida Shop on Google Merchant Center</description>\n`];

        // دالة ذكية لتصنيف منتجات المتجر حسب تصنيفات جوجل العالمية
        const getGoogleCategory = (cat) => {
            const c = String(cat || '').toLowerCase();
            if (c.includes('حذاء') || c.includes('احذية') || c.includes('أحذية')) return '187'; // ملابس وإكسسوارات > أحذية
            if (c.includes('رضع') || c.includes('مواليد') || c.includes('بيبي')) return '8212'; // ملابس وإكسسوارات > ملابس > ملابس رضع وأطفال صغار
            if (c.includes('اكسسوار') || c.includes('إكسسوار') || c.includes('حقائب')) return '166'; // ملابس وإكسسوارات
            if (c.includes('لعب') || c.includes('ألعاب') || c.includes('العاب')) return '1239'; // ألعاب
            return '1604'; // التصنيف الافتراضي للمتجر: ملابس وإكسسوارات > ملابس
        };

        for (const product of productsList) {
            let price = Number(product.price) || 0;
            let salePrice = Number(product.sale_price) || 0;
            let totalStock = Number(product.stock_quantity) || 0;

            if (price === 0) continue;

            const availability = totalStock > 0 ? 'in stock' : 'out of stock';
            const productUrl = `${siteUrl}/product/${product.slug || product.id}${lang !== 'ar' ? `?lang=${lang}` : ''}`;
            
            const prodName = getLocalizedFeedValue(product, 'name', lang) || 'Product';
            const prodDesc = getLocalizedFeedValue(product, 'description', lang);
            const prodSeoDesc = getLocalizedFeedValue(product, 'seo_description', lang);
            
            let cleanDescription = (prodSeoDesc || prodDesc || prodName).replace(/<[^>]*>?/gm, '').substring(0, 5000).trim();
            if (!cleanDescription) cleanDescription = prodName;
            
            let imageUrl = product.variant_image || product.image_url || '';
            if (imageUrl.startsWith('/')) {
                imageUrl = siteUrl + imageUrl;
            } else if (imageUrl && !imageUrl.startsWith('http')) {
                imageUrl = siteUrl + '/uploads/' + imageUrl;
            }
            if (!imageUrl || imageUrl.trim() === '') imageUrl = `${siteUrl}/assets/logo.png`;
            imageUrl = imageUrl.replace('https://kidapro-backend.krar-allateef.workers.dev', siteUrl);

            // 🏷️ توطين الماركة والأقسام
            const storeBrand = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب');
            let internalCategory = product.category ? String(product.category).replace(/[\[\]"']/g, '') : 'ملابس أطفال';
            if (lang === 'ku') {
                internalCategory = internalCategory.replace('ملابس أطفال', 'جل و بەرگی منداڵان')
                                                   .replace('فساتين بناتي', 'فستانی کچان')
                                                   .replace('أطقم ولادي', 'تەقمی کوڕان');
            } else if (lang === 'en') {
                internalCategory = internalCategory.replace('ملابس أطفال', 'Kids Clothing')
                                                   .replace('فساتين بناتي', 'Girls Dresses')
                                                   .replace('أطقم ولادي', 'Boys Sets');
            }

            // تنظيف اسم القسم الداخلي للمتجر وإزالة الأقواس إن كانت محفوظة كـ JSON
            const googleCategory = getGoogleCategory(internalCategory);
            
            const variantIdStr = `${product.id}_${product.variant_id}`;

            xmlParts.push(`    <item>
      <g:id>${variantIdStr}</g:id>
      <g:item_group_id>${product.id}</g:item_group_id>
      <g:title><![CDATA[${prodName}]]></g:title>
      <g:description><![CDATA[${cleanDescription}]]></g:description>
      <g:link><![CDATA[${productUrl}]]></g:link>
      <g:image_link><![CDATA[${imageUrl}]]></g:image_link>
      <g:brand><![CDATA[${product.brand || storeBrand}]]></g:brand>
      <g:condition>new</g:condition>
      <g:mpn><![CDATA[${product.variant_sku || 'KIDA-' + variantIdStr}]]></g:mpn>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>${googleCategory}</g:google_product_category>
      <g:product_type><![CDATA[${internalCategory}]]></g:product_type>
      <g:availability>${availability}</g:availability>
      <g:price>${price} IQD</g:price>
      ${(salePrice > 0 && salePrice < price) ? `<g:sale_price>${salePrice} IQD</g:sale_price>` : ''}
      <g:language>${lang}</g:language>
      <g:country>IQ</g:country>
      <g:size><![CDATA[${product.size || ''}]]></g:size>
      <g:age_group>kids</g:age_group>
      <g:gender>female</g:gender>
    </item>\n`);
        }

        xmlParts.push(`  </channel>\n</rss>`);
        const xml = xmlParts.join('');

        const response = c.text(xml, 200, { 
            'Content-Type': 'application/xml; charset=utf-8', 
            'Cache-Control': 'public, max-age=3600, s-maxage=14400' 
        });

        // 2. حفظ الخلاصة في Cloudflare KV
        if (c.env.SETTINGS_KV) {
            // حفظ لمدة أسبوع، سيتم مسحها يدوياً عند تحديث المنتجات
            c.executionCtx.waitUntil(c.env.SETTINGS_KV.put(kvKey, xml, { expirationTtl: 60 * 60 * 24 * 7 })); 
        }

        return response;
    } catch (err) {
        console.error('Google Shopping Feed generation error:', err);
        return c.text('Error generating Google Shopping feed', 500);
    }
});

// --- مسار تغذية بيانات فيسبوك وانستغرام وواتساب (Meta Catalog Feed) ---
app.get('/api/facebook-feed.xml', async (c) => {
    const lang = c.req.query('lang') || 'ar';
    const kvKey = `facebook_feed_${lang}`;

    // 1. محاولة جلب الخلاصة من Cloudflare KV
    if (c.env.SETTINGS_KV) {
        const cachedFeed = await c.env.SETTINGS_KV.get(kvKey);
        if (cachedFeed) {
            console.log(`✅ Serving Facebook Feed for ${lang} from KV.`);
            return c.text(cachedFeed, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=14400' });
        }
    }

    try {
        // تحسين استعلام قاعدة البيانات لتجنب N+1 Query (حل جذري لمشكلة Memory Leaks وأخطاء 5xx)
        const db = drizzle(c.env.DB);
        const productsList = await db.select({
            id: productsTable.id,
            name: productsTable.name,
            name_en: sql`name_en`,
            name_ku: sql`name_ku`,
            description: productsTable.description,
            description_en: sql`description_en`,
            description_ku: sql`description_ku`,
            seo_description: productsTable.seoDescription,
            seo_description_en: sql`seo_description_en`,
            seo_description_ku: sql`seo_description_ku`,
            image_url: productsTable.imageUrl,
            brand: productsTable.brand,
            slug: productsTable.slug,
            variant_id: productVariants.id,
            price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            variant_sku: productVariants.sku,
            variant_image: productVariants.imageUrl
        }).from(productsTable)
          .innerJoin(productVariants, eq(productsTable.id, productVariants.productId))
          .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)))
          .orderBy(asc(productsTable.sortOrder), desc(productsTable.id));
        
        const siteUrl = 'https://www.kida-iq.app';
        const xmlParts = [`<?xml version="1.0" encoding="UTF-8"?>\n
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>${lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب')}</title>
    <link>${siteUrl}</link>
    <description>Product Catalog for Kida Shop</description>\n`];

        for (const product of productsList) {
            let price = Number(product.price) || 0;
            let salePrice = Number(product.sale_price) || 0;
            let totalStock = Number(product.stock_quantity) || 0;
            if (price === 0) continue;

            const availability = totalStock > 0 ? 'in stock' : 'out of stock';
            const productUrl = `${siteUrl}/product/${product.slug || product.id}${lang !== 'ar' ? `?lang=${lang}` : ''}`;
            
            const prodName = getLocalizedFeedValue(product, 'name', lang) || 'Product';
            const prodDesc = getLocalizedFeedValue(product, 'description', lang);
            const prodSeoDesc = getLocalizedFeedValue(product, 'seo_description', lang);
            
            let cleanDescription = (prodSeoDesc || prodDesc || prodName).replace(/<[^>]*>?/gm, '').substring(0, 5000).trim();
            if (!cleanDescription) cleanDescription = prodName;
            
            // معالجة مسار الصورة
            let imageUrl = product.variant_image || product.image_url || '';
            if (imageUrl.startsWith('/')) {
                imageUrl = siteUrl + imageUrl;
            } else if (imageUrl && !imageUrl.startsWith('http')) {
                imageUrl = siteUrl + '/uploads/' + imageUrl;
            }
            if (!imageUrl || imageUrl.trim() === '') imageUrl = `${siteUrl}/assets/logo.png`;
            
            // استبدال نطاق workers.dev بالنطاق الرسمي
            imageUrl = imageUrl.replace('https://kidapro-backend.krar-allateef.workers.dev', siteUrl);
            
            const storeBrand = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب');
            let internalCategory = product.category ? String(product.category).replace(/[\[\]"']/g, '') : 'ملابس أطفال';
            if (lang === 'ku') {
                internalCategory = internalCategory.replace('ملابس أطفال', 'جل و بەرگی منداڵان')
                                                   .replace('فساتين بناتي', 'فستانی کچان')
                                                   .replace('أطقم ولادي', 'تەقمی کوڕان');
            } else if (lang === 'en') {
                internalCategory = internalCategory.replace('ملابس أطفال', 'Kids Clothing')
                                                   .replace('فساتين بناتي', 'Girls Dresses')
                                                   .replace('أطقم ولادي', 'Boys Sets');
            }

            const variantIdStr = `${product.id}_${product.variant_id}`;

            xmlParts.push(`    <item>
      <g:id>${variantIdStr}</g:id>
      <g:item_group_id>${product.id}</g:item_group_id>
      <g:title><![CDATA[${prodName}]]></g:title>
      <g:description><![CDATA[${cleanDescription}]]></g:description>
      <g:link><![CDATA[${productUrl}]]></g:link>
      <g:image_link><![CDATA[${imageUrl}]]></g:image_link>
      <g:brand><![CDATA[${product.brand || storeBrand}]]></g:brand>
      <g:condition>new</g:condition>
      <g:mpn><![CDATA[${product.variant_sku || 'KIDA-' + variantIdStr}]]></g:mpn>
      <g:identifier_exists>no</g:identifier_exists>
      <g:product_type><![CDATA[${internalCategory}]]></g:product_type>
      <g:availability>${availability}</g:availability>
      <g:inventory>${totalStock}</g:inventory>
      <g:price>${price} IQD</g:price>
      ${(salePrice > 0 && salePrice < price) ? `<g:sale_price>${salePrice} IQD</g:sale_price>` : ''}
      <g:language>${lang}</g:language>
      <g:country>IQ</g:country>
      <g:size><![CDATA[${product.size || ''}]]></g:size>
      <g:age_group>kids</g:age_group>
      <g:gender>female</g:gender>
    </item>\n`);
        }

        xmlParts.push(`  </channel>\n</rss>`);
        const xml = xmlParts.join('');

        const response = c.text(xml, 200, {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600, s-maxage=14400'
        });

        // 2. حفظ الخلاصة في Cloudflare KV
        if (c.env.SETTINGS_KV) {
            c.executionCtx.waitUntil(c.env.SETTINGS_KV.put(kvKey, xml, { expirationTtl: 60 * 60 * 24 * 7 }));
        }
        return response;
    } catch (err) {
        console.error('Feed generation error:', err);
        return c.text('Error generating feed', 500);
    }
});

// --- مسار تغذية اللغات الإضافية لفيسبوك (Meta Localization Override Feed) ---
app.get('/api/facebook-localization.csv', async (c) => {
    const cacheKey = `facebook_localization_feed`;
    if (c.env.SETTINGS_KV) {
        const cached = await c.env.SETTINGS_KV.get(cacheKey);
        if (cached) return new Response(cached, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=14400' } });
    }

    try {
        const db = drizzle(c.env.DB);
        const productsList = await db.select({
            id: productsTable.id,
            name_en: sql`name_en`,
            name_ku: sql`name_ku`,
            description_en: sql`description_en`,
            description_ku: sql`description_ku`,
            slug: productsTable.slug,
            variant_id: productVariants.id
        }).from(productsTable)
          .innerJoin(productVariants, eq(productsTable.id, productVariants.productId))
          .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)));

        let csv = '\uFEFFid,override_language,title,description,link\n';
        const siteUrl = 'https://www.kida-iq.app';

        for (const product of productsList) {
            const variantIdStr = `${product.id}_${product.variant_id}`;
            
            if (product.name_en && product.name_en.trim() !== '') {
                const titleEn = `"${String(product.name_en).replace(/"/g, '""')}"`;
                const rawDesc = product.description_en || product.name_en || '';
                const descEn = `"${String(rawDesc).replace(/<[^>]*>?/gm, '').substring(0, 5000).replace(/"/g, '""')}"`;
                const linkEn = `${siteUrl}/product/${product.slug || product.id}?lang=en`;
                csv += `${variantIdStr},en,${titleEn},${descEn},${linkEn}\n`;
            }
            
            if (product.name_ku && product.name_ku.trim() !== '') {
                const titleKu = `"${String(product.name_ku).replace(/"/g, '""')}"`;
                const rawDesc = product.description_ku || product.name_ku || '';
                const descKu = `"${String(rawDesc).replace(/<[^>]*>?/gm, '').substring(0, 5000).replace(/"/g, '""')}"`;
                const linkKu = `${siteUrl}/product/${product.slug || product.id}?lang=ku`;
                csv += `${variantIdStr},ku,${titleKu},${descKu},${linkKu}\n`;
            }
        }

        if (c.env.SETTINGS_KV) {
            c.executionCtx.waitUntil(c.env.SETTINGS_KV.put(cacheKey, csv, { expirationTtl: 60 * 60 * 24 * 7 }));
        }

        return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=14400', 'Content-Disposition': 'attachment; filename="facebook-localization.csv"' } });
    } catch (err) {
        console.error('Localization feed error:', err);
        return c.text('Error generating localization feed', 500);
    }
});

// --- مسار تغذية بيانات تيك توك (TikTok Catalog Feed) ---
app.get('/api/tiktok-feed.xml', async (c) => {
    const lang = c.req.query('lang') || 'ar';
    const kvKey = `tiktok_feed_${lang}`;

    // 1. محاولة جلب الخلاصة من Cloudflare KV لتسريع الاستجابة
    if (c.env.SETTINGS_KV) {
        const cachedFeed = await c.env.SETTINGS_KV.get(kvKey);
        if (cachedFeed) {
            console.log(`✅ Serving TikTok Feed for ${lang} from KV.`);
            return c.text(cachedFeed, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=14400' });
        }
    }

    try {
        const db = drizzle(c.env.DB);
        const productsList = await db.select({
            id: productsTable.id,
            name: productsTable.name,
            name_en: sql`name_en`,
            name_ku: sql`name_ku`,
            description: productsTable.description,
            description_en: sql`description_en`,
            description_ku: sql`description_ku`,
            seo_description: productsTable.seoDescription,
            seo_description_en: sql`seo_description_en`,
            seo_description_ku: sql`seo_description_ku`,
            image_url: productsTable.imageUrl,
            brand: productsTable.brand,
            slug: productsTable.slug,
            category: productsTable.category,
            variant_id: productVariants.id,
            price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            variant_sku: productVariants.sku,
            variant_image: productVariants.imageUrl
        }).from(productsTable)
          .innerJoin(productVariants, eq(productsTable.id, productVariants.productId))
          .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)))
          .orderBy(asc(productsTable.sortOrder), desc(productsTable.id));
        
        const siteUrl = 'https://www.kida-iq.app';
        const xmlParts = [`<?xml version="1.0" encoding="UTF-8"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">\n  <channel>\n    <title>${lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب')} - TikTok Catalog</title>\n    <link>${siteUrl}</link>\n    <description>Product catalog for Kida Shop on TikTok Business Center</description>\n`];

        // تصنيف جوجل القياسي المتوافق مع تيك توك
        const getGoogleCategory = (cat) => {
            const c = String(cat || '').toLowerCase();
            if (c.includes('حذاء') || c.includes('احذية') || c.includes('أحذية')) return '187';
            if (c.includes('رضع') || c.includes('مواليد') || c.includes('بيبي')) return '8212';
            if (c.includes('اكسسوار') || c.includes('إكسسوار') || c.includes('حقائب')) return '166';
            if (c.includes('لعب') || c.includes('ألعاب') || c.includes('العاب')) return '1239';
            return '1604'; // الافتراضي: Apparel & Accessories > Clothing
        };

        for (const product of productsList) {
            let price = Number(product.price) || 0;
            let salePrice = Number(product.sale_price) || 0;
            let totalStock = Number(product.stock_quantity) || 0;
            if (price === 0) continue;

            const availability = totalStock > 0 ? 'in stock' : 'out of stock';
            const productUrl = `${siteUrl}/product/${product.slug || product.id}${lang !== 'ar' ? `?lang=${lang}` : ''}`;
            
            const prodName = getLocalizedFeedValue(product, 'name', lang) || 'Product';
            const prodDesc = getLocalizedFeedValue(product, 'description', lang);
            const prodSeoDesc = getLocalizedFeedValue(product, 'seo_description', lang);
            
            let cleanDescription = (prodSeoDesc || prodDesc || prodName).replace(/<[^>]*>?/gm, '').substring(0, 5000).trim();
            if (!cleanDescription) cleanDescription = prodName;
            
            let imageUrl = product.variant_image || product.image_url || '';
            if (imageUrl.startsWith('/')) imageUrl = siteUrl + imageUrl;
            else if (imageUrl && !imageUrl.startsWith('http')) imageUrl = siteUrl + '/uploads/' + imageUrl;
            if (!imageUrl || imageUrl.trim() === '') imageUrl = `${siteUrl}/assets/logo.png`;
            imageUrl = imageUrl.replace('https://kidapro-backend.krar-allateef.workers.dev', siteUrl);

            const storeBrand = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا شوب');
            let internalCategory = product.category ? String(product.category).replace(/[\[\]"']/g, '') : 'ملابس أطفال';
            const googleCategory = getGoogleCategory(internalCategory);
            
            const variantIdStr = `${product.id}_${product.variant_id}`;

            xmlParts.push(`    <item>
      <g:id>${variantIdStr}</g:id>
      <g:item_group_id>${product.id}</g:item_group_id>
      <g:title><![CDATA[${prodName}]]></g:title>
      <g:description><![CDATA[${cleanDescription}]]></g:description>
      <g:link><![CDATA[${productUrl}]]></g:link>
      <g:image_link><![CDATA[${imageUrl}]]></g:image_link>
      <g:brand><![CDATA[${product.brand || storeBrand}]]></g:brand>
      <g:condition>new</g:condition>
      <g:google_product_category>${googleCategory}</g:google_product_category>
      <g:availability>${availability}</g:availability>
      <g:price>${price} IQD</g:price>
      ${(salePrice > 0 && salePrice < price) ? `<g:sale_price>${salePrice} IQD</g:sale_price>` : ''}
    </item>\n`);
        }

        xmlParts.push(`  </channel>\n</rss>`);
        const xml = xmlParts.join('');

        const response = c.text(xml, 200, { 
            'Content-Type': 'application/xml; charset=utf-8', 
            'Cache-Control': 'public, max-age=3600, s-maxage=14400' 
        });

        // 2. حفظ الخلاصة في Cloudflare KV
        if (c.env.SETTINGS_KV) {
            c.executionCtx.waitUntil(c.env.SETTINGS_KV.put(kvKey, xml, { expirationTtl: 60 * 60 * 24 * 7 })); 
        }

        return response;
    } catch (err) {
        console.error('TikTok Feed generation error:', err);
        return c.text('Error generating TikTok feed', 500);
    }
});

// --- مسار رفع الملفات (محمي) ---
// هذا المسار مطلوب من الواجهة الأمامية ولكنه كان مفقوداً
app.post('/api/upload', authenticateToken, async (c) => {
    try {
        // 🛡️ حماية السيرفر من استنزاف الذاكرة عبر إيقاف الملفات الضخمة قبل معالجتها
        const contentLength = c.req.header('content-length');
        const MAX_PAYLOAD_SIZE = 15 * 1024 * 1024; // 15 ميجابايت كحد أقصى للطلبية الواحدة
        if (contentLength && parseInt(contentLength) > MAX_PAYLOAD_SIZE) {
            return c.json({ error: 'حجم الملفات المرفوعة كبير جداً، يرجى رفع ملفات بحجم أقل.' }, 413);
        }

        // 1. التحقق من وجود ربط R2 Bucket (تأكد من إضافة binding باسم BUCKET في wrangler.toml)
        const bucket = c.env.BUCKET;
        if (!bucket) {
            console.error('❌ Error: R2 Bucket binding (BUCKET) is missing in environment.');
            return c.json({ error: 'Server configuration error: Storage not configured.' }, 500);
        }

        // إضافة { all: true } لضمان قراءة جميع الملفات إذا تم إرسالها كمصفوفة
        const body = await c.req.parseBody({ all: true });
        let files = body['images'] || body['images[]'] || body['image'];

        if (!files) return c.json({ message: 'No files provided.' }, 400);
        if (!Array.isArray(files)) files = [files];

        const uploadedUrls = [];

        for (const file of files) {
            if (file && typeof file === 'object' && file.size > 0) {
                // 🛡️ فحص الحجم الفعلي للملف بعد قراءته (لأن ترويسة content-length يمكن تزويرها)
                if (file.size > MAX_PAYLOAD_SIZE) {
                    return c.json({ error: `حجم الملف ${file.name || ''} يتجاوز الحد المسموح (15 ميجابايت).` }, 413);
                }

                // إضافة حماية من رفع الملفات الخبيثة (MIME Type & Extension Check)
                const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
                if (!allowedMimeTypes.includes(file.type)) {
                    return c.json({ error: `نوع الملف غير مسموح به: ${file.type}` }, 400);
                }

                const fileExt = file.name ? file.name.split('.').pop().toLowerCase() : 'jpg';
                const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
                if (!allowedExtensions.includes(fileExt)) {
                     return c.json({ error: `امتداد الملف غير مدعوم: ${fileExt}` }, 400);
                }

                const uniqueName = `products/${Date.now()}-${Math.random().toString(36).substring(2, 10)}.${fileExt}`;
                
                // التحويل إلى buffer مباشرة
                const buffer = await file.arrayBuffer();

                // 🛡️ فحص الـ Magic Bytes للتأكد من أن المحتوى الداخلي صورة حقيقية وليس سكربت خبيث
                const uint = new Uint8Array(buffer).subarray(0, 4);
                let header = '';
                for (let i = 0; i < uint.length; i++) {
                    header += uint[i].toString(16).padStart(2, '0');
                }
                
                let isRealImage = false;
                if (header.startsWith('ffd8ff')) isRealImage = true; // صيغة JPEG
                else if (header === '89504e47') isRealImage = true; // صيغة PNG
                else if (header === '47494638') isRealImage = true; // صيغة GIF
                else if (header === '52494646') isRealImage = true; // صيغة WEBP (RIFF Header)
                
                if (!isRealImage) {
                    return c.json({ error: 'الملف المرفوع ليس صورة حقيقية، تم رفض الطلب لدواعٍ أمنية.' }, 400);
                }

                await bucket.put(uniqueName, buffer, {
                    httpMetadata: { contentType: file.type || 'image/jpeg' }
                });
                // إرجاع مسار داخلي آمن بدلاً من الرابط الخارجي
                uploadedUrls.push(`/uploads/${uniqueName}`);
            }
        }

        if (uploadedUrls.length === 0) {
             return c.json({ message: 'No valid files were uploaded.' }, 400);
        }

        return c.json({ message: 'Files uploaded successfully', urls: uploadedUrls });
    } catch (err) {
        console.error('Upload error:', err);
        return c.json({ error: 'Failed to upload files.', details: err.message }, 500);
    }
});

// --- مسار جلب جميع الصور (معرض الصور) ---
app.get('/api/gallery', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const bucket = c.env.BUCKET;
        if (!bucket) return c.json({ error: 'R2 Bucket not configured' }, 500);

        const listed = await bucket.list();
        const files = listed.objects.map(obj => ({
            key: obj.key,
            url: `/uploads/${obj.key}`,
            size: obj.size,
            uploaded: obj.uploaded
        }));

        // ترتيب الصور من الأحدث للأقدم
        files.sort((a, b) => new Date(b.uploaded) - new Date(a.uploaded));

        return c.json({ files });
    } catch (err) {
        console.error('Gallery fetch error:', err);
        return c.json({ error: 'Failed to fetch gallery' }, 500);
    }
});

// --- مسار حذف صورة من المعرض ---
app.delete('/api/gallery', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const bucket = c.env.BUCKET;
            const { key, keys } = await c.req.json();
            if (!bucket || (!key && (!keys || keys.length === 0))) return c.json({ error: 'Invalid request' }, 400);

            if (keys && Array.isArray(keys)) {
                await bucket.delete(keys);
            } else {
                await bucket.delete(key);
            }
        return c.json({ message: 'Image deleted successfully' });
    } catch (err) {
        return c.json({ error: err.message }, 500);
    }
});

// --- مسار جلب الصور المرفوعة من R2 مباشرة ---
app.get('/uploads/*', async (c) => {
    const cache = caches.default;
    const cacheKey = new Request(c.req.url);
    
    // 1. محاولة جلب الصورة من الكاش السريع جداً (Edge Cache)
    let response = await cache.match(cacheKey);
    if (response) return response;

    const bucket = c.env.BUCKET;
    if (!bucket) return c.text('R2 Bucket not configured', 500);

    // استخراج مسار الصورة بشكل دقيق مع فك التشفير
    const url = new URL(c.req.url);
    const objectName = decodeURIComponent(url.pathname.replace(/^\/uploads\//, '')).replace(/\.\.\//g, '').replace(/^\/+/g, '');

    // جلب الصورة من التخزين السحابي
    const object = await bucket.get(objectName);
    if (!object) {
        return c.text('Image not found', 404);
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('etag', object.httpEtag);
    
    // تفعيل الكاش للمتصفح (max-age) وتفعيل الكاش لخوادم Cloudflare السريعة (s-maxage)
    // 31536000 تعني حفظ الصورة لمدة سنة كاملة لأنها نادراً ما تتغير
     headers.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    headers.set('Access-Control-Allow-Origin', '*'); // ضمان عدم حظر الصورة عند استرجاعها من الكاش في منصات أخرى

    // التأكد من وجود Content-Type، لأن المتصفح قد يرفض العرض بدونه
    if (!headers.has('Content-Type')) {
        const ext = objectName.split('.').pop().toLowerCase();
        const types = { 'png': 'image/png', 'gif': 'image/gif', 'webp': 'image/webp', 'svg': 'image/svg+xml' };
        headers.set('Content-Type', types[ext] || 'image/jpeg');
    }

    response = new Response(object.body, { headers });
    
    // 2. حفظ الصورة في الكاش للمرات القادمة (في الخلفية بدون تأخير الطلب)
    c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));

    return response;
});

// --- مسار ملف robots.txt لمحركات البحث ---
app.get('/robots.txt', (c) => {
    const content = `User-agent: *
Allow: /
Disallow: /kida-secure-panel/
Disallow: /checkout/
Disallow: /cart/
Disallow: /account/
Disallow: /search/
Disallow: /api/

# تحسين أرشفة الصور لظهور الفساتين في نتائج البحث
User-agent: Googlebot-Image
Allow: /*.jpg$
Allow: /*.jpeg$
Allow: /*.png$
Allow: /*.webp$
Allow: /*.svg$

# السماح لملفات التصميم والبرمجة بالظهور لجوجل لضمان رندر صحيح
User-agent: Googlebot
Allow: /*.css$
Allow: /*.js$

# حماية موارد السيرفر من بوتات التحليل الثقيلة
User-agent: AhrefsBot
Crawl-delay: 10

User-agent: SemrushBot
Crawl-delay: 10

Sitemap: https://www.kida-iq.app/sitemap.xml`;
    
    return c.text(content, 200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400'
    });
});

// --- مسار خريطة الموقع (Sitemap.xml) الديناميكية للأرشفة القوية ---
app.get('/sitemap.xml', async (c) => {
    const cache = caches.default;
    const cacheKey = new Request(c.req.url);
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const db = drizzle(c.env.DB);
        // جلب المنتجات مع صورها وتاريخ إضافتها
        const productsList = await db.select({ slug: productsTable.slug, id: productsTable.id, image_url: productsTable.imageUrl, created_at: productsTable.createdAt }).from(productsTable).where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)));
        const categoriesList = await db.select({ slug: categories.slug, name: categories.name, created_at: categories.createdAt }).from(categories);
        // جلب المجموعات الفعالة لضمها لخريطة الموقع
        const collectionsList = await db.select({ name: collections.name, created_at: collections.createdAt }).from(collections).where(eq(collections.isActive, 1));
        
        const siteUrl = 'https://www.kida-iq.app';
        
        // دالة مساعدة لتنسيق التاريخ لصيغة ISO 8601 (YYYY-MM-DD) المطلوبة من جوجل
        const formatLastMod = (dateString) => {
            if (!dateString) return new Date().toISOString().split('T')[0];
            try {
                let d = dateString;
                if (!d.includes('T')) d = d.replace(' ', 'T') + 'Z';
                return new Date(d).toISOString().split('T')[0];
            } catch(e) {
                return new Date().toISOString().split('T')[0];
            }
        };

        const today = new Date().toISOString().split('T')[0];

        // إضافة مساحة عمل الصور (Image Namespace)
        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;
        
        // الصفحة الرئيسية
        xml += `  <url>\n    <loc>${siteUrl}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>\n`;
        
        // الصفحات الثابتة
        xml += `  <url>\n    <loc>${siteUrl}/links</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>\n`;
        xml += `  <url>\n    <loc>${siteUrl}/privacy-policy</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.5</priority>\n  </url>\n`;
        xml += `  <url>\n    <loc>${siteUrl}/shipping-policy</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.5</priority>\n  </url>\n`;
        xml += `  <url>\n    <loc>${siteUrl}/offers</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>\n`;

        for (const cat of categoriesList) {
            xml += `  <url>\n    <loc>${siteUrl}/category/${encodeURIComponent(cat.slug || cat.name)}</loc>\n    <lastmod>${formatLastMod(cat.created_at)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>\n`;
        }
        for (const col of collectionsList) {
            xml += `  <url>\n    <loc>${siteUrl}/collection/${encodeURIComponent(col.name)}</loc>\n    <lastmod>${formatLastMod(col.created_at)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>\n`;
        }
        for (const product of productsList) {
            let imgXml = '';
            if (product.image_url) {
                let imgUrl = product.image_url.startsWith('/') ? siteUrl + product.image_url : (!product.image_url.startsWith('http') ? siteUrl + '/uploads/' + product.image_url : product.image_url);
                imgUrl = imgUrl.replace('https://kidapro-backend.krar-allateef.workers.dev', siteUrl);
                imgXml = `\n    <image:image>\n      <image:loc>${escapeHtml(imgUrl)}</image:loc>\n    </image:image>`;
            }
            xml += `  <url>\n    <loc>${siteUrl}/product/${encodeURIComponent(product.slug || product.id)}</loc>\n    <lastmod>${formatLastMod(product.created_at)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>${imgXml}\n  </url>\n`;
        }
        xml += `</urlset>`;
        
        const response = c.text(xml, 200, {
            'Content-Type': 'application/xml; charset=utf-8',
            // إضافة no-transform لمنع Cloudflare أو المتصفحات من حقن أي أكواد أو إضافات
            'Cache-Control': 'public, max-age=3600, s-maxage=14400, no-transform'
        });
        
        c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
    } catch (err) {
        return c.text('Error generating sitemap', 500);
    }
});

// --- اعتراض أي طلبات API غير موجودة لمنع إرجاع صفحة HTML (يمنع خطأ Unexpected token <) ---
app.all('/api/*', (c) => {
    return c.json({ error: 'المسار غير موجود. تأكد من استيراده في server.js وإعادة تشغيل الخادم' }, 404);
});

// دالة مساعدة لتوسيع وتأمين سياسة أمن المحتوى (CSP) لتشمل سكربتات التتبع باستخدام Nonce
const relaxCSP = (cspContent, nonce) => {
    if (!cspContent) return cspContent;
    
    let directives = cspContent.split(';').map(d => d.trim()).filter(Boolean);
    
    directives = directives.map(d => {
        // السماح بتحميل السكريبتات (src و src-elem)
        if (d.startsWith('script-src') || d.startsWith('script-src-elem')) {
            // إزالة 'unsafe-inline' مؤقتاً لتنظيف الترويسة ثم إعادتها مع إضافة الروابط الجديدة للـ Ads و OneSignal
            let cleanD = d.replace(/'unsafe-inline'/g, '').replace(/\s+/g, ' ').trim();
            return cleanD + ` 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net https://*.facebook.com https://analytics.tiktok.com https://*.tiktokcdn.com https://www.googletagmanager.com https://static.cloudflareinsights.com https://cdn.onesignal.com https://api.onesignal.com https://pagead2.googlesyndication.com`;
        }
        // السماح بظهور صور المنتجات في الفيسبوك وتيك توك
        if (d.startsWith('img-src')) {
            return d + " https://*.facebook.com https://analytics.tiktok.com https://*.tiktok.com https://www.googletagmanager.com data: blob:";
        }
        // السماح بالاتصال بخوادم الإشعارات والتحليلات
        if (d.startsWith('connect-src')) {
            return d + " https://*.facebook.com https://analytics.tiktok.com https://*.tiktok.com wss://*.tiktok.com https://onesignal.com https://api.onesignal.com https://pagead2.googlesyndication.com";
        }
        return d;
    });
    // إضافة القاعدة الصريحة لضمان عدم حدوث حظر تلقائي من المتصفح
    if (!directives.some(d => d.startsWith('script-src-elem'))) {
        directives.push(`script-src-elem 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net https://analytics.tiktok.com https://www.googletagmanager.com https://static.cloudflareinsights.com https://cdn.onesignal.com https://api.onesignal.com https://pagead2.googlesyndication.com`);
    }
    return directives.join('; ');
};

// 2. معالجة الواجهة الأمامية (SPA) باستخدام الـ binding المدمج
app.get('/*', async (c) => {
  if (!c.env.ASSETS) {
    return c.text('Assets binding (ASSETS) is missing in wrangler.toml', 500);
  }

    let response = await c.env.ASSETS.fetch(c.req.raw);
    const url = new URL(c.req.url);

    // إذا عاد الخطأ 404 نعيد index.html لدعم SPA
  if (response.status === 404) {
        response = await c.env.ASSETS.fetch(new Request(url.origin + '/', c.req.raw));
  }

        // 🛡️ توليد مفتاح (Nonce) أمني فريد وعشوائي لكل طلبية زائر
        const requestNonce = crypto.randomUUID().replace(/-/g, '');

    // --- فك حظر سياسة أمن المحتوى (CSP) من الترويسات إن وجدت ---
    response = new Response(response.body, response);
    const existingCspHeader = response.headers.get('Content-Security-Policy');
    if (existingCspHeader) {
            response.headers.set('Content-Security-Policy', relaxCSP(existingCspHeader, requestNonce));
    }
    // -------------------------------------------------------------

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
        // إضافة Early Hints (Preload) لتسريع LCP ومنع اهتزاز الخطوط
        response.headers.append('Link', '<https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap>; rel="preload"; as="style"');

        // منع كاش المتصفح لملف index.html لضمان ظهور التحديثات والتصاميم الجديدة فوراً بعد كل Deploy
            response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=0, must-revalidate, no-cache, no-store');
        response.headers.set('Pragma', 'no-cache');
        response.headers.set('Expires', '0');
            response.headers.set('Surrogate-Control', 'no-store');

        // 🛡️ حقن ترويسات الأمان القياسية (Global Security Headers)
        response.headers.set('X-Frame-Options', 'SAMEORIGIN'); // منع الـ Clickjacking (السماح فقط للمتجر نفسه إذا احتاجها)
        response.headers.set('X-Content-Type-Options', 'nosniff'); // منع استنشاق أنواع الملفات الخبيثة (MIME Sniffing)
        response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin'); // حماية معلومات الروابط
        response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload'); // إجبار التصفح الآمن HTTPS

        // 1. تجهيز HTMLRewriter لفك الحظر (CSP) ليعمل دائماً كإجراء أمني أساسي ومستقل
        const rewriter = new HTMLRewriter()
            .on('meta[http-equiv="Content-Security-Policy" i]', {
                element(e) {
                    let content = e.getAttribute('content');
                    if (content) {
                        e.setAttribute('content', relaxCSP(content, requestNonce));
                    }
                }
            })
            .on('meta[name="viewport" i]', {
                element(e) {
                    e.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
                }
            });

        try {
            const lang = url.searchParams.get('lang') || 'ar';
            const getLocalized = (obj, field) => {
                if (!obj) return '';
                if (lang === 'ar') {
                    let val = obj[`${field}_ar`] || obj[field] || '';
                    if (val && obj[`${field}_ku`] && String(val).trim() === String(obj[`${field}_ku`]).trim()) {
                        val = obj[`${field}_en`] || '';
                    }
                    return val || obj[`${field}_en`] || obj[field] || '';
                }
                if (lang === 'en' && obj[`${field}_en`]) return obj[`${field}_en`];
                if (lang === 'ku' && obj[`${field}_ku`]) return obj[`${field}_ku`];
                return obj[field] || '';
            };
            let seoData = null;
            const categoryMatch = url.pathname.match(/^\/category\/([^\/]+)/);
            const collectionMatch = url.pathname.match(/^\/collection\/([^\/]+)/);
            const productMatch = url.pathname.match(/^\/product\/([^\/]+)/);

            if (categoryMatch) {
                const categorySlug = decodeURIComponent(categoryMatch[1]);
                const cacheKey = `cat_${categorySlug}`;
                let category = seoMemoryCache.get(cacheKey);
                if (!category) {
                    const db = drizzle(c.env.DB);
                    const [cat] = await db.select({ 
                        name: categories.name, 
                        name_en: sql`name_en`, 
                        name_ku: sql`name_ku`, 
                        description: categories.description, 
                        description_en: sql`description_en`, 
                        description_ku: sql`description_ku`, 
                        image_url: categories.imageUrl 
                    }).from(categories).where(or(eq(categories.slug, categorySlug), eq(categories.name, categorySlug))).limit(1);
                    if (cat) {
                        category = cat;
                        seoMemoryCache.set(cacheKey, category);
                    }
                }
                if (category) {
                    const catName = getLocalized(category, 'name') || category.name;
                    const catDesc = getLocalized(category, 'description') || category.description;
                    const storeName = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا');
                    const defaultDesc = lang === 'en' ? `Browse the latest collection of ${catName} at ${storeName}.` : (lang === 'ku' ? `نوێترین کۆکراوەی ${catName} لە ${storeName} بگەڕێ.` : `تصفح أحدث منتجات قسم ${catName} في ${storeName}.`);
                    seoData = {
                        title: `${catName} | ${storeName}`,
                        description: catDesc || defaultDesc,
                        imageUrl: category.image_url || ''
                    };
                }
            } else if (collectionMatch) {
                const collectionName = decodeURIComponent(collectionMatch[1]);
                const cacheKey = `col_${collectionName}`;
                let collectionObj = seoMemoryCache.get(cacheKey);
                if (!collectionObj) {
                    const db = drizzle(c.env.DB);
                    const [col] = await db.select({ name: collections.name, description: collections.description, image_url: collections.imageUrl }).from(collections).where(eq(collections.name, collectionName)).limit(1);
                    if (col) {
                        collectionObj = col;
                        seoMemoryCache.set(cacheKey, collectionObj);
                    }
                }
                if (collectionObj) {
                    seoData = {
                        title: `${collectionObj.name} | متجر كيدا`,
                        description: collectionObj.description || `تسوق أحدث منتجات مجموعة ${collectionObj.name} في متجر كيدا`,
                        imageUrl: collectionObj.image_url || ''
                    };
                }
            } else if (productMatch) {
                const productSlug = decodeURIComponent(productMatch[1]);
                const cacheKey = `prod_${productSlug}`;
                let product = seoMemoryCache.get(cacheKey);
                if (!product) {
                    const db = drizzle(c.env.DB);
                    const [prod] = await db.select({
                        id: productsTable.id,
                        name: productsTable.name,
                        name_en: sql`name_en`,
                        name_ku: sql`name_ku`,
                        seo_title: productsTable.seoTitle,
                        seo_title_en: sql`seo_title_en`,
                        seo_title_ku: sql`seo_title_ku`,
                        seo_description: productsTable.seoDescription,
                        seo_description_en: sql`seo_description_en`,
                        seo_description_ku: sql`seo_description_ku`,
                        description: productsTable.description,
                        description_en: sql`description_en`,
                        description_ku: sql`description_ku`,
                        image_url: productsTable.imageUrl,
                        brand: productsTable.brand,
                        price: sql`MIN(CASE WHEN ${productVariants.salePrice} > 0 AND ${productVariants.salePrice} < ${productVariants.sellingPrice} THEN ${productVariants.salePrice} ELSE ${productVariants.sellingPrice} END)`.mapWith(Number),
                        total_stock: sql`SUM(${productVariants.stockQuantity})`.mapWith(Number)
                    }).from(productsTable)
                      .leftJoin(productVariants, eq(productsTable.id, productVariants.productId))
                      .where(and(or(eq(productsTable.slug, productSlug), eq(productsTable.id, isNaN(parseInt(productSlug)) ? 0 : parseInt(productSlug))), eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)))
                      .groupBy(productsTable.id)
                      .limit(1);
                    if (prod) {
                        product = prod;
                        seoMemoryCache.set(cacheKey, product); // حفظ في الذاكرة
                    }
                }
                if (product) {
                    const prodName = getLocalized(product, 'name') || product.name;
                    const prodSeoTitle = getLocalized(product, 'seo_title');
                    const prodDesc = getLocalized(product, 'description');
                    const prodSeoDesc = getLocalized(product, 'seo_description');
                    const storeName = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : 'متجر كيدا');
                    seoData = {
                        title: prodSeoTitle || `${prodName} | ${storeName}`,
                        description: (prodSeoDesc || prodDesc || '').replace(/<[^>]*>?/gm, '').substring(0, 160),
                        imageUrl: product.image_url || '',
                        schema: {
                            "@context": "https://schema.org/", "@type": "Product", "name": prodName,
                            "image": product.image_url ? [url.origin + product.image_url] : [], "description": (prodSeoDesc || prodDesc || '').replace(/<[^>]*>?/gm, '').substring(0, 160),
                            "sku": String(product.id), "brand": { "@type": "Brand", "name": product.brand || storeName },
                            "offers": {
                                "@type": "Offer", "url": url.href, "priceCurrency": "IQD", "price": product.price || 0,
                                "availability": product.total_stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                                "itemCondition": "https://schema.org/NewCondition"
                            }
                        }
                    };
                }
            } else { // الصفحة الرئيسية أو صفحات عامة أخرى
                let settings = {};
                try {
                    if (c.env.SETTINGS_KV) {
                        const cachedSettings = await c.env.SETTINGS_KV.get('site_settings');
                        if (cachedSettings) settings = JSON.parse(cachedSettings);
                    }
                } catch(e) {}

                if (Object.keys(settings).length === 0) {
                    const db = drizzle(c.env.DB);
                    const results = await db.select({ key: settingsTable.key, value: settingsTable.value }).from(settingsTable).where(inArray(settingsTable.key, ['store_logo', 'page_title', 'social_facebook', 'social_instagram', 'social_tiktok', 'social_whatsapp', 'store_phone']));
                    results.forEach(r => { settings[r.key] = r.value; });
                }
                
                const defaultTitle = lang === 'en' ? 'Kida Shop' : (lang === 'ku' ? 'فرۆشگای کیدا شۆپ' : (settings.page_title || 'متجر كيدا | كيدا شوب'));
                const defaultDesc = lang === 'en' ? 'Discover the latest and finest kids fashion at Kida Shop. Excellent quality and wide collections to suit all tastes.' : (lang === 'ku' ? 'نوێترین و باشترین مۆدێلی جلوبەرگی منداڵان لە کیدا شۆپ بدۆزەرەوە. کوالێتی بەرز و کۆکراوەی فراوان بۆ هەموو سەلیقەیەک.' : 'اكتشف أحدث وأرقى ملابس الأطفال في متجر كيدا. جودة ممتازة وتشكيلات واسعة تناسب جميع الأذواق.');

                seoData = {
                    title: defaultTitle,
                    description: defaultDesc,
                    imageUrl: settings.store_logo || ''
                };
            }

            // 2. إضافة وسوم الـ SEO في حال نجاح جلب البيانات
            if (seoData && seoData.title) {
                if (seoData.imageUrl && seoData.imageUrl.startsWith('/')) seoData.imageUrl = url.origin + seoData.imageUrl;
                const safeTitle = escapeHtml(seoData.title);
                const safeDesc = escapeHtml(seoData.description);
                const safeImage = escapeHtml(seoData.imageUrl);
                
                rewriter.on('title', { element(e) { e.setInnerContent(seoData.title); } })
                    .on('head', {
                        element(e) {
                            e.append(`<link rel="canonical" href="${url.href}">`, { html: true });
                            e.append(`<meta name="description" content="${safeDesc}">`, { html: true });
                            e.append(`<meta property="og:title" content="${safeTitle}">`, { html: true });
                            e.append(`<meta property="og:description" content="${safeDesc}">`, { html: true });
                            if (seoData.imageUrl) e.append(`<meta property="og:image" content="${safeImage}">`, { html: true });
                            e.append(`<meta property="og:url" content="${url.href}">`, { html: true });
                            e.append(`<meta property="fb:app_id" content="146388828547422">`, { html: true });
                            e.append(`<meta name="twitter:card" content="summary_large_image">`, { html: true });
                            if (seoData.schema) {
                                e.append(`<script type="application/ld+json">${JSON.stringify(seoData.schema).replace(/</g, '\\u003c')}</script>`, { html: true });
                            }
                            // تسريع LCP: عمل Preload لشعار المتجر في الصفحة الرئيسية فوراً
                            if (seoData.imageUrl && !productMatch && !categoryMatch && !collectionMatch) {
                                e.append(`<link rel="preload" as="image" href="${safeImage}">`, { html: true });
                            }
                            
                            // ⚡ تسريع الاتصال بخوادم التتبع والخطوط الخارجية (Preconnect)
                            e.append(`<link rel="preconnect" href="https://connect.facebook.net" crossorigin="anonymous">`, { html: true });
                            e.append(`<link rel="preconnect" href="https://www.googletagmanager.com" crossorigin="anonymous">`, { html: true });
                            e.append(`<link rel="preconnect" href="https://analytics.tiktok.com" crossorigin="anonymous">`, { html: true });
                            e.append(`<link rel="dns-prefetch" href="https://fonts.googleapis.com">`, { html: true });
                            e.append(`<link rel="preconnect" href="https://fonts.googleapis.com">`, { html: true });
                            e.append(`<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous">`, { html: true });
                        }
                    });
            }
        } catch(e) { 
            console.error('SEO Injection Error:', e); 
            // لا نوقف العملية هنا لكي نستمر في فك الحظر عن CSP
        }

        // 3. تطبيق جميع التعديلات (تفكيك CSP و حقن SEO) وإرجاع الاستجابة النهائية
        return rewriter.transform(response);
    }

  return response;
});

// --- 🛡️ نظام النسخ الاحتياطي التلقائي لقاعدة البيانات (D1 Backup to R2) ---
async function backupDatabaseToR2(env) {
    try {
        console.log("⏳ Starting Daily D1 Database Backup...");
        // 1. استخراج أسماء جميع الجداول في قاعدة البيانات
        const { results: tables } = await env.DB.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'd1_%'").all();
        
        const fullBackup = {};
        
        // 2. جلب جميع البيانات من كل جدول
        for (const table of tables) {
            const { results: rows } = await env.DB.prepare(`SELECT * FROM ${table.name}`).all();
            fullBackup[table.name] = rows;
        }
        
        // 3. تحويل البيانات لملف JSON وتسميته بتاريخ اليوم
        const backupJson = JSON.stringify(fullBackup);
        const dateStr = new Date().toISOString().split('T')[0]; // صيغة YYYY-MM-DD
        const fileName = `backups/db-backup-${dateStr}.json`;
        
        // 4. حفظ النسخة في التخزين السحابي (R2 Bucket)
        if (env.BUCKET) {
            await env.BUCKET.put(fileName, backupJson, {
                httpMetadata: { contentType: 'application/json' }
            });
            console.log(`✅ Backup successful: ${fileName}`);
        }
    } catch (e) {
        console.error("❌ Backup failed:", e.message);
    }
}

export default {
    fetch: app.fetch,
    scheduled: async (event, env, ctx) => {
        if (event.cron === "0 * * * *") {
            ctx.waitUntil(handleScheduledSync(env));
        }
        // تشغيل النسخ الاحتياطي يومياً عند منتصف الليل بتوقيت جرينتش
        if (event.cron === "0 0 * * *") {
            ctx.waitUntil(backupDatabaseToR2(env));
        }
        // تشغيل تنبيهات المخزون المنخفض للدفعات كل ساعة
        if (event.cron === "0 * * * *") { // كل ساعة
            ctx.waitUntil(sendLowStockBatchAlerts(env));
        }
    }
};