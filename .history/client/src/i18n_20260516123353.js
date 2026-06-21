import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// الترجمات الأساسية لواجهة المتجر
const resources = {
  ar: {
    translation: {
      "nav": {
        "home": "الرئيسية",
        "categories": "الأقسام",
        "cart": "سلة التسوق",
        "account": "حسابي",
        "wishlist": "المفضلة",
        "search": "ابحث عن منتج..."
      },
      "store": {
        "add_to_cart": "أضف للسلة",
        "buy_now": "شراء الآن",
        "out_of_stock": "نفذت الكمية",
        "new": "جديد ✨",
        "sale": "تخفيض",
        "quick_view": "نظرة سريعة"
      }
    }
  },
  en: {
    translation: {
      "nav": {
        "home": "Home",
        "categories": "Categories",
        "cart": "Cart",
        "account": "My Account",
        "wishlist": "Wishlist",
        "search": "Search for products..."
      },
      "store": {
        "add_to_cart": "Add to Cart",
        "buy_now": "Buy Now",
        "out_of_stock": "Out of Stock",
        "new": "New ✨",
        "sale": "Sale",
        "quick_view": "Quick View"
      }
    }
  },
  ku: {
    translation: {
      "nav": {
        "home": "سەرەکی",
        "categories": "بەشەکان",
        "cart": "سەبەتە",
        "account": "هەژمارەکەم",
        "wishlist": "دڵخوازەکان",
        "search": "گەڕان بۆ بەرهەم..."
      },
      "store": {
        "add_to_cart": "زیادکردن بۆ سەبەتە",
        "buy_now": "کڕینی ئێستا",
        "out_of_stock": "نەماوە",
        "new": "نوێ ✨",
        "sale": "داشکاندن",
        "quick_view": "بینینی خێرا"
      }
    }
  }
};

i18n
  .use(LanguageDetector) // لاكتشاف لغة متصفح الزبون تلقائياً
  .use(initReactI18next) // لربط i18next مع React
  .init({
    resources,
    fallbackLng: 'ar', // اللغة الافتراضية إذا لم يتم العثور على لغة الزبون
    debug: false,
    interpolation: {
      escapeValue: false, // React يقوم بحماية XSS تلقائياً
    }
  });

export default i18n;