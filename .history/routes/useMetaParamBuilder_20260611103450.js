import { useEffect } from 'react';

// 🛡️ Lightweight Meta ParamBuilder SDK
export const useMetaParamBuilder = () => {
    useEffect(() => {
        if (typeof window === 'undefined') return;

        // دالة مساعدة لتعيين/جلب ملفات تعريف الارتباط
        const getCookie = (name) => {
            const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
            return match ? match[2] : null;
        };

        const setCookie = (name, value, days = 90) => {
            const date = new Date();
            date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
            // SameSite=Lax ضروري جداً لعدم ضياع الكوكي عند الانتقال بين الصفحات
            document.cookie = `${name}=${value};expires=${date.toUTCString()};path=/;SameSite=Lax`; 
        };

        // 1. توليد أو التقاط FBP (معرف المتصفح)
        let fbp = getCookie('_fbp');
        if (!fbp) {
            const version = 'fb.1.';
            const timestamp = Date.now();
            const randomStr = Math.floor(Math.random() * 10000000000);
            fbp = `${version}${timestamp}.${randomStr}`;
            setCookie('_fbp', fbp);
        }

        // 2. التقاط FBC (معرف النقرة) من الرابط إذا جاء الزبون من إعلان
        const urlParams = new URLSearchParams(window.location.search);
        const fbclid = urlParams.get('fbclid');
        if (fbclid) {
            // تحديث الكوكي بمعرف النقرة الجديد إذا كان الزبون قادماً من إعلان
            const fbc = `fb.1.${Date.now()}.${fbclid}`;
            setCookie('_fbc', fbc);
        }
    }, []);

    // دالة لاستخراج المعرّفات الجاهزة لتمريرها للـ CAPI
    return {
        getMetaTokens: () => {
            const getCookieValue = (name) => {
                const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
                return match ? match[2] : undefined;
            };
            return {
                fbp: getCookieValue('_fbp'),
                fbc: getCookieValue('_fbc')
            };
        }
    };
};