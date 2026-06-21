import i18n from  'i18next';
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
        "quick_view": "نظرة سريعة",
        "new_arrivals": "وصل حديثاً ✨",
        "browse_all_products": "تصفح جميع المنتجات",
        "special_offers": "عروض وتخفيضات مميزة %",
        "no_products_found": "لا توجد منتجات لعرضها حالياً.",
        "filter_sort": "تصفية وفرز",
        "close_filters": "إغلاق الفلاتر",
        "clear_filters": "مسح التصفية",
        "list_view": "عرض كقائمة",
        "grid_view": "عرض كشبكة"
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
        "quick_view": "Quick View",
        "new_arrivals": "New Arrivals ✨",
        "browse_all_products": "Browse All Products",
        "special_offers": "Special Offers & Sales %",
        "no_products_found": "No products found.",
        "filter_sort": "Filter & Sort",
        "close_filters": "Close Filters",
        "clear_filters": "Clear Filters",
        "list_view": "List View",
        "grid_view": "Grid View"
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
        "quick_view": "بینینی خێرا",
        "new_arrivals": "نوێترینەکان ✨",
        "browse_all_products": "بینینی هەموو بەرهەمەکان",
        "special_offers": "داشکاندن و ئۆفەری تایبەت %",
        "no_products_found": "هیچ بەرهەمێک نەدۆزرایەوە.",
        "filter_sort": "پاڵاوتن و ڕیزکردن",
        "close_filters": "داخستنی پاڵاوتن",
        "clear_filters": "سڕینەوەی پاڵاوتن",
        "list_view": "پیشاندانی لیست",
        "grid_view": "پیشاندانی تۆڕ"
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