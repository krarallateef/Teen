import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import './App.css'; // يمكن استخدام نفس ملف الـ CSS أو إنشاء ملف جديد
import './product-detail.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { createPortal } from 'react-dom';
import { faChevronRight, faLink, faHeart, faExpand, faShoppingBag, faBolt, faBan, faRulerCombined, faTimes, faGem, faCheckCircle, faCopy, faTruckFast, faEye, faStore } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp, faFacebookF, faInstagram } from '@fortawesome/free-brands-svg-icons';
import KidaModal from './components/KidaModal.jsx';
import { useCart } from './context/CartContext.jsx'; // استيراد السلة
import { useWishlist } from './context/WishlistContext.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import DOMPurify from 'dompurify';
import { Share } from '@capacitor/share';
import { useSettingsQuery } from './hooks/useGlobalData.js';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';
import { FacebookLogin } from '@capacitor-community/facebook-login';
import ProductReviews from './components/ProductReviews.jsx'; // Correct relative import
import { sanitizeUrl, generateEventId, getMetaPixelData } from './helpers.js'; // Import getMetaPixelData
import { useTranslation } from 'react-i18next'; // Correct relative import

// دالة مساعدة للتحقق مما إذا كان المنتج إكسسواراً (خارج المكون لضمان التعريف قبل الاستخدام)
const isAccessory = (p) => {
    if (!p || !p.category) return false;
    const keywords = ['إكسسوارات', 'حقائب', 'أحذية', 'اكسسوارات', 'حذاء', 'شنطة', 'ربطة', 'جوارب', 'طوق'];
    let pCats = [];
    if (Array.isArray(p.category)) {
        pCats = p.category;
    } else if (typeof p.category === 'string') {
        if (p.category.trim().startsWith('[')) {
            try { pCats = JSON.parse(p.category); } catch (e) { pCats = [p.category]; }
        } else {
            pCats = [p.category];
        }
    }
    return pCats.some(cat => keywords.some(kw => cat && typeof cat === 'string' && cat.includes(kw)));
};

// دالة مساعدة لفك تشفير كيانات HTML في الوصف
const decodeHTML = (html) => {
    if (!html) return '';
    try {
        const txt = document.createElement('textarea');
        txt.innerHTML = html;
        return txt.value;
    } catch(e) {
        return html;
    }
};

// تم إيقاف الدالة التلقائية واستبدالها بالتحكم اليدوي من لوحة الإدارة
const isProductNew = (product) => {
    if (!product || !product.settings) return false;
    return product.settings.is_new === true || product.settings.is_new === 'true';
};

// دالة للتحقق مما إذا كان المنتج يحتوي على التوصيل المجاني
const isFreeShipping = (product) => {
    if (!product || !product.settings) return false;
    let settings = product.settings;
    if (typeof settings === 'string') {
        try { settings = JSON.parse(settings); } catch(e) { return false; }
    }
    return settings.free_shipping === true || settings.free_shipping === 'true';
};

function ProductDetail() {
  const { id } = useParams(); // لجلب الـ ID من الرابط (مثلاً /product/123 -> id = 123)
  const location = useLocation();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { t, i18n } = useTranslation();

  // دالة ذكية لاختيار الحقل المناسب للغة الحالية (مع حماية من رموز المناطق مثل en-US)
  const activeLang = (i18n.language || 'ar').split('-')[0];
  const getLocalizedField = (obj, field) => {
      if (!obj) return '';
      if (activeLang === 'ar') {
          let val = obj[`${field}_ar`] || obj[field] || '';
          if (val && obj[`${field}_ku`] && String(val).trim() === String(obj[`${field}_ku`]).trim()) {
              val = obj[`${field}_en`] || '';
          }
          return val || obj[`${field}_en`] || obj[field] || '';
      }
      if (activeLang === 'en' && obj?.[`${field}_en`]) return obj[`${field}_en`];
      if (activeLang === 'ku' && obj?.[`${field}_ku`]) return obj[`${field}_ku`];
      return obj?.[field] || '';
  };
  
  // حالات لاختيار المتغيرات
  const [selectedAttributes, setSelectedAttributes] = useState({});
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const { addToCart } = useCart(); // استخدام دالة الإضافة
  const { toggleWishlist, isInWishlist } = useWishlist();

  // حالات Lightbox (تكبير الصورة)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [smartRecommendations, setSmartRecommendations] = useState([]);
  const [isSizeChartOpen, setIsSizeChartOpen] = useState(false); // حالة نافذة دليل المقاسات
  const [isAdded, setIsAdded] = useState(false);
  const [addedRelatedId, setAddedRelatedId] = useState(null);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [navContainer, setNavContainer] = useState(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const { data: settings } = useSettingsQuery();
  const showGlobalStockDetail = settings?.show_global_stock_detail !== 'false';
  const stockDetailText = settings?.stock_detail_text || 'الكمية المتاحة حالياً';

  const lastScrollY = useRef(0);

  // حالات تتبع السحب (Swipe) لمعرض الصور
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);

  // التأثير المسؤول عن التمرير وفتح نافذة التقييم تلقائياً عند الدخول من الرابط المباشر
  useEffect(() => {
      const params = new URLSearchParams(location.search);
      if (params.get('review') === 'true' && product) {
          let attempts = 0;
          const maxAttempts = 15; // المحاولة لمدة 7.5 ثوانٍ
          
          const tryOpenReview = setInterval(() => {
              const reviewSection = document.getElementById('reviews-section');
              if (reviewSection) {
                  // 1. التمرير السلس إلى قسم التقييمات
                  if (attempts === 0) {
                      reviewSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                  
                  // 2. محاكاة الضغط على زر "إضافة تقييم" لفتح النافذة للزبون فوراً
                  const buttons = reviewSection.querySelectorAll('button');
                  let clicked = false;
                  for (let btn of buttons) {
                      const text = btn.innerText.toLowerCase();
                      if (text.includes('تقييم') || text.includes('review') || text.includes('مراجعة') || text.includes('أضف')) {
                          btn.click();
                          clicked = true;
                          break;
                      }
                  }
                  
                  if (clicked) {
                      clearInterval(tryOpenReview);
                  }
              }
              
              attempts++;
              if (attempts >= maxAttempts) {
                  clearInterval(tryOpenReview);
              }
          }, 500);

          return () => clearInterval(tryOpenReview);
      }
  }, [location, product]);

  useEffect(() => {
      // البحث عن حاوية القائمة العلوية لحقن زر العودة فيها
      const nav = document.querySelector('.main-nav');
      if (nav) setNavContainer(nav);

      document.body.classList.add('product-page-active');
      return () => {
          document.body.classList.remove('product-page-active');
          document.body.classList.remove('hide-header-on-scroll'); // تنظيف عند الخروج من الصفحة
      };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
      
      // إضافة سجل للتحقق من أن التمرير يعمل الرقم يتغير ولا يبقى صفراً
      console.log("ProductDetail window.scrollY:", currentScrollY);
      
      // إخفاء الهيدر بالكامل (شريط الإعلانات + القائمة العلوية) عند التمرير للأسفل لتوفير مساحة
      if (currentScrollY > lastScrollY.current && currentScrollY > 60) {
        document.body.classList.add('hide-header-on-scroll');
      } else {
        document.body.classList.remove('hide-header-on-scroll');
      }


      // إظهار شريط الإضافة السريع عند النزول لأسفل مسافة 300 بكسل
      if (currentScrollY > 300) {
          setShowStickyBar(true);
      } else {
          setShowStickyBar(false);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const response = await fetch(`/api/products/${id}`); // استخدام رابط نسبي
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        // معالجة الإعدادات لتفادي الأخطاء إذا كانت مسجلة كنص (JSON String) في قاعدة البيانات
        if (typeof data.settings === 'string') {
            try {
                data.settings = JSON.parse(data.settings);
            } catch (e) {
                data.settings = {};
            }
        }
        setProduct(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [id]); // إعادة تشغيل التأثير عند تغير الـ ID في الرابط

  // جلب رقم الواتساب من الإعدادات
  useEffect(() => {
      const fetchSettings = async () => {
          try {
              const res = await fetch('/api/settings');
              const data = await res.json();
              if (data.social_whatsapp) setWhatsappNumber(data.social_whatsapp);
          } catch (err) {}
      };
      fetchSettings();
  }, []);

  // اختيار المتغير الافتراضي عند تحميل المنتج (مع التحقق من التوفر في المخزون)
  useEffect(() => {
      if (product && product.variants && product.variants.length > 0) {
          let targetVariant = product.variants.find(v => v.is_default === 1);

          // إذا كان المتغير الافتراضي نافذ الكمية، ابحث عن أول خيار (متغير) متوفر في المخزون
          if (!targetVariant || targetVariant.stock_quantity <= 0) {
              const firstAvailable = product.variants.find(v => v.stock_quantity > 0);
              if (firstAvailable) {
                  targetVariant = firstAvailable;
              } else if (!targetVariant) {
                  // إذا لم يكن هناك أي خيار متوفر ولا يوجد افتراضي، اختر الأول
                  targetVariant = product.variants[0];
              }
          }

          if (targetVariant && targetVariant.attributes) {
              const initialAttrs = {};
              targetVariant.attributes.forEach(attr => {
                  initialAttrs[attr.property_name] = attr.value;
              });
              setSelectedAttributes(initialAttrs);
          }
      }
  }, [product]);

  // إعادة تعيين الخيارات والتمرير لأعلى الصفحة عند فتح منتج جديد
  useLayoutEffect(() => {
      setSelectedAttributes({});
      // التمرير الفوري للأعلى 
      setTimeout(() => {
          window.scrollTo({ top: 0, behavior: 'auto' });
      }, 0);
  }, [id]);

  // إدارة المنتجات التي تمت مشاهدتها مؤخراً
  useEffect(() => {
      if (product) {
          let viewedList = JSON.parse(localStorage.getItem('recentlyViewed') || '[]');
          
          // إزالة المنتج الحالي إذا كان موجوداً لتحديث ترتيبه
          viewedList = viewedList.filter(p => p.id !== product.id);
          
          // إضافة المنتج الحالي للمقدمة
          viewedList.unshift({
              id: product.id,
              name: product.name,
              name_en: product.name_en,
              name_ku: product.name_ku,
                      slug: product.slug,
                      image_url: product.image_url || (product.variants?.find(v => v.image_url)?.image_url) || (product.images?.[0]) || '',
              price: product.variants && product.variants.length > 0 ? Math.min(...product.variants.map(v => v.selling_price)) : null
          });
          
          // الاحتفاظ بآخر 10 منتجات فقط
          if (viewedList.length > 10) {
              viewedList = viewedList.slice(0, 10);
          }
          
          localStorage.setItem('recentlyViewed', JSON.stringify(viewedList));
          
          // تحديث الحالة للعرض (استبعاد المنتج الحالي)
          setRecentlyViewed(viewedList.filter(p => p.id !== product.id).slice(0, 6));
      }
  }, [product]);

  // تتبع حدث عرض المنتج (View Item) لـ GTM والبيكسلات
  useEffect(() => {
      if (product) {
          const eventId = generateEventId(); // توليد معرف فريد للحدث
          const price = product.variants && product.variants.length > 0 
              ? Math.min(...product.variants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price))
              : 0;
          
          const variantIdStr = currentVariant ? currentVariant.id : (product.variants?.[0]?.id || '');
          const combinedId = variantIdStr ? `${product.id}_${variantIdStr}` : String(product.id);

          const itemData = {
              item_id: combinedId,
              item_name: getLocalizedField(product, 'name') || product.name,
              item_category: Array.isArray(product.category) ? product.category[0] : product.category,
              price: price
          };

          // إرسال الحدث إلى Google Tag Manager (dataLayer)
          window.dataLayer = window.dataLayer || [];
          window.dataLayer.push({ ecommerce: null });
          window.dataLayer.push({
              event: 'ViewContent',
              ecommerce: {
                  currency: 'IQD',
                  value: price,
                  items: [itemData]
              },
              event_id: eventId // ✅ إرسال event_id إلى GTM أيضاً
          });

          // إرسال الحدث إلى Google Analytics (GA4) عبر الويب و Firebase للموبايل
          if (Capacitor.isNativePlatform()) {
              FirebaseAnalytics.logEvent({
                  name: 'view_item',
                  params: {
                      currency: 'IQD',
                      value: price,
                      items: JSON.stringify([itemData]) // 💡 تحويل المصفوفة إلى نص لحل مشكلة [object Object]
                  }
              }).catch(e => console.error(e));

              // ✅ تتبع Facebook الأصلي للموبايل
              FacebookLogin.logEvent({ eventName: 'ViewContent' }).catch(e => console.error(e));
          } else if (window.gtag) {
              window.gtag('event', 'view_item', {
                  currency: 'IQD',
                  value: price,
                  items: [itemData]
              });
          }

          // ✅ التتبع المباشر لـ Zaraz
          const metaData = getMetaPixelData();
          if (typeof window.zaraz !== 'undefined') {
              window.zaraz.track('ViewContent', {
                  value: Number(price),
                  currency: 'IQD',
                  content_ids: [combinedId],
                  content_type: 'product',
                  content_name: product.name,
                  contents: [
                      {
                          id: combinedId,
                          quantity: 1,
                          item_price: Number(price)
                      }
                  ],
                  event_id: eventId,
                  // ✅ استخدام دالة Fallback 
                  fbc: metaData.fbc,
                  fbp: metaData.fbp
              });
          }

          // ✅ إرسال حدث ViewContent إلى الخادم (CAPI) لضمان عدم فقدان البيانات وتجاوز حظر الإعلانات
          fetch('/api/integrations/meta-capi/track', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                  eventName: 'ViewContent',
                  eventId: eventId,
                  eventUrl: window.location.href,
                  customData: {
                      currency: 'IQD',
                      value: Number(price),
                      content_type: 'product',
                      content_ids: [combinedId]
                  }
              }) // ✅ fbc و fbp يتم إرسالها تلقائياً مع الطلب من الخادم
          }).catch(err => console.error('CAPI ViewContent Error:', err));
          
      }
  }, [product]);

  // جلب التوصيات المحددة يدوياً من لوحة الإدارة (بدون تخزين كامل المتجر في الذاكرة)
  useEffect(() => {
    const fetchRelatedProducts = async () => {
        if (!product || !product.settings?.related_products || product.settings.related_products.length === 0) {
            setSmartRecommendations([]);
            return;
        }
        
        // استخراج معرفات المنتجات المحددة يدوياً من الإعدادات حصراً
        const manualRelatedIds = (product.settings?.related_products || []).map(String);
        
        try {
            const response = await fetch('/api/products');
            if (response.ok) {
                const data = await response.json();
                const productsList = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
                
                const manualMatchPool = productsList.filter(p => 
                    String(p.id) !== String(product.id) && manualRelatedIds.includes(String(p.id))
                );
                setSmartRecommendations(manualMatchPool);
            }
        } catch (err) {
            console.error("Failed to fetch related products:", err);
        }
    };
    fetchRelatedProducts();
  }, [product]);

  // استخراج الخيارات المتاحة
  const variants = [...(product?.variants || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  
  // استخراج الخصائص المتاحة من المتغيرات (مثل: اللون، المقاس)
  const availableProperties = [];
  if (variants.length > 0) {
      const propsMap = new Map();
      variants.forEach(v => {
          if (v.attributes) {
              v.attributes.forEach(attr => {
                  if (!propsMap.has(attr.property_name)) {
                      propsMap.set(attr.property_name, {
                          id: attr.property_id,
                          name: attr.property_name,
                          name_en: attr.property_name_en,
                          name_ku: attr.property_name_ku,
                          type: attr.property_type,
                          values: new Map()
                      });
                  }
                  const prop = propsMap.get(attr.property_name);
                  if (!prop.values.has(attr.value)) {
                      prop.values.set(attr.value, {
                          value: attr.value,
                          value_en: attr.value_en,
                          value_ku: attr.value_ku,
                          display_value: attr.display_value
                      });
                  }
              });
          }
      });
      propsMap.forEach(prop => {
          let valuesArray = Array.from(prop.values.values());
          if (product?.settings?.attributes_order && product.settings.attributes_order[prop.name]) {
              const orderArr = product.settings.attributes_order[prop.name];
              valuesArray.sort((a, b) => {
                  const indexA = orderArr.indexOf(a.value);
                  const indexB = orderArr.indexOf(b.value);
                  const posA = indexA !== -1 ? indexA : 999;
                  const posB = indexB !== -1 ? indexB : 999;
                  return posA - posB;
              });
          }
          availableProperties.push({ ...prop, values: valuesArray });
      });
  }

  // فصل السمات القابلة للاختيار عن السمات الثابتة (مثل الخامة) لكي لا تظهر كأزرار
  const infoProperties = availableProperties.filter(p => p.name === 'الخامة' || p.name === 'المادة' || p.name === 'نوع القماش');
  const selectableProperties = availableProperties.filter(p => p.name !== 'الخامة' && p.name !== 'المادة' && p.name !== 'نوع القماش');

  // العثور على المتغير المحدد
  const currentVariant = variants.find(v => {
      if (selectableProperties.length === 0) return true; // إذا لم تكن هناك خصائص، نعتبره مطابقاً
      return selectableProperties.every(p => {
           const selectedVal = selectedAttributes[p.name];
           return v.attributes.some(attr => attr.property_name === p.name && attr.value === selectedVal);
      });
  });

    // دالة للتحقق من توفر الخيار بناءً على الخيارات الأخرى المحددة والمخزون
    const isOptionAvailable = (propName, valValue) => {
        if (!variants || variants.length === 0) return false;
        
        return variants.some(v => {
            // يجب أن يكون هناك مخزون متوفر لهذا المتغير
            if (v.stock_quantity <= 0) return false;
            
            // يجب أن يحتوي المتغير على هذه القيمة المحددة
            const hasTargetAttr = v.attributes && v.attributes.some(a => a.property_name === propName && a.value === valValue);
            if (!hasTargetAttr) return false;

            // يجب أن يتطابق المتغير مع باقي الخيارات المحددة حالياً (عدا الخيار الذي نقوم بفحصه)
            for (const [key, selectedVal] of Object.entries(selectedAttributes)) {
                if (key === propName) continue; // تخطي الخاصية الحالية
                if (!selectedVal) continue; // تخطي إذا لم يتم تحديد قيمة
                
                const matchesSelected = v.attributes && v.attributes.some(a => a.property_name === key && a.value === selectedVal);
                if (!matchesSelected) return false;
            }
            return true;
        });
    };

  const isOutOfStock = currentVariant && currentVariant.stock_quantity <= 0;

  // رابط المنتج الرسمي للمشاركة ومحركات البحث
  const shareLink = product ? `https://kida-iq.app/product/${product.slug || product.id}` : '';
  const shareText = encodeURIComponent(`شوفي هذا الفستان الروعة من كيدا شوب: ${shareLink}`);

  // تغيير الصورة تلقائياً عند اختيار متغير له صورة
  useEffect(() => {
      if (currentVariant && currentVariant.image_url) {
          setSelectedImageIndex(0);
      }
  }, [currentVariant]);

  // حساب السعر الحالي للمنتج لاستخدامه في البيانات المنظمة (Schema) والـ Meta Tags
  const currentPrice = currentVariant && currentVariant.sale_price > 0 && currentVariant.sale_price < currentVariant.selling_price 
      ? currentVariant.sale_price 
      : (currentVariant?.selling_price || product?.variants?.[0]?.selling_price || 0);
      
  const localizedProductName = product ? (getLocalizedField(product, 'name') || product.name) : '';
  const localizedProductDesc = product ? (getLocalizedField(product, 'description') || product.description) : '';
  const localizedSeoTitle = product ? (getLocalizedField(product, 'seo_title') || product.seo_title) : '';
  const localizedSeoDesc = product ? (getLocalizedField(product, 'seo_description') || product.seo_description) : '';

  // إضافة البيانات المنظمة (Schema Markup / JSON-LD) لمحركات البحث
  useEffect(() => {
      if (product) {
          // مسح المخطط القديم إن وجد لمنع التكرار
          let existingSchema = document.querySelector('#product-schema');
          if (existingSchema) {
              existingSchema.remove();
          }

          // تحويل الروابط إلى روابط مطلقة (Absolute URLs) لتوافق أفضل مع محركات البحث
          const absoluteImages = [product.image_url, ...(product.images || [])]
              .filter(Boolean)
              .map(img => img.startsWith('http') ? img : `https://kida-iq.app${img.startsWith('/') ? '' : '/'}${img}`);

          const productSchema = {
              "@context": "https://schema.org/",
              "@type": "Product",
              "name": localizedProductName,
                  "image": absoluteImages,
              "description": localizedSeoDesc || (localizedProductDesc ? localizedProductDesc.replace(/<[^>]*>?/gm, '').substring(0, 160) : localizedProductName),
              "sku": currentVariant?.sku || String(product.id),
              "mpn": currentVariant?.sku || String(product.id),
                  "category": Array.isArray(product.category) ? product.category.join(', ') : product.category,
                  "url": shareLink,
              "brand": {
                  "@type": "Brand",
                  "name": product.brand || t('store_name', 'متجر كيدا شوب')
              },
              "offers": {
                  "@type": "Offer",
                  "url": shareLink,
                  "priceCurrency": "IQD",
                  "price": currentPrice,
                      "priceValidUntil": new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
                  "availability": isOutOfStock ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
                      "itemCondition": "https://schema.org/NewCondition",
                      "seller": {
                          "@type": "Organization",
                          "name": t('store_name', 'متجر كيدا شوب')
                      }
              }
          };

          // إضافة التقييمات (النجوم) لظهورها في بحث جوجل إذا كان للمنتج تقييمات
          const reviewsCount = product.reviews_count || (product.reviews ? product.reviews.length : 0);
          if (reviewsCount > 0) {
              productSchema.aggregateRating = {
                  "@type": "AggregateRating",
                  "ratingValue": product.average_rating || 5,
                  "reviewCount": reviewsCount
              };
          }

          // إعداد BreadcrumbList Schema (مسار التنقل الهرمي)
          const breadcrumbSchema = {
              "@context": "https://schema.org/",
              "@type": "BreadcrumbList",
              "itemListElement": [
                  {
                      "@type": "ListItem",
                      "position": 1,
                      "name": t('nav.home', 'الرئيسية'),
                      "item": "https://kida-iq.app/"
                  }
              ]
          };

          let position = 2;
          const mainCategory = Array.isArray(product.category) ? product.category[0] : product.category;
          if (mainCategory) {
              breadcrumbSchema.itemListElement.push({
                  "@type": "ListItem",
                  "position": position++,
                  "name": mainCategory,
                  "item": `https://kida-iq.app/category/${encodeURIComponent(mainCategory)}`
              });
          }

          breadcrumbSchema.itemListElement.push({
              "@type": "ListItem",
              "position": position,
              "name": localizedProductName,
              "item": shareLink
          });

          // دمج المخططين معاً
          const schemaData = [productSchema, breadcrumbSchema];

          const script = document.createElement('script');
          script.id = 'product-schema';
          script.type = 'application/ld+json';
          script.textContent = JSON.stringify(schemaData).replace(/</g, '\\u003c');
          document.head.appendChild(script);

          return () => {
              if (script.parentNode) {
                  script.parentNode.removeChild(script);
              }
          };
      }
  }, [product, currentVariant, isOutOfStock]);

  // تجهيز مصفوفة الصور
  const allImages = useMemo(() => {
      const imgs = new Set();
      const addImg = (img) => {
          if (!img) return;
          if (typeof img === 'string') {
              if (img !== '[null]' && img.trim() !== '') imgs.add(img.trim());
          } else if (typeof img === 'object') {
              if (img.image_url) imgs.add(img.image_url.trim());
              else if (img.url) imgs.add(img.url.trim());
              else if (img.image) imgs.add(img.image.trim());
              else if (img.src) imgs.add(img.src.trim());
          }
      };

      const processImagesField = (source) => {
          if (!source) return;
          if (Array.isArray(source)) {
              source.forEach(addImg);
          } else if (typeof source === 'string') {
              try {
                  const parsed = JSON.parse(source);
                  if (Array.isArray(parsed)) parsed.forEach(addImg);
                  else addImg(source);
              } catch(e) {
                  source.split(',').forEach(addImg);
              }
          } else {
              addImg(source);
          }
      };

      addImg(product?.image_url);
      processImagesField(product?.images);
      processImagesField(product?.gallery);

      if (Array.isArray(product?.variants)) {
          product.variants.forEach(v => {
              addImg(v.image_url);
              processImagesField(v.images);
              processImagesField(v.gallery);
          });
      }
      return Array.from(imgs);
  }, [product]);

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <div className="container error">Error: {error}</div>;
  }

  if (!product) {
    return <div className="container">Product not found.</div>;
  }

  const handleAddToCart = () => {
      if (currentVariant && !isOutOfStock) {
          addToCart(product, currentVariant); // ✅ إرسال الحدث (مع event_id)
          toast.success(
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', direction: i18n.language === 'en' ? 'ltr' : 'rtl' }}>
              <img src={sanitizeUrl(currentVariant.image_url || product.image_url)} alt={product.name} style={{ width: '45px', height: '45px', borderRadius: '8px', objectFit: 'cover' }} />
              <div style={{ fontSize: '0.9rem' }}>
                <strong>{localizedProductName}</strong>
                <div>{t('store.added_to_cart_success', 'تمت الإضافة للسلة بنجاح 🛒')}</div>
              </div>
            </div>
          );
          setIsAdded(true);
          setTimeout(() => setIsAdded(false), 2000);
      }
  };

  const handleBuyNow = () => {
      if (currentVariant && !isOutOfStock) {
          addToCart(product, currentVariant); // ✅ إرسال الحدث عند الشراء الفوري أيضاً
          navigate('/checkout');
      }
  };

  const handleQuickAdd = (e, productToAdd) => {
      e.preventDefault();
      if (productToAdd.variants && productToAdd.variants.length > 0) { // ✅ إرسال الحدث للإضافة السريعة
          if (productToAdd.variants.length === 1) {
              const localizedAddName = getLocalizedField(productToAdd, 'name') || productToAdd.name;
              addToCart(productToAdd, productToAdd.variants[0]);
              toast.success(
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', direction: i18n.language === 'en' ? 'ltr' : 'rtl' }}>
                      <img src={sanitizeUrl(productToAdd.image_url)} alt={localizedAddName} style={{ width: '45px', height: '45px', borderRadius: '8px', objectFit: 'cover' }} />
                      <div style={{ fontSize: '0.9rem' }}>
                          <strong>{localizedAddName}</strong>
                        <div>{t('store.added_to_cart_success', 'تمت الإضافة للسلة بنجاح 🛒')}</div>
                      </div>
                  </div>
              );
              setAddedRelatedId(productToAdd.id);
              setTimeout(() => setAddedRelatedId(null), 2000);
          } else {
              navigate(`/product/${productToAdd.slug || productToAdd.id}`);
          }
      }
  };

  let galleryImages = [...allImages];
  // إذا كان المتغير المختار له صورة، ضعها في البداية
  if (currentVariant && currentVariant.image_url) {
      galleryImages = [currentVariant.image_url, ...galleryImages.filter(img => img !== currentVariant.image_url)];
  }

  // إضافة صورة افتراضية إذا لم توجد صور
  if (galleryImages.length === 0) {
      galleryImages.push('https://placehold.co/600x800?text=No+Image');
  }

  // دوال التحكم في Lightbox
  const openLightbox = (index) => {
      setCurrentImageIndex(index);
      setIsLightboxOpen(true);
  };

  const closeLightbox = () => {
      setIsLightboxOpen(false);
  };

  const nextImage = (e) => {
      e.stopPropagation();
      setCurrentImageIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const prevImage = (e) => {
      e.stopPropagation();
      setCurrentImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  const copyLink = () => {
      navigator.clipboard.writeText(shareLink).then(() => {
          toast.info('تم نسخ رابط المنتج 🔗', { position: "top-center" });
      }).catch(err => {
          console.error('فشل نسخ الرابط:', err);
          toast.error('فشل نسخ الرابط');
      });
  };

  // دالة المشاركة الذكية (Native Share للموبايل)
  const handleNativeShare = async () => {
      if (window.Capacitor?.isNativePlatform()) {
          await Share.share({
              title: localizedProductName,
                  text: `شوفي هذا الفستان الروعة من كيدا شوب: ${shareLink}`,
                  url: shareLink,
              dialogTitle: 'شاركي الأناقة مع صديقاتك ✨',
          }).catch(() => {});
      } else if (navigator.share) {
          // دعم المشاركة لمتصفحات الويب الحديثة
              navigator.share({ title: localizedProductName, text: `شوفي هذا الفستان الروعة من كيدا شوب: ${shareLink}`, url: shareLink }).catch(() => {});
      } else {
          copyLink();
      }
  };

  // دوال التعامل مع السحب (Swipe) في الموبايل
  const minSwipeDistance = 50; // الحد الأدنى للمسافة لاعتبارها سحبة

  const onTouchStart = (e) => {
      setTouchEnd(null);
      setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => {
      setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEndEvent = () => {
      if (!touchStart || !touchEnd) return;
      const distance = touchStart - touchEnd;
      
      if (distance > minSwipeDistance) setSelectedImageIndex((prev) => (prev + 1) % galleryImages.length); // سحب لليسار
      if (distance < -minSwipeDistance) setSelectedImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length); // سحب لليمين
  };

    // تنسيق رقم الواتساب للصيغة الدولية ليفتح التطبيق بنجاح (إزالة علامة الزائد أو الأصفار وإضافة 964)
    const formattedWhatsapp = whatsappNumber ? whatsappNumber.toString().replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^0/, '964') : '';

  return (
    <LazyMotion features={domAnimation}>
    <m.div 
        className="container product-detail-page boutique-theme"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -40 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
    >
      {product && (
        <Helmet>
            <title>{localizedSeoTitle || `${localizedProductName} | ${t('store_name', 'متجر كيدا شوب')}`}</title>
            <meta name="description" content={localizedSeoDesc || (localizedProductDesc ? localizedProductDesc.replace(/<[^>]*>?/gm, '').substring(0, 160) : '')} />
            <meta property="og:type" content="product" />
            <meta property="og:title" content={localizedSeoTitle || `${localizedProductName} | ${t('store_name', 'متجر كيدا شوب')}`} />
            <meta property="og:description" content={localizedSeoDesc || (localizedProductDesc ? localizedProductDesc.replace(/<[^>]*>?/gm, '').substring(0, 160) : '')} />
            <meta property="og:image" content={product.image_url} />
            <meta property="og:url" content={shareLink} />
            <link rel="canonical" href={`https://www.kida-iq.app/product/${product.slug || product.id}`} />
            
            {/* علامات ميتا (Open Graph) الخاصة بكتالوج فيسبوك لمطابقة البيكسل */}
            <meta property="product:brand" content={product.brand || "متجر كيدا شوب"} />
            <meta property="product:availability" content={isOutOfStock ? "out of stock" : "in stock"} />
            <meta property="product:price:amount" content={currentPrice} />
            <meta property="product:price:currency" content="IQD" />
            <meta property="product:retailer_item_id" content={String(product.id)} />
            <meta property="product:condition" content="new" />
        </Helmet>
      )}

      {/* حقن زر العودة في شريط القائمة العلوي باستخدام Portal */}
      {navContainer && createPortal(
          <button 
              className="header-back-btn" 
              onClick={() => navigate(-1)}
              title="رجوع للخلف"
          >
              <FontAwesomeIcon icon={faChevronRight} />
          </button>,
          navContainer
      )}
      <Link to="/" className="back-button"><FontAwesomeIcon icon={faChevronRight} /> <span>{t('store.back_to_products', 'العودة إلى قائمة المنتجات')}</span></Link>
      
      <div className="detail-grid">
          {/* معرض الصور المخصص */}
          <div className="custom-product-gallery">
                  <div 
                      className="main-image-wrapper" 
                      onClick={() => openLightbox(selectedImageIndex)}
                      onTouchStart={onTouchStart}
                      onTouchMove={onTouchMove}
                      onTouchEnd={onTouchEndEvent}
                  >
                      {/* شارة التخفيض أو جديد */}
                      {product && product.variants && product.variants.some(v => v.sale_price > 0 && v.sale_price < v.selling_price) ? (
                          <div className="sale-ribbon">{t('store.sale', 'تخفيض')}</div>
                      ) : product && isProductNew(product) && (
                          <div className="new-badge">{t('store.new', 'جديد ✨')}</div>
                      )}

                      {/* زر المفضلة كأيقونة عائمة فوق الصورة */}
                      <button 
                          className={`wishlist-btn-overlay ${product && isInWishlist(product.id) ? 'active' : ''}`}
                          onClick={(e) => {
                              e.stopPropagation(); // منع تكبير الصورة عند الضغط على القلب
                              if (product) toggleWishlist(product.id);
                          }}
                        title={product && isInWishlist(product.id) ? t('store.remove_from_wishlist', 'إزالة من المفضلة') : t('store.add_to_wishlist', 'إضافة للمفضلة')}
                      >
                          <FontAwesomeIcon icon={faHeart} />
                      </button>
                      <img src={sanitizeUrl(galleryImages[selectedImageIndex])} alt={localizedProductName} className="main-product-img" loading="eager" fetchpriority="high" decoding="async" width="600" height="800" />
                      <div className="zoom-hint"><FontAwesomeIcon icon={faExpand} /></div>
                  </div>
                  <div className="thumbnails-strip">
                      {galleryImages.map((img, idx) => (
                          <div 
                              key={idx} 
                              className={`thumb-item ${idx === selectedImageIndex ? 'active' : ''}`}
                              onClick={() => setSelectedImageIndex(idx)}
                          >
                              <img src={sanitizeUrl(img)} alt={`صورة مصغرة للمنتج ${localizedProductName} رقم ${idx + 1}`} loading="lazy" decoding="async" width="100" height="100" />
                          </div>
                      ))}
                  </div>
          </div>

          <div className="detail-info">
              <h3 className="main-product-title" style={{ marginBottom: '20px' }}>{localizedProductName}</h3>

              {/* السعر أسفل العنوان مباشرة */}
              {product?.settings?.show_price !== false && (currentVariant || variants[0]) && (() => {
                  const variantToShow = currentVariant || variants[0];
                  return (
                      <div className="price-tag" style={{ marginTop: '0', marginBottom: '15px' }}>
                          {variantToShow?.sale_price > 0 && variantToShow?.sale_price < variantToShow?.selling_price ? (
                              <>
                                  <div className="price-current-wrapper">
                                      <span className="price-current">{variantToShow?.sale_price.toLocaleString()} <small>{t('cart.iqd', 'د.ع')}</small></span>
                                      {isFreeShipping(product) && (
                                          <span className="free-shipping-badge detail-page-badge">
                                              <FontAwesomeIcon icon={faTruckFast} /> {t('cart.free_shipping_badge', 'توصيل مجاني')}
                                          </span>
                                      )}
                                  </div>
                                  <div className="price-old-wrapper">
                                      <span className="price-old">{variantToShow?.selling_price.toLocaleString()} {t('cart.iqd', 'د.ع')}</span>
                                      <span className="boutique-discount-badge">{t('store.discount', 'خصم')} {Math.round(((variantToShow?.selling_price - variantToShow?.sale_price) / variantToShow?.selling_price) * 100)}%</span>
                                  </div>
                              </>
                          ) : (
                                  <div className="price-current-wrapper">
                                      <span className="price-current">{variantToShow?.selling_price.toLocaleString()} <small>{t('cart.iqd', 'د.ع')}</small></span>
                                      {isFreeShipping(product) && (
                                          <span className="free-shipping-badge detail-page-badge">
                                              <FontAwesomeIcon icon={faTruckFast} /> {t('cart.free_shipping_badge', 'توصيل مجاني')}
                                          </span>
                                      )}
                                  </div>
                          )}
                      </div>
                  );
              })()}

              <div className="product-description" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(decodeHTML(localizedProductDesc || ''), { FORBID_TAGS: ['style', 'script', 'iframe', 'object'] }) }} />

              {/* جدول المواصفات */}
              {product?.settings?.specifications && product.settings.specifications.length > 0 && (
                  <div className="product-specifications" style={{ marginTop: '20px', marginBottom: '20px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'var(--bg-card)' }}>
                          <tbody>
                              {product.settings.specifications.map((spec, index) => (
                                  <tr key={index} style={{ borderBottom: index === product.settings.specifications.length - 1 ? 'none' : '1px solid var(--border-color)' }}>
                                      <th style={{ padding: '12px 15px', textAlign: 'right', backgroundColor: 'rgba(229, 142, 79, 0.1)', width: '35%', color: 'var(--primary-color)', fontWeight: 'bold', borderLeft: '1px solid var(--border-color)' }}>{spec.key}</th>
                                      <td style={{ padding: '12px 15px', textAlign: 'right', color: 'var(--text-main)' }}>{spec.value}</td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              )}

              {/* عرض السمات الثابتة (مثل الخامة) كمعلومات تحت الوصف */}
              {infoProperties.length > 0 && (
                  <div className="product-info-properties boutique-card">
                      <h4 style={{marginTop: 0, marginBottom: '10px', color: 'var(--primary-color)', fontSize: '1rem'}}><FontAwesomeIcon icon={faGem} /> {t('store.item_details', 'تفاصيل القطعة:')}</h4>
                      {infoProperties.map(prop => (
                          <div key={prop.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '5px', justifyContent: 'flex-start' }}>
                              <strong style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>{getLocalizedField(prop, 'name') || prop.name}:</strong>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                  {prop.values.map((val, idx) => (
                                      <span key={idx} className="boutique-static-badge">
                                          {getLocalizedField(val, 'value') || val.value}
                                      </span>
                                  ))}
                              </div>
                          </div>
                      ))}
                  </div>
              )}

              <div className="product-meta-header" style={{marginBottom: '20px'}}>
                  {product.brand && <span className="boutique-brand-badge">{product.brand}</span>}
                  {product.vendor_page_name && (
                      <span className="boutique-vendor-badge" style={{ backgroundColor: 'rgba(155, 89, 182, 0.1)', color: '#9b59b6', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 'bold', border: '1px solid rgba(155, 89, 182, 0.3)', marginInlineStart: '10px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <FontAwesomeIcon icon={faStore} /> {product.vendor_page_name}
                      </span>
                  )}
              </div>

              <div className="selection-area">
                  {selectableProperties.map(prop => (
                      <div key={prop.id} className="property-selector">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                              <h4 style={{ margin: 0 }}>{getLocalizedField(prop, 'name') || prop.name}:</h4>
                              {/* إظهار زر دليل المقاسات للخصائص المتعلقة بالقياس */}
                              {(prop.name.includes('قاس') || prop.name.includes('عمر') || prop.name.includes('حجم') || prop.name.toLowerCase().includes('size')) && (
                                  <button 
                                      className="size-chart-btn"
                                      onClick={() => setIsSizeChartOpen(true)}
                                  >
                                      <FontAwesomeIcon icon={faRulerCombined} /> {t('store.size_chart', 'دليل المقاسات')}
                                  </button>
                              )}
                          </div>
                          <div className="options-grid">
                            {prop.values.map(val => {
                                const isSelected = selectedAttributes[prop.name] === val.value;
                                const isAvailable = isOptionAvailable(prop.name, val.value);

                                return (
                                    <button 
                                        key={val.value}
                                        className={`option-btn ${isSelected ? 'selected' : ''} ${prop.type === 'color' ? 'color-option' : ''} ${!isAvailable && !isSelected ? 'unavailable' : ''}`}
                                        style={prop.type === 'color' ? { backgroundColor: val.display_value } : {}}
                                        onClick={() => {
                                            if (!isAvailable && !isSelected) return;
                                            setSelectedAttributes(prev => {
                                                // إذا كان الخيار محدداً بالفعل، قم بإلغاء تحديده
                                                if (prev[prop.name] === val.value) {
                                                    const next = { ...prev };
                                                    delete next[prop.name];
                                                    return next;
                                                }
                                                // غير ذلك، حدده
                                                return { ...prev, [prop.name]: val.value };
                                            });
                                        }}
                                        disabled={!isAvailable && !isSelected}
                                        title={!isAvailable && !isSelected ? t('store.unavailable_specs', 'غير متوفر بهذه المواصفات') : (getLocalizedField(val, 'value') || val.value)}
                                    >
                                        {prop.type !== 'color' && (getLocalizedField(val, 'value') || val.value)}
                                    </button>
                                );
                            })}
                          </div>
                      </div>
                  ))}
              </div>

              {showGlobalStockDetail && product?.settings?.hide_stock !== true && product?.settings?.hide_stock !== 'true' && currentVariant && !isOutOfStock && (
                  <div style={{ fontSize: '0.95rem', color: '#27ae60', marginBottom: '15px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FontAwesomeIcon icon={faCheckCircle} /> {stockDetailText}: {currentVariant.stock_quantity}
                  </div>
              )}

              {product?.settings?.show_price !== false ? (
                    <div className="action-buttons boutique-floating-dock">
                      <div className="dock-actions" style={{ width: '100%' }}>
                          <button 
                              className={`boutique-btn outline ${isAdded ? 'added' : ''}`}
                              disabled={!currentVariant || isOutOfStock || isAdded}
                              onClick={handleAddToCart}
                          >
                          {!currentVariant ? (
                              t('store.select_options', 'اختر الخيارات')
                          ) : isOutOfStock ? (
                              <><FontAwesomeIcon icon={faBan} /> {t('store.out_of_stock')}</>
                          ) : isAdded ? (
                              <><FontAwesomeIcon icon={faCheckCircle} /> {t('store.added', 'تمت الإضافة')}</>
                          ) : (
                              <><FontAwesomeIcon icon={faShoppingBag} /> {t('store.add_to_cart')}</>
                          )}
                          </button>
                          <button 
                              className="boutique-btn filled"
                              disabled={!currentVariant || isOutOfStock}
                              onClick={handleBuyNow}
                          >
                              <FontAwesomeIcon icon={faBolt} /> {t('store.buy_now')}
                          </button>
                      </div>
                    </div>
              ) : (
                  <button className="boutique-btn outline contact-us-btn" style={{marginTop: '20px'}}>{t('store.contact_for_price', 'تواصل معنا للسعر')}</button>
              )}

              {/* قسم المشاركة */}
              <div className="share-section boutique-share">
                  <h4 style={{fontSize: '0.9rem'}}>{t('store.share_elegance', 'شاركي الأناقة مع صديقاتك ✨')}</h4>
                  <div className="boutique-share-buttons">
                      <a 
                          href={sanitizeUrl(`https://wa.me/${formattedWhatsapp}?text=${encodeURIComponent(`${t('store.whatsapp_inquiry', 'مرحباً، أستفسر عن هذا المنتج:')}\n*${localizedProductName}*\n\n${t('store.product_link', 'رابط المنتج:')}\n${shareLink}`)}`)} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="share-btn whatsapp"                          
                          title={t('footer.contact_us', 'تواصل معنا')}
                      >
                          <FontAwesomeIcon icon={faWhatsapp} />
                      </a>
                      <a 
                          href={sanitizeUrl(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareLink)}`)}
                          target="_blank" rel="noopener noreferrer"
                          className="share-btn facebook"
                        title={t('footer.facebook', 'فيسبوك')}
                      >
                          <FontAwesomeIcon icon={faFacebookF} />
                      </a>
                      <a 
                          href="https://www.instagram.com/" 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="share-btn instagram"
                        title={t('footer.instagram', 'إنستغرام')}
                      >
                          <FontAwesomeIcon icon={faInstagram} />
                      </a>
                      {/* الأيقونة الرمادية (نسخ الرابط) */}
                      <div 
                          className="share-btn copy-link"
                          onClick={copyLink}
                      >
                          <FontAwesomeIcon icon={faLink} />
                      </div>
                  </div>
              </div>
          </div>
      </div>

      {/* ======================================================= */}
      {/* ✅  إضافة قسم التقييمات والمراجعات هنا */}
      {/* ======================================================= */}
      {product && product.settings?.allow_reviews && (
        <div id="reviews-section">
            <ProductReviews productId={product.id} productName={product.name} allowReviews={product.settings.allow_reviews} />
        </div>
      )}

      {/* قسم المنتجات التي شاهدتها مؤخراً */}
      {recentlyViewed.length > 0 && (
          <div className="related-products-section boutique-related"
              onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-5px)';
                  e.currentTarget.style.boxShadow = '0 15px 50px rgba(52, 152, 219, 0.15)';
              }}
              onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 10px 40px rgba(52, 152, 219, 0.08)';
              }}
              style={{ 
                  marginBottom: '30px',
                  marginTop: '40px',
                  backgroundColor: 'var(--bg-card)',
                  padding: '20px 10px',
                  borderRadius: '24px',
                  boxShadow: '0 10px 40px rgba(52, 152, 219, 0.08)',
                  border: '1px solid rgba(52, 152, 219, 0.15)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.3s ease',
                  transform: 'translateY(0)'
              }}>
              {/* خلفية زينة خفيفة للقسم بلون أزرق */}
              <div style={{ position: 'absolute', top: '-50px', left: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(52,152,219,0.15) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%', zIndex: 0 }}></div>

              <h2 style={{ position: 'relative', zIndex: 1, color: 'var(--text-main)', marginBottom: '15px', padding: '0 10px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.5rem' }}>
                  <div style={{ width: '40px', height: '40px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
                      <FontAwesomeIcon icon={faEye} />
                  </div>
                  {t('store.recently_viewed', 'منتجات شاهدتها مؤخراً 👀')}
              </h2>
              <div className="product-list" style={{ position: 'relative', zIndex: 1, display: 'block', padding: '0', backgroundColor: 'transparent', border: 'none', boxShadow: 'none', margin: 0 }}>
                  <div className="horizontal-scroll-wrapper">
                  {recentlyViewed.map(item => (
                      <Link to={`/product/${item.slug || item.id}`} key={item.id} className="product-card-link product-card boutique-mini-card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', border: '1px solid var(--border-color)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.04)' }}>
                              <div className="product-image-container" style={{ position: 'relative', padding: '5px', backgroundColor: 'transparent' }}>
                                  <img 
                                      src={sanitizeUrl(item.image_url) || 'https://placehold.co/150x200?text=No+Image'} 
                                      alt={getLocalizedField(item, 'name') || item.name} 
                                      className="product-image" 
                                      loading="lazy" 
                                      width="150" 
                                      height="200" 
                                      style={{ borderRadius: '12px', border: '1px solid var(--border-color)' }}
                                  />
                                  <button 
                                      className={`image-cart-icon ${addedRelatedId === item.id ? 'added' : ''}`}
                                      onClick={(e) => handleQuickAdd(e, item)}
                                      title={t('store.add_to_cart', 'إضافة للسلة')}
                                      style={{ bottom: '15px', right: '15px' }}
                                  >
                                      <FontAwesomeIcon icon={faShoppingBag} />
                                  </button>
                              </div>
                              <div className="product-info" style={{ padding: '10px 15px', alignItems: 'flex-start', textAlign: i18n.language === 'en' ? 'left' : 'right' }}>
                                  <h3 className="product-title" style={{ margin: '0 0 5px 0', fontSize: '0.9rem', color: 'var(--text-main)', width: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      {getLocalizedField(item, 'name') || item.name}
                                  </h3>
                                  {item.price && (
                                      <span style={{ fontSize: '0.9rem', color: 'var(--primary-color)', fontWeight: 'bold' }}>
                                          {Number(item.price).toLocaleString()} {t('cart.iqd', 'د.ع')}
                                      </span>
                                  )}
                              </div>
                      </Link>
                  ))}
                  </div>
              </div>
          </div>
      )}

      {/* قسم المنتجات المرتبطة */}
      {smartRecommendations.length > 0 && (
      <div className="related-products-section boutique-related"
          onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-5px)';
              e.currentTarget.style.boxShadow = '0 15px 50px rgba(232, 67, 147, 0.15)';
          }}
          onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 10px 40px rgba(232, 67, 147, 0.08)';
          }}
          style={{ 
              marginBottom: '30px',
              marginTop: '40px',
              backgroundColor: 'var(--bg-card)',
              padding: '20px 10px',
              borderRadius: '24px',
              boxShadow: '0 10px 40px rgba(232, 67, 147, 0.08)',
              border: '1px solid rgba(232, 67, 147, 0.15)',
              position: 'relative',
              overflow: 'hidden',
              transition: 'all 0.3s ease',
              transform: 'translateY(0)'
          }}>
          {/* خلفية زينة خفيفة للقسم */}
          <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(232,67,147,0.15) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%', zIndex: 0 }}></div>

          <h2 style={{ position: 'relative', zIndex: 1, color: 'var(--text-main)', marginBottom: '15px', padding: '0 10px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.5rem' }}>
              <div style={{ width: '40px', height: '40px', backgroundColor: 'rgba(232, 67, 147, 0.1)', color: '#e84393', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
                  <FontAwesomeIcon icon={faGem} />
              </div>
              {t('store.complete_your_look', 'أكملي أناقة طفلتك 🎀')}
          </h2>
          <div className="product-list" style={{ position: 'relative', zIndex: 1, display: 'block', padding: '0', backgroundColor: 'transparent', border: 'none', boxShadow: 'none', margin: 0 }}>
              <AnimatePresence mode="wait">
                  {smartRecommendations.length > 0 ? (
                      <m.div 
                          key={smartRecommendations.map(r => r.id).join('-')}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -20 }}
                          transition={{ duration: 0.4 }}
                          className="horizontal-scroll-wrapper"
                      >
                          {smartRecommendations.map(related => (
                              <Link to={`/product/${related.slug || related.id}`} key={related.id} className="product-card-link product-card boutique-mini-card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column' }}>
                                      <div className="product-image-container" style={{ position: 'relative' }}>
                                    {isAccessory(related) && <div className="badge" style={{position: 'absolute', top: '45px', right: '10px', backgroundColor: '#27ae60', zIndex: 5, fontSize: '0.7rem'}}>{t('store.complete_elegance_badge', 'أكملي الأناقة ✨')}</div>}
                                          <img src={sanitizeUrl(related.image_url) || 'https://placehold.co/150x200'} alt={getLocalizedField(related, 'name') || related.name} className="product-image" loading="lazy" width="150" height="200" />
                                          <button 
                                              className={`image-cart-icon ${addedRelatedId === related.id ? 'added' : ''}`}
                                              onClick={(e) => handleQuickAdd(e, related)}
                                            title={related.variants && related.variants.length === 1 ? t('store.quick_add_cart', 'إضافة سريعة للسلة') : t('store.view_options', 'عرض الخيارات')}
                                          >
                                              <FontAwesomeIcon icon={faShoppingBag} />
                                          </button>
                                      </div>
                                      <div className="product-info">
                                          <h3 className="product-title">{getLocalizedField(related, 'name') || related.name}</h3>
                                          {related.variants && related.variants.length > 0 && (
                                              <span style={{ fontSize: '0.85rem', color: 'var(--primary-color)', fontWeight: 'bold' }}>
                                                  {Math.min(...related.variants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price)).toLocaleString()} {t('cart.iqd', 'د.ع')}
                                              </span>
                                          )}
                                      </div>
                              </Link>
                          ))}
                      </m.div>
              ) : (
                  <m.p 
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                  >
                      {t('store.no_similar_products', 'لا توجد منتجات مشابهة حالياً.')}
                  </m.p>
              )}
              </AnimatePresence>
          </div>
      </div>
      )}

      {/* نافذة تكبير الصورة (Lightbox Overlay) */}
      {isLightboxOpen && (
        <div className="lightbox-overlay" onClick={closeLightbox}>
            <span className="lightbox-close" onClick={closeLightbox}>&times;</span>
            <button className="lightbox-prev" onClick={prevImage}>&#10094;</button>
            <img src={sanitizeUrl(galleryImages[currentImageIndex])} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="Zoomed" />
            <button className="lightbox-next" onClick={nextImage}>&#10095;</button>
        </div>
      )}

      {/* نافذة دليل المقاسات المنبثقة */}
      <KidaModal
          isOpen={isSizeChartOpen}
          onClose={() => setIsSizeChartOpen(false)}
              title={t('store.size_chart', 'دليل المقاسات')}
          icon={faRulerCombined}
          maxWidth="600px"
      >
                {product?.settings?.size_chart && product.settings.size_chart.filter(row => !row.is_hidden).length > 0 ? (
                    <div style={{ width: '100%', paddingBottom: '5px' }}>
                    <table className="size-chart-table" style={{ width: '100%' }}>
                        <thead>
                            <tr>
                                    <th>{t('store.size_age', 'العمر / المقاس')}</th>
                                    <th>{t('store.chest_cm', 'محيط الصدر (سم)')}</th>
                                    <th>{t('store.waist_cm', 'محيط الخصر (سم)')}</th>
                                    <th>{t('store.length_cm', 'الطول (سم)')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {product.settings.size_chart.filter(row => !row.is_hidden).map((row, idx) => (
                                <tr key={idx}>
                                    <td>{row.size}</td>
                                    <td>{row.chest}</td>
                                    <td>{row.waist || '-'}</td>
                                    <td>{row.length}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                            </div>
                ) : (
                    <div style={{ textAlign: 'center', padding: '20px', color: '#666' }}>
                            {t('store.no_size_chart', 'لا توجد مقاسات مخصصة لهذا المنتج.')}
                    </div>
                )}
                    <p style={{ textAlign: 'center', fontSize: '0.8rem', color: '#888', marginTop: '15px' }}>{t('store.size_chart_note', '* المقاسات تقريبية وقد تختلف قليلاً حسب التصميم.')}</p>
      </KidaModal>

      {/* أيقونة واتساب العائمة */}
      {whatsappNumber && (
        <a 
                  href={sanitizeUrl(`https://wa.me/${formattedWhatsapp}?text=${encodeURIComponent(`${t('store.whatsapp_inquiry', 'مرحباً، أستفسر عن هذا المنتج:')}\n*${localizedProductName}*\n\n${t('store.product_link', 'رابط المنتج:')}\n${shareLink}`)}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="floating-whatsapp-btn"
                  title={t('store.whatsapp_contact', 'تواصل معنا عبر واتساب')}            
        >
            <FontAwesomeIcon icon={faWhatsapp} />
        </a>
      )}

      {/* ======================================================= */}
      {/* Sticky Mobile Cart Bar - شريط الإضافة للسلة العائم */}
      {product?.settings?.show_price !== false && createPortal(
          <AnimatePresence>
              {showStickyBar && (
                  <m.div 
                      className="sticky-mobile-cart-bar"
                      initial={{ y: 80, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 80, opacity: 0 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                  >
                  <div className="sticky-bar-content">
                      <div className="sticky-price-info">
                          <span className="sticky-price-label">{t('store.price', 'السعر:')}</span>
                          <span className="sticky-price-value">
                              {currentVariant ? 
                                  (currentVariant.sale_price > 0 && currentVariant.sale_price < currentVariant.selling_price ? currentVariant.sale_price.toLocaleString() : currentVariant.selling_price.toLocaleString()) 
                                  : (variants[0]?.sale_price > 0 && variants[0]?.sale_price < variants[0]?.selling_price ? variants[0]?.sale_price.toLocaleString() : (variants[0]?.selling_price ? variants[0].selling_price.toLocaleString() : 0))} {t('cart.iqd', 'د.ع')}
                          </span>
                      </div>
                      <button 
                          className={`boutique-btn filled ${isAdded ? 'added' : ''}`}
                          style={{ margin: 0, padding: '0 20px', fontSize: '0.95rem', fontWeight: 'bold', minWidth: '140px', flex: 'none', borderRadius: '50px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          disabled={!currentVariant || isOutOfStock || isAdded}
                          onClick={handleAddToCart}
                      >
                          {!currentVariant ? (
                              t('store.select_options', 'اختر الخيارات')
                          ) : isOutOfStock ? (
                              <><FontAwesomeIcon icon={faBan} /> {t('store.out_of_stock')}</>
                          ) : isAdded ? (
                              <><FontAwesomeIcon icon={faCheckCircle} /> {t('store.added', 'تمت الإضافة')}</>
                          ) : (
                              <><FontAwesomeIcon icon={faShoppingBag} /> {t('store.add_to_cart')}</>
                          )}
                      </button>
                  </div>
                  </m.div>
              )}
          </AnimatePresence>,
          document.body
      )}
      {/* ======================================================= */}
    </m.div>
    </LazyMotion>
  );
}

export default ProductDetail;