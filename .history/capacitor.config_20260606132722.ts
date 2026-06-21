import type { CapacitorConfig } from '@capacitor/cli';

// 🛡️ تحديد بيئة العمل ديناميكياً: تفعيل الـ Live Reload فقط إذا تم تمرير المتغير
const isLiveReload = process.env.LIVE_RELOAD === 'true';
const devServerUrl = process.env.DEV_URL || 'http://192.168.1.15:5173'; // يمكنك تغييره للـ IP الخاص بك

const config: CapacitorConfig = {
  appId: 'com.kida-iq.shop.official',
  appName: 'كيدا شوب',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // 👇 إدراج إعدادات السيرفر المحلي بشكل ديناميكي أثناء التطوير فقط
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