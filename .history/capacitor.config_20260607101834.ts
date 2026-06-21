import type { CapacitorConfig } from '@capacitor/cli';

// 🛡️ تحديد بيئة العمل ديناميكياً: تفعيل الـ Live Reload فقط إذا تم تمرير المتغير
const isLiveReload = process.env.LIVE_RELOAD === 'true';
const devServerUrl = process.env.DEV_URL || 'http://172.16.16.19:5173';
const config: CapacitorConfig = {
  appId: 'com.kida-iq.shop.official',
  appName: 'كيدا شوب',
  webDir: 'dist',
  server: {
    // 💡 نغيرها إلى http مؤقتاً أثناء الفحص اللاسلكي ليقبل الآيبي المحلى
    androidScheme: isLiveReload ? 'http' : 'https',
    hostname: 'www.kida-iq.app',
    
    // 👇 السماح للموبايل بالعبور وقراءة السيرفرات من الهوت سبوت
    ...(isLiveReload ? {
      url: devServerUrl,
      allowNavigation: ['192.168.137.1:5173', '192.168.137.1:8787'],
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