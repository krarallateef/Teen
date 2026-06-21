import { verify } from 'hono/jwt';
import { getCookie } from 'hono/cookie';

export const authenticateToken = async (c, next) => {
    const secret = c.env?.JWT_SECRET;
    
    if (!secret) {
        console.error("CRITICAL SECURITY ERROR: JWT_SECRET is not defined.");
        return c.json({ message: 'Internal Server Error', error: 'خطأ حرج في إعدادات الحماية للسيرفر' }, 500);
    }
    
    let token = null;
    
    const isProduction = c.req.url.startsWith('https');
    const cookieName = isProduction ? '__Host-admin_token' : 'admin_token';

    // 1. الأولوية للكوكي المحمي (HttpOnly + __Host) الخاص بالويب (مع دعم الاحتياط للقديم أثناء الانتقال)
    const cookieToken = getCookie(c, cookieName) || getCookie(c, 'admin_token');
    if (cookieToken) token = cookieToken;

    // 2. كبديل (Fallback) لتطبيقات الموبايل (Capacitor) التي ترسل التوكن عبر الـ Header
    const authHeader = c.req.header('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const headerToken = authHeader.substring(7);
        // نقبل الهيدر فقط إذا كان توكن حقيقي (JWT يبدأ بـ eyJ) ولم نجد كوكي صالح
        if (headerToken.startsWith('eyJ') && !token) token = headerToken;
    }

    if (!token) {
        return c.json({ message: 'Unauthorized', error: 'الجلسة انتهت، يرجى تسجيل الدخول مجدداً' }, 401);
    }

    // 🛡️ فحص القائمة السوداء (Blacklist) عبر KV لمنع استخدام التوكنات التي تم تسجيل الخروج منها
    const kv = c.env?.SETTINGS_KV;
    if (kv) {
        const isBlacklisted = await kv.get(`revoked_${token}`);
        if (isBlacklisted) {
            return c.json({ message: 'Unauthorized', error: 'تم إبطال هذه الجلسة مسبقاً.' }, 401);
        }
    }

    try {
        const payload = await verify(token, secret, 'HS256');
        c.set('jwtPayload', payload); // حفظ البيانات ليقرأها requireRole
        return await next();
    } catch (err) {
        return c.json({ message: 'Unauthorized', error: 'الجلسة انتهت، يرجى تسجيل الدخول مجدداً' }, 401);
    }
};

export const requireRole = (...requiredRoles) => {
    return async (c, next) => {
        const payload = c.get('jwtPayload');

        if (!payload) {
            return c.json({ message: 'Unauthorized' }, 401);
        }

        if (!requiredRoles.includes(payload.role) && payload.role !== 'super_admin') {
            return c.json({ message: `Forbidden. Requires one of these roles: ${requiredRoles.join(', ')}.` }, 403);
        }

        await next();
    };
};

export default authenticateToken;