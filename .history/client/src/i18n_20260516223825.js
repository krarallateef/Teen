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
      },
      "cart": {
        "empty_title": "سلة المشتريات فارغة",
        "empty_desc": "لم تقم بإضافة أي منتجات للسلة بعد.",
        "browse_products": "تصفح المنتجات",
        "title": "سلة المشتريات",
        "discount": "تخفيض",
        "shipping": "أجور التوصيل",
        "free_shipping_badge": "مجاني 🚚",
        "coupon": "الكوبون",
        "add_coupon": "إضافة كوبون",
        "enter_coupon": "أدخل رمز الكوبون",
        "apply": "تطبيق",
        "remove": "حذف",
        "you_saved": "لقد وفّرت:",
        "free_shipping_title": "الشحن المجاني",
        "free_shipping_qualified": "مؤهل للشحن المجاني! 🎉",
        "free_shipping_remaining": "متبقي للشحن المجاني:",
        "order_summary": "ملخص الطلب",
        "subtotal": "السعر",
        "total": "المجموع الكلي",
        "checkout": "إتمام الطلب",
        "you_may_like": "قد يعجبك أيضاً",
        "edit_variant": "تعديل المتغير",
        "cancel": "إلغاء",
        "save_changes": "حفظ التعديل",
        "unavailable": "غير متوفر",
        "default_option": "الافتراضي",
        "reward_points": "ستحصل على {{points}} نقطة مكافأة"
      },
      "checkout": {
        "title": "إتمام الطلب 🔒",
        "back_to_cart": "العودة للسلة",
        "delivery_info": "معلومات التوصيل",
        "phone": "رقم الهاتف *",
        "phone_placeholder": "07xxxxxxxxx",
        "governorate": "المحافظة *",
        "select_governorate": "اختر المحافظة...",
        "landmark": "اسم المنطقة وأقرب نقطة دالة *",
        "locate_me": "تحديد موقعي",
        "landmark_placeholder": "مثال: المنصور قرب المول",
        "notes": "ملاحظات التوصيل (اختياري)",
        "notes_placeholder": "مثال: يرجى التوصيل بعد الساعة 4 عصراً",
        "order_summary": "ملخص الطلب",
        "payment_method": "طريقة الدفع",
        "cod": "الدفع عند الاستلام",
        "cod_desc": "الدفع نقداً للمندوب عند استلام الطلب",
        "zain_cash": "زين كاش (Zain Cash)",
        "zain_cash_desc": "استلام المدفوعات عبر محفظة زين كاش الإلكترونية",
        "qi_card": "خدمات كي (Qi Services)",
        "qi_card_desc": "الدفع عن طريق بطاقة كي كارد أو الطيف",
        "zain_wallet": "رقم محفظة زين كاش:",
        "qi_account": "حساب الطيف / كي:",
        "not_specified": "غير محدد",
        "confirm_order": "تأكيد الطلب ✅",
        "processing": "جاري معالجة الطلب...",
        "errors": {
          "phone_required": "رقم الهاتف مطلوب",
          "phone_length": "يجب أن يتكون الرقم من 11 خانة",
          "phone_invalid": "يرجى إدخال رقم لشبكة عراقية صحيحة",
          "gov_required": "يرجى اختيار المحافظة",
          "landmark_required": "أقرب نقطة دالة مطلوبة",
          "payment_required": "يرجى اختيار طريقة الدفع"
        }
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
      },
      "cart": {
        "empty_title": "Your Cart is Empty",
        "empty_desc": "You haven't added any products to your cart yet.",
        "browse_products": "Browse Products",
        "title": "Shopping Cart",
        "discount": "Discount",
        "shipping": "Shipping",
        "free_shipping_badge": "Free 🚚",
        "coupon": "Coupon",
        "add_coupon": "Add Coupon",
        "enter_coupon": "Enter coupon code",
        "apply": "Apply",
        "remove": "Remove",
        "you_saved": "You saved:",
        "free_shipping_title": "Free Shipping",
        "free_shipping_qualified": "Qualified for Free Shipping! 🎉",
        "free_shipping_remaining": "Remaining for Free Shipping:",
        "order_summary": "Order Summary",
        "subtotal": "Subtotal",
        "total": "Total",
        "checkout": "Checkout",
        "you_may_like": "You may also like",
        "edit_variant": "Edit Variant",
        "cancel": "Cancel",
        "save_changes": "Save Changes",
        "unavailable": "Unavailable",
        "default_option": "Default",
        "reward_points": "You will get {{points}} reward points"
      },
      "checkout": {
        "title": "Checkout 🔒",
        "back_to_cart": "Back to Cart",
        "delivery_info": "Delivery Information",
        "phone": "Phone Number *",
        "phone_placeholder": "07xxxxxxxxx",
        "governorate": "Governorate *",
        "select_governorate": "Select Governorate...",
        "landmark": "Area and Nearest Landmark *",
        "locate_me": "Locate Me",
        "landmark_placeholder": "e.g., Mansour near Mall",
        "notes": "Delivery Notes (Optional)",
        "notes_placeholder": "e.g., Please deliver after 4 PM",
        "order_summary": "Order Summary",
        "payment_method": "Payment Method",
        "cod": "Cash on Delivery",
        "cod_desc": "Pay cash to the courier upon delivery",
        "zain_cash": "Zain Cash",
        "zain_cash_desc": "Receive payments via Zain Cash electronic wallet",
        "qi_card": "Qi Services",
        "qi_card_desc": "Pay via Qi Card or Taif",
        "zain_wallet": "Zain Cash Wallet Number:",
        "qi_account": "Taif / Qi Account:",
        "not_specified": "Not Specified",
        "confirm_order": "Confirm Order ✅",
        "processing": "Processing Order...",
        "errors": {
          "phone_required": "Phone number is required",
          "phone_length": "Number must be 11 digits",
          "phone_invalid": "Please enter a valid Iraqi network number",
          "gov_required": "Please select a governorate",
          "landmark_required": "Nearest landmark is required",
          "payment_required": "Please select a payment method"
        }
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
      },
      "cart": {
        "empty_title": "سەبەتەکەت بەتاڵە",
        "empty_desc": "هێشتا هیچ بەرهەمێکت بۆ سەبەتەکەت زیاد نەکردووە.",
        "browse_products": "گەڕان بەدوای بەرهەمەکان",
        "title": "سەبەتەی کڕین",
        "discount": "داشکاندن",
        "shipping": "تێچووی گەیاندن",
        "free_shipping_badge": "بێبەرامبەر 🚚",
        "coupon": "کۆپۆن",
        "add_coupon": "زیادکردنی کۆپۆن",
        "enter_coupon": "کۆدی کۆپۆنەکە بنووسە",
        "apply": "جێبەجێکردن",
        "remove": "سڕینەوە",
        "you_saved": "پاشەکەوتت کرد:",
        "free_shipping_title": "گەیاندنی بێبەرامبەر",
        "free_shipping_qualified": "شایستەی گەیاندنی بێبەرامبەریت! 🎉",
        "free_shipping_remaining": "ماوە بۆ گەیاندنی بێبەرامبەر:",
        "order_summary": "پوختەی داواکاری",
        "subtotal": "نرخ",
        "total": "کۆی گشتی",
        "checkout": "تەواوکردنی داواکاری",
        "you_may_like": "ڕەنگە ئەمەت بەدڵ بێت",
        "edit_variant": "دەستکاری جۆر",
        "cancel": "پاشگەزبوونەوە",
        "save_changes": "پاشەکەوتکردنی گۆڕانکارییەکان",
        "unavailable": "بەردەست نییە",
        "default_option": "بنەڕەتی",
        "reward_points": "{{points}} خاڵی پاداشت بەدەست دەهێنیت"
      },
      "checkout": {
        "title": "تەواوکردنی داواکاری 🔒",
        "back_to_cart": "گەڕانەوە بۆ سەبەتە",
        "delivery_info": "زانیاری گەیاندن",
        "phone": "ژمارەی تەلەفۆن *",
        "phone_placeholder": "07xxxxxxxxx",
        "governorate": "پارێزگا *",
        "select_governorate": "پارێزگا هەڵبژێرە...",
        "landmark": "ناوچە و نزیکترین شوێنی دیار *",
        "locate_me": "دیاریکردنی شوێنەکەم",
        "landmark_placeholder": "نموونە: مەنسوور نزیک مۆڵ",
        "notes": "تێبینییەکانی گەیاندن (ئارەزوومەندانە)",
        "notes_placeholder": "نموونە: تکایە دوای کاتژمێر ٤ی ئێوارە بیگەیەنە",
        "order_summary": "پوختەی داواکاری",
        "payment_method": "شێوازی پارەدان",
        "cod": "پارەدان لە کاتی وەرگرتن",
        "cod_desc": "پارە بە کاش بدە بە نامەبەر لە کاتی وەرگرتنی داواکارییەکە",
        "zain_cash": "زەین کاش (Zain Cash)",
        "zain_cash_desc": "وەرگرتنی پارە لە ڕێگەی جزدانی ئەلیکترۆنی زەین کاش",
        "qi_card": "خزمەتگوزارییەکانی کی (Qi Services)",
        "qi_card_desc": "پارەدان لە ڕێگەی کارتی کی یان تەیف",
        "zain_wallet": "ژمارەی جزدانی زەین کاش:",
        "qi_account": "هەژماری تەیف / کی:",
        "not_specified": "دیارینەکراوە",
        "confirm_order": "پشتڕاستکردنەوەی داواکاری ✅",
        "processing": "داواکارییەکە جێبەجێ دەکرێت...",
        "errors": {
          "phone_required": "ژمارەی تەلەفۆن پێویستە",
          "phone_length": "دەبێت ژمارەکە ١١ ژمارە بێت",
          "phone_invalid": "تکایە ژمارەیەکی دروستی تۆڕی عێراقی بنووسە",
          "gov_required": "تکایە پارێزگایەک هەڵبژێرە",
          "landmark_required": "نزیکترین شوێنی دیار پێویستە",
          "payment_required": "تکایە شێوازی پارەدان هەڵبژێرە"
        }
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