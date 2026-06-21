import type { CapacitorConfig } from '@capacitor/cli';

// 🛡️ تحديد بيئة العمل ديناميكياً: تفعيل الـ Live Reload فقط إذا تم تمرير المتغير
const isLiveReload = process.env.LIVE_RELOAD === 'true';
const devServerUrl = process.env.DEV_URL || 'http://172.16.16.19:5173';
const config: CapacitorConfig = {
  appId: 'com.kida-iq.shop.official',
  appName: 'كيدا شوب',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // �️ خداع الـ CORS: جعل التطبيق يعمل على نفس نطاق الموقع الحي لتجاوز حظر الباك إند
    hostname: 'www.kida-iq.app',
    // �👇 إدراج إعدادات السيرفر المحلي بشكل ديناميكي أثناء التطوير فقط
    ...(isLiveReload ? {
      url: devServerUrl,
      cleartext: true
    } : {})
  },
  ios: {
    buildNumber: '51', //  الرقم لـ 47
  },
  plugins: {
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true
    }
  }
};

export default config;