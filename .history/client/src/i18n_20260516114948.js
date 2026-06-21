import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// القاموس الأولي للنصوص الثابتة في الموقع
const resources = {
  ar: {
    translation: {
      "home": "الرئيسية",
      "cart": "السلة",
      "account": "حسابي",
      "wishlist": "المفضلة",
      "search_placeholder": "ابحث عن منتج..."
      // سيتم إضافة باقي النصوص هنا لاحقاً
    }
  },
  en: {
    translation: {
      "home": "Home",
      "cart": "Cart",
      "account": "Account",
      "wishlist": "Wishlist",
      "search_placeholder": "Search products..."
    }
  },
  ku: {
    translation: {
      "home": "سەرەکی",
      "cart": "سەبەتە",
      "account": "هەژمارەکەم",
      "wishlist": "دڵخوازەکان",
      "search_placeholder": "گه‌ڕان بۆ بەرهەم..."
    }
  }
};

i18n
  .use(LanguageDetector) // اكتشاف اللغة من المتصفح (أو الـ LocalStorage)
  .use(initReactI18next) // تمرير النسخة إلى React
  .init({
    resources,
    fallbackLng: 'ar', // اللغة الافتراضية إذا لم تتوفر لغة المتصفح
    interpolation: {
      escapeValue: false, // React يحمي الموقع من ثغرات XSS تلقائياً
    }
  });

export default i18n;