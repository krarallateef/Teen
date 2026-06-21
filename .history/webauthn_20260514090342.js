import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import { setCookie } from 'hono/cookie';
import { authenticateToken } from './auth.js';
import { drizzle } from 'drizzle-orm/d1';
import { users, adminCredentials } from './routes/schema.js';
import { eq } from 'drizzle-orm';
import {
    generateRegistrationOptions,
    verifyRegistrationResponse,
    generateAuthenticationOptions,
    verifyAuthenticationResponse
} from '@simplewebauthn/server';

const router = new Hono();
const rpName = 'KIDAPro Admin';

// دوال مساعدة لاستخراج النطاق (Domain) والرابط (Origin) ديناميكياً
const getOrigin = (c) => { // دالة لاستخراج الرابط الأصلي للطلب
    const origin = c.req.header('origin');
    if (origin) return origin; // إذا كان المتصفح يرسل Origin، استخدمه مباشرة

    // كخيار بديل، حاول استخراجه من Referer (مفيد في بعض الحالات)
    const referer = c.req.header('referer');
    if (referer) {
        try { return new URL(referer).origin; } catch(e) {}
    }

    // كخيار أخير، قم ببنائه من ترويسة Host
    const host = c.req.header('host') || 'localhost';
    const protocol = host.includes('localhost') ? 'http' : 'https';
    return `${protocol}://${host}`;
};

const getRpID = (c) => {
    const origin = getOrigin(c);
    return new URL(origin).hostname;
};

// دوال مساعدة لتحويل البيانات الثنائية (Buffers) لتخزينها في قاعدة البيانات بأمان
function bufferToBase64(buf) {
    let binary = '';
    const bytes = new Uint8Array(buf);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToBuffer(b64) {
    // تنظيف Base64URL وتحويله لـ Base64 قياسي
    let base64 = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) { base64 += '='; }
    
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// 1. مسار طلب تسجيل بصمة جديدة (يستخدمه المدير المسجل من اللوحة)
router.get('/register-request', authenticateToken, async (c) => {
    try {
        const user = c.get('jwtPayload'); // البيانات من التوكن
        const rpID = getRpID(c);

        // تحويل المعرف لـ Buffer لتتوافق مع المكتبة
        const utf8Encoder = new TextEncoder();
        
        const options = await generateRegistrationOptions({
            rpName,
            rpID,
            userID: utf8Encoder.encode(user.id.toString()),
            userName: user.email,
            authenticatorSelection: {
                residentKey: 'required',
                userVerification: 'preferred',
            },
        });

        // 🛡️ حفظ التحدي في ذاكرة KV بدلاً من ذاكرة الوركر المؤقتة لضمان عمله في بيئة Serverless
        if (c.env.SETTINGS_KV) {
            await c.env.SETTINGS_KV.put(`webauthn_reg_${user.id}`, options.challenge, { expirationTtl: 300 }); // صالح لـ 5 دقائق
        }
        
        return c.json(options);
    } catch (error) {
        console.error('Registration Request Error:', error);
        return c.json({ message: 'فشل توليد خيارات التسجيل', error: error.message }, 500);
    }
});

// 2. مسار التحقق من البصمة وحفظها في قاعدة البيانات (D1)
router.post('/register-verify', authenticateToken, async (c) => {
    try {
        const user = c.get('jwtPayload');
        const body = await c.req.json();
        const rpID = getRpID(c);
        const origin = getOrigin(c);

        // جلب التحدي من KV ومسحه فوراً
        let expectedChallenge = null;
        if (c.env.SETTINGS_KV) {
            expectedChallenge = await c.env.SETTINGS_KV.get(`webauthn_reg_${user.id}`);
            // المسح الفوري لمنع هجمات الاستخدام المزدوج (Replay Attacks)
            await c.env.SETTINGS_KV.delete(`webauthn_reg_${user.id}`);
        }

        if (!expectedChallenge) return c.json({ message: 'تحدي المصادقة مفقود أو انتهت صلاحيته.' }, 400);

        const verification = await verifyRegistrationResponse({
            response: body,
            expectedChallenge,
            expectedOrigin: [origin, 'http://localhost:5173', 'https://kida-iq.app', 'https://www.kida-iq.app'],
            expectedRPID: [rpID, 'localhost', 'kida-iq.app', 'www.kida-iq.app'],
        });

        if (verification.verified && verification.registrationInfo) {
            const { credential } = verification.registrationInfo;
            
            // استخراج وتجهيز المفاتيح
            const credentialID = credential.id; 
            const publicKeyBase64 = bufferToBase64(credential.publicKey);
            const counter = credential.counter;

            const db = drizzle(c.env.DB);
            await db.insert(adminCredentials).values({
                adminId: user.id,
                credentialId: credentialID,
                publicKey: publicKeyBase64,
                counter: counter
            });

            return c.json({ verified: true, message: '✅ تم تسجيل البصمة بنجاح' });
        }
        return c.json({ message: 'فشل التحقق من البصمة' }, 400);
    } catch (error) {
        console.error('Registration Verify Error:', error);
        return c.json({ message: 'خطأ أثناء التحقق من البصمة', error: error.message }, 500);
    }
});

// 3. مسار طلب الدخول بالبصمة (من صفحة تسجيل الدخول)
router.post('/login-request', async (c) => {
    try {
        const rpID = getRpID(c);

        const options = await generateAuthenticationOptions({
            rpID,
            userVerification: 'preferred',
        });

        // حفظ التحدي في KV كبصمة مؤقتة (Session)
        if (c.env.SETTINGS_KV) {
            await c.env.SETTINGS_KV.put(`webauthn_login_${options.challenge}`, options.challenge, { expirationTtl: 300 });
        }
        return c.json(options);
    } catch (error) {
        console.error('Login Request Error:', error);
        return c.json({ message: 'فشل توليد التحدي للدخول', error: error.message }, 500);
    }
});

// 4. مسار التحقق من الدخول بالبصمة وإصدار التوكن
router.post('/login-verify', async (c) => {
    try {
        const { assertion, challenge } = await c.req.json();
        const rpID = getRpID(c);
        const origin = getOrigin(c);

        let expectedChallenge = null;
        if (c.env.SETTINGS_KV) {
            expectedChallenge = await c.env.SETTINGS_KV.get(`webauthn_login_${challenge}`);
            await c.env.SETTINGS_KV.delete(`webauthn_login_${challenge}`);
        }
        if (!expectedChallenge) return c.json({ message: 'تحدي المصادقة مفقود أو انتهى وقته. يرجى المحاولة مجدداً.' }, 400);

        const credentialId = assertion.id;

        const db = drizzle(c.env.DB);

        // 1. البحث عن البصمة في قاعدة البيانات
        const [credRecord] = await db.select().from(adminCredentials).where(eq(adminCredentials.credentialId, credentialId)).limit(1);
        if (!credRecord) return c.json({ message: 'البصمة غير مطابقة لأي حساب مسجل.' }, 400);

        // 2. البحث عن المدير المرتبط بالبصمة
        const [admin] = await db.select({ id: users.id, email: users.email, role: users.role, isActive: users.isActive })
                                .from(users).where(eq(users.id, credRecord.adminId)).limit(1);
        if (!admin || admin.isActive === 0) return c.json({ message: 'الحساب موقوف أو محذوف.' }, 403);

        // 4. التحقق من التوقيع المرفق بالبصمة
        const credential = {
            id: credentialId, // في الإصدارات الحديثة (v10+) 
            publicKey: base64ToBuffer(credRecord.public_key),
            counter: credRecord.counter,
        };

        const verification = await verifyAuthenticationResponse({
            response: assertion,
            expectedChallenge,
            expectedOrigin: [origin, 'http://localhost:5173', 'https://kida-iq.app', 'https://www.kida-iq.app'],
            expectedRPID: [rpID, 'localhost', 'kida-iq.app', 'www.kida-iq.app'],
            credential,
        });

        if (verification.verified) {
            // 5. تحديث العداد لمنع هجمات إعادة التشغيل (Replay Attacks)
            await db.update(adminCredentials).set({ counter: verification.authenticationInfo.newCounter }).where(eq(adminCredentials.id, credRecord.id));

            // 6. إصدار التوكن (JWT) تماماً كما يحدث عند الدخول بكلمة المرور
            const secret = c.env.JWT_SECRET;
            const token = await sign({
                id: admin.id,
                role: admin.role,
                email: admin.email,
                exp: Math.floor(Date.now() / 1000) + (8 * 60 * 60) // صالح لـ 8 ساعات
            }, secret, 'HS256');

        const isProduction = c.req.url.startsWith('https');
        const cookieName = isProduction ? '__Host-admin_token' : 'admin_token';
        
        // 🛡️ حفظ التوكن في كوكي محمي بتقنية __Host- لمنع هجمات النطاقات الفرعية
        setCookie(c, cookieName, token, {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? 'Strict' : 'Lax',
            maxAge: 8 * 60 * 60,
            path: '/',
        });

            return c.json({ verified: true, token });
        }

        return c.json({ message: 'فشل التحقق من صحة البصمة.' }, 400);
    } catch (error) {
        console.error('Login Verify Error:', error);
        return c.json({ message: `حدث خطأ أثناء معالجة البصمة: ${error.message}` }, 500);
    }
});

export default router;