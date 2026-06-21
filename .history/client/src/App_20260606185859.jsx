import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import './App.css'
import './store-pages.css'
import './reviews.css'; // إضافة ملف الأنماط الخاص بالتقييمات
import { useCart } from './context/CartContext.jsx';
import { useWishlist } from './context/WishlistContext.jsx';
import { useTheme } from './context/ThemeContext.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'; // This line is already present
import { faBars, faSearch, faShoppingBag, faTimes, faHome, faHeart, faUser, faArrowUp, faSun, faMoon, faUserCircle, faCog, faSignOutAlt, faTshirt, faChild, faLayerGroup, faBell, faBellSlash, faSocks, faHatCowboy, faGem, faCartArrowDown, faBabyCarriage, faMosque, faStar, faChevronDown, faGlobe } from '@fortawesome/free-solid-svg-icons';
import { faFacebookF, faInstagram, faWhatsapp, faTiktok } from '@fortawesome/free-brands-svg-icons';
import { ToastContainer } from 'react-toastify';
import { toast } from 'react-toastify';
import LoadingSpinner from './LoadingSpinner.jsx';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { useSettingsQuery, useCategoriesQuery } from './hooks/useGlobalData.js';
import { App as CapacitorApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { LazyMotion, m, AnimatePresence } from 'framer-motion';
const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);
import KidaModal from './components/KidaModal.jsx';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Network } from '@capacitor/network';
import { Browser } from '@capacitor/browser';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';

const ProductDetail = lazy(() => import('./ProductDetail.jsx'));
const CartPage = lazy(() => import('./CartPage.jsx'));
const AddProduct = lazy(() => import('./AddProduct.jsx'));
const AdminLayout = lazy(() => import('./AdminLayout.jsx'));
const AdminProductList = lazy(() => import('./AdminProductList.jsx'));
const InventoryPage = lazy(() => import('./InventoryPage.jsx'));
const CategoriesPage = lazy(() => import('./CategoriesPage.jsx'));
const WishlistPage = lazy(() => import('./WishlistPage.jsx'));
const MyAccountPage = lazy(() => import('./MyAccountPage.jsx'));
const PropertiesPage = lazy(() => import('./PropertiesPage.jsx'));
const GalleryPage = lazy(() => import('./GalleryPage.jsx'));
const CollectionsPage = lazy(() => import('./CollectionsPage.jsx'));
const StatsPage = lazy(() => import('./StatsPage.jsx'));
const VendorStatsPage = lazy(() => import('./VendorStatsPage.jsx'));
const AdminNotificationsPage = lazy(() => import('./AdminNotificationsPage.jsx'));
const ExpensesPage = lazy(() => import('./ExpensesPage.jsx'));
const AdminReviewsPage = lazy(() => import('./AdminReviewsPage.jsx'));

import ProductList from './ProductList.jsx'; // 🔴 استيراد مباشر لإنقاذ الـ LCP
const OrdersPage = lazy(() => import('./OrdersPage.jsx'));
const BioPage = lazy(() => import('./BioPage.jsx')); // 🚀 صفحة الروابط (البايو)
const RegistrantsPage = lazy(() => import('./RegistrantsPage.jsx'));
const CheckoutPage = lazy(() => import('./CheckoutPage.jsx'));
const ThankYouPage = lazy(() => import('./ThankYouPage.jsx'));
const SettingsPage = lazy(() => import('./SettingsPage.jsx'));
const VendorLoginPage = lazy(() => import('./VendorLoginPage.jsx'));
const AdminManagementPage = lazy(() => import('./AdminManagementPage.jsx'));
const AdvancedAPIPage = lazy(() => import('./AdvancedAPIPage.jsx'));
const AbandonedCartsPage = lazy(() => import('./AbandonedCartsPage.jsx')); // 🚀 استيراد صفحة السلات المتروكة
const LoginPage = lazy(() => import('./LoginPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./ResetPasswordPage.jsx'));
const CouponsPage = lazy(() => import('./CouponsPage.jsx'));
const FooterSettingsPage = lazy(() => import('./FooterSettingsPage.jsx'));
const PrivacyPolicy = lazy(() => import('./PrivacyPolicy.jsx'));
const ShippingPolicy = lazy(() => import('./ShippingPolicy.jsx'));
const OrderTrackingPage = lazy(() => import('./OrderTrackingPage.jsx'));
const NotFoundPage = lazy(() => import('./NotFoundPage.jsx'));
const Footer = lazy(() => import('./Footer.jsx')); // تم تحويله للتحميل الكسول
const MiniCart = lazy(() => import('./components/MiniCart.jsx')); // 🚀 عزل السلة المصغرة

import { sanitizeUrl, generateEventId } from './helpers.js';

// جلب رابط السيرفر من ملف الإعدادات (في حال الموبايل سيستخدم هذا الرابط)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

// إعداد اعتراض الطلبات (Interceptor) للتحويل التلقائي عند انتهاء الجلسة (401)

const originalFetch = window.fetch;
window.fetch = async (...args) => {
  let resource = args[0];
  let config = args[1] || {};
  
  // استخدام النطاق الحي لتطبيق الموبايل، والمسار المحلي للمتصفح (حل مشكلة عدم ظهور البيانات بالهاتف)
  const activeBaseUrl = API_BASE_URL || (Capacitor.isNativePlatform() ? 'https://www.kida-iq.app' : '');

  // ✅ الحل الصحيح: التحقق من المسار وتوجيهه بشكل سليم
  if (typeof resource === 'string' && resource.startsWith('/')) {
    // إذا لم يكن مسار Zaraz، قم بإضافة رابط الباك إند. غير ذلك، اتركه كما هو ليتم طلبه من نفس الدومين.
    if (!resource.startsWith('/cdn-cgi/')) {
      args[0] = activeBaseUrl + resource;
    }
    
    // 🛡️ السماح بإرسال الكوكيز المحمية (HttpOnly) تلقائياً مع جميع الطلبات الداخلية
    config.credentials = 'include';
    args[1] = config;
  }
  
  const response = await originalFetch(...args);
  // إذا كان الرد 401 ولسنا في صفحة الدخول، أطلق حدث انتهاء الجلسة
  if (response.status === 401 && !window.location.pathname.includes('/login')) {
      // 🔴 حماية وتوجيه ذكي: لا نطلق حدث انتهاء الجلسة (الذي يحول الزبون لصفحة دخول الإدارة) 
      // إلا إذا كان المستخدم يتصفح داخل لوحة التحكم فعلياً. لأن مسار تتبع الطلب الخاطئ يُرجع 401 أيضاً!
      if (window.location.pathname.startsWith('/kida-secure-panel') || window.location.pathname.startsWith('/vendor-')) {
          window.dispatchEvent(new CustomEvent('session-expired'));
      }
  }

  // التعديل السحري: تصحيح مسارات الصور لتعمل في تطبيق الموبايل
  // التحقق من أن الاستجابة تحتوي على JSON قبل تعديلها لمنع الأخطاء
  if (activeBaseUrl && response.headers.get('content-type')?.includes('application/json')) {
    const originalJson = response.json.bind(response);
    response.json = async () => {
      const data = await originalJson();
      const fixUrls = (item) => {
        if (typeof item === 'string') {
          if (item.startsWith('/uploads/')) {
            return activeBaseUrl + item;
          }
          if (item.includes('/uploads/')) {
            // معالجة المصفوفات المخزنة كنص (مثل صور السلايدر في الإعدادات)
            try {
              if (item.trim().startsWith('[') || item.trim().startsWith('{')) {
                const parsed = JSON.parse(item);
                return JSON.stringify(fixUrls(parsed));
              }
            } catch (e) {}
            return item
              .replace(/="\/uploads\//g, `="${activeBaseUrl}/uploads/`)
              .replace(/url\(['"]?\/uploads\//g, `url('${activeBaseUrl}/uploads/`);
          }
          return item;
        }
        if (Array.isArray(item)) return item.map(fixUrls);
        if (item !== null && typeof item === 'object') {
          for (let key of Object.keys(item)) item[key] = fixUrls(item[key]);
        }
        return item;
      };
      return fixUrls(data);
    };
  }

  return response;
};

// مكون لاستعادة التمرير لأعلى الصفحة عند تبديل الروابط
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

// 💡 خريطة الأيقونات للأقسام في القائمة الجانبية (لتسهيل التعديل)
const categoryIconMap = {
  'فساتين حفلات': faGem,
  'فساتين كجول': faTshirt,
  'أطقم': faChild,
  'احذية وحقايب': faSocks,
  'قبعات': faHatCowboy,
  'قطع اخيرة': faCartArrowDown,
  'حديثي الولادة': faBabyCarriage,
  'دراعات': faMosque,
  // يمكنك إضافة المزيد من الأقسام والأيقونات هنا
  // 'اسم القسم': faاسم_الايقونة
};
const defaultCategoryIcon = faLayerGroup; // أيقونة افتراضية في حال عدم وجود تطابق

function App() {
  const { t, i18n } = useTranslation();
  const { getCartCount, cart, getCartTotal, getSubtotal, shippingSettings, removeFromCart, updateQuantity, getShippingCost } = useCart();
  const { wishlist } = useWishlist();
  const { isDarkMode, toggleTheme } = useTheme();
  const [categories, setCategories] = useState([]);
  
  const [storeLogo, setStoreLogo] = useState('');
  const [customThemeColor, setCustomThemeColor] = useState('');
  const [socialLinks, setSocialLinks] = useState({ facebook: '', instagram: '', whatsapp: '', tiktok: '', phone: '' });
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementDirection, setAnnouncementDirection] = useState('static');
  const [announcementBgColor, setAnnouncementBgColor] = useState('#E58E4F');
  const [announcementTextColor, setAnnouncementTextColor] = useState('#FFFFFF');
  const [announcementHeight, setAnnouncementHeight] = useState('40');
  const [announcementSpeed, setAnnouncementSpeed] = useState('15');
  const [freeShippingSuccessText, setFreeShippingSuccessText] = useState(''); // ✅ تحديث البيكسل الافتراضي
  const [isAnimating, setIsAnimating] = useState(false);  const [fbPixelId, setFbPixelId] = useState('');
  const [tiktokPixelId, setTiktokPixelId] = useState('');
  const [gaTrackingId, setGaTrackingId] = useState('');
  const gtmContainerId = 'GTM-P6TD5822';
  const cartCount = cart.length;
  const [prevCount, setPrevCount] = useState(cartCount);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [hasNotifications, setHasNotifications] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMiniCartOpen, setIsMiniCartOpen] = useState(false);
  const [isAdminProfileOpen, setIsAdminProfileOpen] = useState(false);
  const miniCartRef = useRef(null);
  const mobileMiniCartRef = useRef(null);
  const searchRef = useRef(null);
  const adminProfileRef = useRef(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [suggestedProducts, setSuggestedProducts] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(true);
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [globalPageTitle, setGlobalPageTitle] = useState('متجر كيدا شوب');
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false);
  const [isOneSignalReady, setIsOneSignalReady] = useState(false); // 🔴 إشارة مرور لضمان جاهزية الـ Plugin
  const lastScrollY = useRef(0);
  const isFirstPageLoad = useRef(true); // مرجع لمنع تكرار إرسال الحدث الأول
  const [isSlideUpCartOpen, setIsSlideUpCartOpen] = useState(false); // حالة السلة المنزلقة
  const [showWebSplash, setShowWebSplash] = useState(false); // تم إيقافها لتسريع ظهور الموقع (LCP)

  const [showAppBanner, setShowAppBanner] = useState(false);
  const [isAndroidWeb, setIsAndroidWeb] = useState(false);
  const [isIOSWeb, setIsIOSWeb] = useState(false);

  const isAdminPage = location.pathname.startsWith('/kida-secure-panel') || location.pathname.startsWith('/vendor-stats') || location.pathname.startsWith('/vendor-products');
  const isBioPage = location.pathname === '/links';
  const isAuthPage = ['/login', '/admin/login', '/vendor/login', '/forgot-password', '/reset-password'].includes(location.pathname);
  const hideHeaderFooter = isBioPage || isAdminPage || isAuthPage;
  
  const hideCategoriesOnPages = ['/cart', '/checkout', '/account', '/wishlist', '/product/', '/track-order', '/login', '/admin/login', '/vendor/login', '/forgot-password', '/reset-password', '/links'];
  const shouldShowCategories = !hideHeaderFooter && !hideCategoriesOnPages.some(path => location.pathname.startsWith(path));

  const activeLang = (i18n.language || 'ar').split('-')[0];
  const getLocalizedField = (obj, field) => {
      if (!obj) return '';
      if (activeLang === 'en' && obj?.[`${field}_en`]) return obj?.[`${field}_en`];
      if (activeLang === 'ku' && obj?.[`${field}_ku`]) return obj?.[`${field}_ku`];
      return obj?.[field] || '';
  };

  useEffect(() => {
    // قراءة اللغة من الرابط (إن وجدت) لدعم أرشفة جوجل للروابط المتعددة اللغات
    const params = new URLSearchParams(location.search);
    const langParam = params.get('lang');
    if (langParam && ['ar', 'en', 'ku'].includes(langParam) && i18n.language !== langParam) {
      i18n.changeLanguage(langParam);
    }
  }, [location.search, i18n]);

  useEffect(() => {
    document.documentElement.dir = i18n.language === 'en' ? 'ltr' : 'rtl';
    document.documentElement.lang = i18n.language || 'ar';
  }, [i18n.language]);

  useEffect(() => {
    let timeoutId;
    const handleResize = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setIsMobile(window.innerWidth < 768);
      }, 150); // 🛡️ تأخير (Debounce) لمنع استنزاف المعالج عند تدوير الهاتف أو تغيير حجم الشاشة
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // التحكم بظهور Smart App Banner للموبايل
  useEffect(() => {
    // لا نعرض البانر إذا كنا نستخدم التطبيق الفعلي (Native App)
    if (Capacitor.isNativePlatform()) return;

    const ua = navigator.userAgent || navigator.vendor || window.opera;
    const isAndroid = /android/i.test(ua);
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;

    setIsAndroidWeb(isAndroid);
    setIsIOSWeb(isIOS);

    if (isAndroid) {
      const hiddenTime = localStorage.getItem('hideAppBannerTimestamp');
      if (hiddenTime && (new Date().getTime() - parseInt(hiddenTime, 10) < 24 * 60 * 60 * 1000)) {
        setShowAppBanner(false); // إخفاء إذا لم يمر 24 ساعة على الإغلاق
      } else {
        setShowAppBanner(true);
        if (hiddenTime) localStorage.removeItem('hideAppBannerTimestamp'); // مسح المفتاح المنتهي
      }
    }
  }, []);

  const handleCloseAppBanner = () => {
    setShowAppBanner(false);
    localStorage.setItem('hideAppBannerTimestamp', new Date().getTime().toString());
  };

  // التحكم بشاشة البداية المتحركة
  useEffect(() => {
    const initApp = async () => {
      // إخفاء شاشة الأندرويد الأصلية بسرعة
      if (Capacitor.isNativePlatform()) {
        SplashScreen.hide().catch(() => {}); // 👈 إزالة await لمنع تعليق التطبيق
      }
    };
    initApp();
  }, []);

  // تفعيل مكتبات Capacitor الاحترافية للموبايل (لوحة المفاتيح، شريط الحالة، الشبكة، والمتصفح الداخلي)
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      // 1. تلوين شريط الهاتف العلوي (البطارية والوقت) ليتناسب مع مظهر المتجر (ليلي/نهاري)
      StatusBar.setStyle({ style: isDarkMode ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({ color: isDarkMode ? '#111827' : '#ffffff' }).catch(() => {});

      // دمج المحتوى خلف شريط الساعة العلوي لتجربة Full Screen
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});

      // 2. التحكم بظهور الكيبورد لمنع تدمير التصميم عند الكتابة
      Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => {});
      Keyboard.setScroll({ isDisabled: false }).catch(() => {});

      // ✅ الحل الذكي لمشكلة الكيبورد: إخفاء الشريط السفلي وإظهاره بسلاسة
      const keyboardShowListener = Keyboard.addListener('keyboardDidShow', () => {
        document.body.classList.add('keyboard-is-open');
        setTimeout(() => {
          if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
            document.activeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 200);
      });

      const keyboardHideListener = Keyboard.addListener('keyboardDidHide', () => {
        document.body.classList.remove('keyboard-is-open');
      });

      // 3. مراقبة الاتصال بالإنترنت وتنبيه الزبون
      const networkListener = Network.addListener('networkStatusChange', status => {
        if (!status.connected) {
          toast.error('انقطع الاتصال بالإنترنت 📶، يرجى التحقق من الشبكة.', { autoClose: false, toastId: 'offline-toast', position: 'top-center' });
        } else {
          toast.dismiss('offline-toast');
        }
      });

      // 4. فتح الروابط الخارجية (مثل السوشيال ميديا) في متصفح منبثق داخل التطبيق بدلاً من الخروج منه
      const handleExternalLinks = async (e) => {
        const a = e.target.closest('a');
        if (a && a.href && (a.target === '_blank' || a.hostname !== window.location.hostname) && !a.href.startsWith('mailto:') && !a.href.startsWith('tel:')) {
          e.preventDefault();
          await Browser.open({ url: a.href, presentationStyle: 'popover' }).catch(() => {});
        }
      };
      document.addEventListener('click', handleExternalLinks);

      return () => {
        if (networkListener) networkListener.then(l => l.remove());
        document.removeEventListener('click', handleExternalLinks);
        keyboardShowListener.then(l => l.remove());
        keyboardHideListener.then(l => l.remove());
      };
    }
  }, [isDarkMode]);

  // إعداد الروابط العميقة (Deep Links)
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appUrlOpen', (event) => {
        try {
          const urlObj = new URL(event.url);
          if (urlObj.pathname) {
            navigate(urlObj.pathname + urlObj.search);
          }
        } catch(e) { console.error('Deep link error:', e); }
      });
    }
  }, [navigate]);

  // 🛡️ إدارة زر الرجوع (Hardware Back Button) في أجهزة الأندرويد لمنع الخروج العرضي
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let lastBackPress = 0;
      const backButtonListener = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
        if (!canGoBack || window.location.pathname === '/') {
          const now = Date.now();
          if (now - lastBackPress < 2000) {
            CapacitorApp.exitApp();
          } else {
            lastBackPress = now;
            toast.info('اضغط مرة أخرى للخروج من التطبيق 👋', { position: 'bottom-center', autoClose: 2000, toastId: 'exit-toast' });
          }
        } else {
          window.history.back();
        }
      });
      return () => { backButtonListener.then(l => l.remove()); };
    }
  }, []);

  // تفاعل لمسي (اهتزاز خفيف) عند الضغط على أزرار التنقل السفلية
  const handleNavClick = () => {
      if (Capacitor.isNativePlatform()) {
          Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      }
      scrollToTop();
  };

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          
          // 1. منطق شريط الإعلانات العائم
          if (currentScrollY > 80) {
            setShowAnnouncement(prev => prev ? false : prev);
          } else if (currentScrollY <= 20) {
            setShowAnnouncement(prev => !prev ? true : prev);
          }
          lastScrollY.current = currentScrollY;
          
          // 2. منطق زر العودة للأعلى
          setShowScrollTop(currentScrollY > 200);
          
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // تهيئة OneSignal للإشعارات (للويب وتطبيق الموبايل)
  useEffect(() => {
    const initOneSignal = async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          // 🔴 الحل: انتظار حدث deviceready لضمان تحميل جميع الإضافات
          document.addEventListener('deviceready', async () => {
            // 🔴 إجبار التطبيق على استخدام إضافة Cordova حصراً وتجاهل أي كائن ويب وهمي
            const OS = window.plugins?.OneSignal;
            
            if (OS) {
              console.log("🔍 OneSignal Object Found. Checking version...");
              
              // تجربة الدالة v5 (النسخة الحديثة)
              if (typeof OS.initialize === 'function') {
                await OS.initialize("f143a9d5-e755-4f88-8dca-5a5be625e501");
                console.log("✅ Initialized using v5 (initialize)");
                await OS.Notifications.requestPermission(true);

                // 🔴 الحل: جلب التوكن والـ ID مباشرة بعد التهيئة لضمان التسجيل
                const updateLocalStorageTokens = async () => {
                  try {
                    const token = await OS.User.pushSubscription.getTokenAsync();
                    const playerId = await OS.User.pushSubscription.getIdAsync();
                    if (token) {
                      console.log("🔥 Fetched FCM Push Token:", token);
                      localStorage.setItem('fcm_token', token);
                    }
                    if (playerId) {
                      console.log("🔑 Fetched OneSignal Player ID:", playerId);
                      localStorage.setItem('oneSignalPlayerId', playerId);
                    }
                  } catch (e) {
                    console.error("Error getting OneSignal token/id", e);
                  }
                };

                // الجلب الفوري عند التهيئة
                updateLocalStorageTokens();

                // الاستماع للتغييرات المستقبلية (مثل عند تسجيل الدخول)
                OS.User.pushSubscription.addEventListener('change', updateLocalStorageTokens);

                // إعطاء الضوء الأخضر لباقي التطبيق بأن OneSignal جاهز
                setIsOneSignalReady(true);

                // إرسال Tags بشكل آمن بعد التهيئة
                OS.User.addTag("user_type", "customer");
                OS.User.addTag("cart_count", String(cartCount)); // إرسال عدد المنتجات في السلة

                OS.Notifications.addEventListener('click', (event) => {
                  const notificationData = event.notification.additionalData;
                  const launchUrl = event.notification.launchURL || (notificationData && notificationData.url);
                  if (launchUrl) {
                    const path = launchUrl.replace(/^(https?:\/\/[^\/]+)?/, '');
                    if (path) navigate(path);
                  }
                });
              } else if (typeof OS.setAppId === 'function') {
                // إذا كانت النسخة المحملة قديمة (fallback v3/v4)
                OS.setAppId("f143a9d5-e755-4f88-8dca-5a5be625e501");
                console.log("✅ Initialized using v3/v4 (setAppId)");
                OS.promptForPushNotificationsWithUserResponse();
                
                // إعطاء الضوء الأخضر
                setIsOneSignalReady(true);

                if (typeof OS.sendTags === 'function') {
                    OS.sendTags({ user_type: "customer", cart_count: String(cartCount) });
                }

                OS.setNotificationOpenedHandler((jsonData) => {
                  const notificationData = jsonData.notification.additionalData;
                  const launchUrl = jsonData.notification.launchURL || (notificationData && notificationData.url);
                  if (launchUrl) {
                    const path = launchUrl.replace(/^(https?:\/\/[^\/]+)?/, '');
                    if (path) navigate(path);
                  }
                });
              } else {
                console.error("❌ OneSignal object exists but lacks init functions!");
              }
            } else {
                console.error("❌ OneSignal Plugin NOT found in window.plugins");
            }
          }, false);
        } else if (window.location.hostname.includes('www.')) {
          // تهيئة نسخة الويب
          const OneSignal = (await import('react-onesignal')).default;
          await OneSignal.init({
            appId: "f143a9d5-e755-4f88-8dca-5a5be625e501",
            allowLocalhostAsSecureOrigin: true,
            notifyButton: { enable: true, size: 'medium', theme: 'default', position: 'bottom-left' }
          });
        }
      } catch (err) { console.error("OneSignal Init Error:", err); }
    };
    initOneSignal();
  }, [navigate]); // التهيئة مرة واحدة

  // تأثير منفصل لمراقبة السلة وإرسال التحديثات لـ OneSignal بأمان
  useEffect(() => {
      const updateCartTag = async () => {
          // 🔴 تأجيل التنفيذ تماماً حتى نتأكد أن OneSignal قد استيقظ وتمت تهيئته
          if (!isOneSignalReady) return;
          
          try {
              if (Capacitor.isNativePlatform()) {
                  const OS = window.plugins?.OneSignal;
                  if (OS) {
                      if (typeof OS.User?.addTag === 'function') {
                          OS.User.addTag("cart_count", String(cartCount));
                      } else if (typeof OS.sendTag === 'function') {
                          OS.sendTag("cart_count", String(cartCount));
                      }
                  }
              }
          } catch (e) { console.error("Error updating cart tag:", e); }
      };
      
      updateCartTag();
  }, [cartCount, isOneSignalReady]); // إضافة isOneSignalReady كمراقب هنا

  useEffect(() => {
    const handleClickOutside = (event) => {
      if ((!miniCartRef.current || !miniCartRef.current.contains(event.target)) && (!mobileMiniCartRef.current || !mobileMiniCartRef.current.contains(event.target))) {
        setIsMiniCartOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
      if (adminProfileRef.current && !adminProfileRef.current.contains(event.target)) {
        setIsAdminProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsMiniCartOpen(false);
    setIsMobileMenuOpen(false);
    setIsSearchOpen(false);
    setIsAdminProfileOpen(false);
    setIsSlideUpCartOpen(false); // إغلاق السلة المنبثقة تلقائياً عند تغيير مسار الصفحة

    // إضافة كلاسات لتمييز الصفحات للتحكم بإخفاء عناصر معينة (مثل الواتساب العائم)
    document.body.classList.toggle('is-home-page', location.pathname === '/');
    document.body.classList.toggle('is-cart-page', location.pathname === '/cart');
    document.body.classList.toggle('is-checkout-page', location.pathname === '/checkout');
    document.body.classList.toggle('is-thank-you-page', location.pathname === '/thank-you');
    
  }, [location]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setHasNotifications(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith('/account')) {
      setHasNotifications(false);
    }
  }, [location]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 200);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const createRipple = (e) => {
      const button = e.target.closest('button, .action-button, .submit-button, .add-to-cart-action-btn, .buy-now-btn, .mini-cart-btn');
      if (button) {
        const circle = document.createElement("span");
        const diameter = Math.max(button.clientWidth, button.clientHeight);
        const radius = diameter / 2;
        const rect = button.getBoundingClientRect();
        circle.style.width = circle.style.height = `${diameter}px`;
        circle.style.left = `${e.clientX - rect.left - radius}px`;
        circle.style.top = `${e.clientY - rect.top - radius}px`;
        circle.classList.add("ripple");
        const ripple = button.getElementsByClassName("ripple")[0];
        if (ripple) {
          ripple.remove();
        }
        button.appendChild(circle);
        setTimeout(() => circle.remove(), 600);
      }
    };
    document.addEventListener('click', createRipple);
    return () => document.removeEventListener('click', createRipple);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (cartCount > prevCount) {
      setIsAnimating(true);
      const timer = setTimeout(() => setIsAnimating(false), 300);
      return () => clearTimeout(timer);
    }
    setPrevCount(cartCount);
  }, [cartCount]);

  const { data: settingsData, isSuccess: isSettingsSuccess } = useSettingsQuery();
  const { data: categoriesData, isSuccess: isCategoriesSuccess } = useCategoriesQuery();

  useEffect(() => {
      if (isSettingsSuccess && settingsData) {
          const data = settingsData;
          if (data.store_logo && data.store_logo !== 'null') setStoreLogo(data.store_logo);
          if (data.store_favicon) {
              let link = document.querySelector("link[rel~='icon']");
              if (!link) {
                  link = document.createElement('link');
                  link.rel = 'icon';
                  document.getElementsByTagName('head')[0].appendChild(link);
              }
              link.href = data.store_favicon;
          }
          if (data.page_title) {
              setGlobalPageTitle(data.page_title);
          }
          if (data.theme_color) {
              setCustomThemeColor(data.theme_color);
          }
          if (data.maintenance_mode === 'true') {
              setIsMaintenanceMode(true);
          }
          if (data.maintenance_message) {
              setMaintenanceMessage(data.maintenance_message);
          }
          setSocialLinks({
              facebook: data.social_facebook || '',
              instagram: data.social_instagram || '',
              whatsapp: data.social_whatsapp || '',
              tiktok: data.social_tiktok || '',
              phone: data.store_phone || ''
          });
          if (data.announcement_text) setAnnouncementText(data.announcement_text);
          if (data.announcement_direction) {
              setAnnouncementDirection(data.announcement_direction);
          } else {
              setAnnouncementDirection('static');
          }
          if (data.announcement_bg_color) setAnnouncementBgColor(data.announcement_bg_color);
          if (data.announcement_text_color) setAnnouncementTextColor(data.announcement_text_color);
          if (data.announcement_height) setAnnouncementHeight(data.announcement_height);
          if (data.announcement_speed) setAnnouncementSpeed(data.announcement_speed);
          if (data.free_shipping_success_text) setFreeShippingSuccessText(data.free_shipping_success_text);
          if (data.facebook_pixel_id) setFbPixelId(data.facebook_pixel_id);
          if (data.tiktok_pixel_id) setTiktokPixelId(data.tiktok_pixel_id);
          if (data.ga_tracking_id) setGaTrackingId(data.ga_tracking_id);
          setIsSettingsLoaded(true);
      }
  }, [isSettingsSuccess, settingsData]);

  useEffect(() => {
      if (isCategoriesSuccess && categoriesData) {
          setCategories(categoriesData);
      }
  }, [isCategoriesSuccess, categoriesData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (tiktokPixelId && !window.ttq) {
        const cleanTiktokId = encodeURIComponent(tiktokPixelId.trim());
        !function (w, d, t) {
          w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=i,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript",o.async=!0,o.src=i+"?sdkid="+encodeURIComponent(e)+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};
          
          ttq.load(cleanTiktokId);
        }(window, document, 'ttq');
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, [tiktokPixelId]);

  useEffect(() => {
    // حقن كود GTM في الموقع
    const timer = setTimeout(() => {
      if (gtmContainerId && !window.gtmInitialized) {
        window.gtmInitialized = true;
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({'gtm.start': new Date().getTime(), event:'gtm.js'});
        const script = document.createElement('script');
        script.async = true;
        const cleanGtmId = encodeURIComponent(gtmContainerId.trim());
        script.src = `https://www.googletagmanager.com/gtm.js?id=${cleanGtmId}`;
        document.head.appendChild(script);
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [gtmContainerId]);

  useEffect(() => {
    const eventId = generateEventId(); // توليد معرف فريد للحدث
    if (tiktokPixelId && window.ttq) {
      window.ttq.page();
    }
    
    // تتبع الـ Page View لـ Firebase Analytics في الموبايل و Google Analytics للويب
    if (Capacitor.isNativePlatform()) {
        FirebaseAnalytics.logEvent({
            name: 'screen_view',
            params: { firebase_screen: location.pathname, firebase_screen_class: 'App' }
        }).catch(() => {});
    } else if (window.gtag) {
        window.gtag('event', 'page_view', {
            page_path: location.pathname + location.search
        });
    }
    
    // إرسال حدث التنقل لـ GTM
    if (gtmContainerId) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: 'PageView',
        page_path: location.pathname + location.search,
        event_id: eventId // ✅ إرسال event_id إلى GTM أيضاً
      });
    }

    // ✅ التتبع المباشر لـ Zaraz لضمان وصول الأحداث لفيسبوك
    if (typeof window.zaraz !== 'undefined') {
        window.zaraz.track('PageView', { event_id: eventId, page_path: location.pathname + location.search });
    }
  }, [location, fbPixelId, tiktokPixelId, gaTrackingId, gtmContainerId]);

  // جلب النتائج المقترحة أثناء الكتابة بذكاء (Debounce)
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchInput.trim().length > 1) {
        setIsSearching(true);
        try {
          const res = await fetch(`/api/products?search=${encodeURIComponent(searchInput.trim())}`);
          if (res.ok) {
            const data = await res.json();
            let productsList = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
            setSuggestedProducts(productsList.slice(0, 5)); // عرض أفضل 5 نتائج فقط
          }
        } catch (err) {
          console.error('Error fetching suggestions:', err);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSuggestedProducts([]);
      }
    }, 300); // تأخير بسيط لانتظار توقف المستخدم عن الكتابة
    return () => clearTimeout(delayDebounceFn);
  }, [searchInput]);

  // الاستماع لحدث انتهاء الجلسة للتحويل الآمن وتفريغ البيانات
  useEffect(() => {
    const handleSessionExpired = () => {
        localStorage.removeItem('admin_token');
        sessionStorage.removeItem('admin_token');
        toast.error('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.', { toastId: 'session-expired' });
              // حفظ المسار الحالي لإرجاع المدير إليه بعد تسجيل الدخول (استعادة مسار العمل)
              const currentPath = window.location.pathname + window.location.search;
              if (window.location.pathname.startsWith('/vendor-')) {
                  navigate(`/vendor/login?redirect=${encodeURIComponent(currentPath)}`);
              } else {
                  navigate(`/admin/login?redirect=${encodeURIComponent(currentPath)}`);
              }
    };
    window.addEventListener('session-expired', handleSessionExpired);
    return () => window.removeEventListener('session-expired', handleSessionExpired);
  }, [navigate]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim() || searchInput === '') {
        navigate(`/?search=${encodeURIComponent(searchInput.trim())}`);
        setIsSearchOpen(false);
        setSuggestedProducts([]);
    }
  };

  // دالة تغيير اللغة مع تحديث الرابط ليكون متوافقاً مع الـ SEO
  const handleLanguageChange = (lang) => {
    i18n.changeLanguage(lang);
    const newParams = new URLSearchParams(location.search);
    newParams.set('lang', lang);
    navigate(`${location.pathname}?${newParams.toString()}`, { replace: true });
  };

  let displayAnnouncementText = announcementText;
  let displayBgColor = announcementBgColor;

  if (cart.length > 0 && shippingSettings && shippingSettings.threshold > 0) {
      const subtotal = getSubtotal();
      const remaining = shippingSettings.threshold - subtotal;

      if (remaining > 0) {
          displayAnnouncementText = `🔥 متبقي ${remaining} د.ع للحصول على شحن مجاني!`;
      } else {
          displayAnnouncementText = freeShippingSuccessText || `🎉 مبروك! طلبك مؤهل للشحن المجاني!`;
          displayBgColor = '#27ae60';
      }
  }

  // إخفاء شريط الإعلانات نهائياً في صفحات تفاصيل المنتج، إتمام الطلب، السلة، الحساب، المفضلة، ولوحة الإدارة
  if (location.pathname.startsWith('/product/') || location.pathname === '/checkout' || location.pathname === '/cart' || location.pathname.startsWith('/account') || location.pathname === '/wishlist' || isAdminPage) {
      displayAnnouncementText = '';
  }

    if (isMaintenanceMode && !location.pathname.startsWith('/kida-secure-panel') && !location.pathname.startsWith('/admin/login') && !location.pathname.startsWith('/login')) {
      return (
          <div className="container" style={{ textAlign: 'center', padding: '100px 20px', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
              <h1 style={{ fontSize: '2.5rem', marginBottom: '20px', color: 'var(--primary-color)' }}>الموقع تحت الصيانة 🛠️</h1>
              <p style={{ fontSize: '1.2rem', color: 'var(--text-main)', maxWidth: '600px', lineHeight: '1.6' }}>
                  {maintenanceMessage || 'نحن نعمل حالياً على تحسين الموقع لتقديم تجربة أفضل لكم. سنعود قريباً!'}
              </p>
              <div style={{ marginTop: '40px' }}>
                  <Link to="/admin/login" style={{ color: 'var(--text-secondary)', textDecoration: 'underline', fontSize: '0.9rem' }}>دخول المدير</Link>
              </div>
          </div>
      );
  }

  return (
    <HelmetProvider>
      {/* مكون التمرير للأعلى العام */}
      <ScrollToTop />
      <Helmet>
        <html lang={i18n.language || 'ar'} dir={i18n.language === 'en' ? 'ltr' : 'rtl'} />
        <title>{globalPageTitle}</title>
        <meta name="theme-color" content={isDarkMode ? "#111827" : (customThemeColor || "#E58E4F")} />
        <link rel="canonical" href={`https://www.kida-iq.app${location.pathname}`} />
        
        {/* علامات Hreflang لإخبار محركات البحث باللغات الثلاث */}
        <link rel="alternate" hreflang="ar" href={`https://www.kida-iq.app${location.pathname}?lang=ar`} />
        <link rel="alternate" hreflang="en" href={`https://www.kida-iq.app${location.pathname}?lang=en`} />
        <link rel="alternate" hreflang="ku" href={`https://www.kida-iq.app${location.pathname}?lang=ku`} />
        <link rel="alternate" hreflang="x-default" href={`https://www.kida-iq.app${location.pathname}`} />

        {/* البيانات المنظمة للمتجر - Schema.org */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": globalPageTitle,
            "url": "https://www.kida-iq.app",
            "potentialAction": {
              "@type": "SearchAction",
              "target": "https://www.kida-iq.app/?search={search_term_string}",
              "query-input": "required name=search_term_string"
            }
          })}
        </script>

        {isIOSWeb && (
            <meta name="apple-itunes-app" content={`app-id=${settingsData?.app_store_url?.match(/id(\d+)/)?.[1] || 'YOUR_APP_ID'}`} />
        )}
      </Helmet>

      <div className="app-container">
      <ToastContainer position="bottom-left" autoClose={3000} rtl={true} pauseOnFocusLoss={false} />
      
      {/* Smart App Banner للـ Android */}
      {showAppBanner && isAndroidWeb && !hideHeaderFooter && (
          <div className="smart-app-banner">
              <button className="smart-app-banner-close" onClick={handleCloseAppBanner}>
                  <FontAwesomeIcon icon={faTimes} />
              </button>
              <img src={storeLogo ? sanitizeUrl(storeLogo) : 'https://placehold.co/100x100?text=App'} alt="Kida App" className="smart-app-banner-icon" />
              <div className="smart-app-banner-text">
                    <strong>{t('app_banner.title', 'تطبيق كيدا شوب')}</strong>
                  <div className="smart-app-banner-rating">
                        <span>{t('app_banner.free', 'مجاني - Google Play')}</span>
                      <div className="stars">
                          <FontAwesomeIcon icon={faStar} /><FontAwesomeIcon icon={faStar} /><FontAwesomeIcon icon={faStar} /><FontAwesomeIcon icon={faStar} /><FontAwesomeIcon icon={faStar} />
                      </div>
                  </div>
                    <span className="smart-app-banner-promo">{t('app_banner.promo', 'تخفيض حصري في التطبيق 🎉')}</span>
              </div>
              <a href={settingsData?.google_play_url || "https://play.google.com/store/apps/details?id=com.kida_iq.shop.official"} target="_blank" rel="noopener noreferrer" className="smart-app-banner-btn" onClick={handleCloseAppBanner}>
                    {t('app_banner.install', 'تثبيت')}
              </a>
          </div>
      )}

      {!hideHeaderFooter && (
      <div className={`fixed-header-group ${!showAnnouncement && displayAnnouncementText ? 'hide-announcement' : ''}`} style={{ 
        '--announcement-height': `${announcementHeight}px`,
        backgroundColor: (showAnnouncement && displayAnnouncementText) ? displayBgColor : undefined
      }}>
      {displayAnnouncementText && (
        <div className="announcement-bar" style={{ 
            backgroundColor: 'transparent', 
            color: announcementTextColor,
            height: `${announcementHeight}px`
        }}>
          <p className={`announcement-content ${announcementDirection}`} style={{ margin: 0, animationDuration: `${announcementSpeed}s` }}>
            {displayAnnouncementText}
          </p>
        </div>
      )}
      <nav className="main-nav">
        {isMobile && (
            <button className="mobile-menu-toggle" aria-label="فتح القائمة" onClick={() => setIsMobileMenuOpen(true)}>
            <FontAwesomeIcon icon={faBars} />
          </button>
        )}
              {isMobile && (
            <div className="mobile-search-toggle" style={{ position: 'absolute', left: '15px', top: '50%', transform: 'translateY(-50%)', zIndex: 100, display: 'flex', alignItems: 'center', gap: '10px' }} ref={searchRef}>
                  {!isAdminPage && (
                    <>
                <button className="nav-icon-link" aria-label="بحث" onClick={() => { setIsMiniCartOpen(false); setIsSearchOpen(!isSearchOpen); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '5px', color: 'var(--primary-color)', fontSize: '1.3rem' }}>
                <FontAwesomeIcon icon={faSearch} />
              </button>
              <div className="cart-nav-item" ref={mobileMiniCartRef}>
                <button 
                  className="nav-icon-link" 
                    aria-label="سلة التسوق"
                  onClick={() => { setIsSearchOpen(false); setIsMiniCartOpen(!isMiniCartOpen); }} 
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '5px', color: 'var(--primary-color)', fontSize: '1.3rem', textDecoration: 'none' }}
                >
                  <span className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`} style={{ margin: 0 }}>
                  <FontAwesomeIcon icon={faShoppingBag} />
                    {cart.length > 0 && <span className="notification-dot-badge" style={{ top: '-2px', right: '-2px' }}></span>}
                  </span>
                </button>
                  <Suspense fallback={<div style={{ padding: '20px', textAlign: 'center' }}>...</div>}>
                    <MiniCart isOpen={isMiniCartOpen} cart={cart} getCartTotal={getCartTotal} getShippingCost={getShippingCost} removeFromCart={removeFromCart} updateQuantity={updateQuantity} onClose={() => setIsMiniCartOpen(false)} />
                  </Suspense>
              </div>
              <div className={`mini-cart-dropdown ${isSearchOpen ? 'show' : ''}`} style={{ position: 'absolute', top: '100%', left: '-5px', width: '280px', padding: '15px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', zIndex: 1050, boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
                  <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px' }}>
                       <div style={{ position: 'relative', flex: 1 }}>
                           <input
                               type="text"
                               aria-label="ابحث عن منتج"
                               autoFocus={isSearchOpen}
                               placeholder={t('nav.search')}
                               value={searchInput}
                               onChange={(e) => setSearchInput(e.target.value)}
                               style={{ width: '100%', padding: '10px 15px 10px 35px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '1rem', boxSizing: 'border-box' }}
                           />
                           {searchInput && (
                               <button 
                                   type="button" 
                                   aria-label="مسح البحث"
                                   onClick={() => { setSearchInput(''); setSuggestedProducts([]); }} 
                                   style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', fontSize: '1rem', padding: '0 5px' }}
                               >
                                   <FontAwesomeIcon icon={faTimes} />
                               </button>
                           )}
                       </div>
                       <button type="submit" aria-label="تنفيذ البحث" style={{ backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', padding: '0 15px', cursor: 'pointer' }}>
                           <FontAwesomeIcon icon={faSearch} />
                       </button>
                  </form>
                  
                  {/* النتائج المقترحة (الموبايل) */}
                  {searchInput.trim().length > 1 && (
                      <div className="search-suggestions-container">
                        {isSearching ? (
                          <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>{t('nav.searching', 'جاري البحث...')}</div>
                        ) : suggestedProducts.length > 0 ? (
                          <ul className="search-suggestions-list">
                            {suggestedProducts.map(p => (
                              <li key={p.id}>
                                <Link to={`/product/${p.slug || p.id}`} onClick={() => { setIsSearchOpen(false); setSearchInput(''); setSuggestedProducts([]); }} className="search-suggestion-item">
                                <img src={sanitizeUrl(p.image_url) ? ((sanitizeUrl(p.image_url).startsWith('http') || sanitizeUrl(p.image_url).startsWith('data:')) ? sanitizeUrl(p.image_url) : `${activeBaseUrl}${sanitizeUrl(p.image_url)}`) : 'https://placehold.co/40x40'} alt={p.name} className="search-suggestion-img" loading="lazy" width="45" height="45" />
                                  <span className="search-suggestion-title">{getLocalizedField(p, 'name') || p.name}</span>
                                </Link>
                              </li>
                            ))}
                            <li><button onClick={handleSearchSubmit} style={{width: '100%', padding: '10px', background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem'}}>{t('nav.view_all_results', 'عرض جميع النتائج')}</button></li>
                          </ul>
                        ) : (
                          <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>{t('nav.no_results', 'لا توجد منتجات مطابقة')}</div>
                        )}
                      </div>
                  )}
              </div>
                    </>
                  )}
                  {isAdminPage && (
                      <button className="nav-icon-link" onClick={toggleTheme} title="تبديل مظهر اللوحة" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '5px', color: 'var(--primary-color)', fontSize: '1.3rem' }}>
                        <FontAwesomeIcon icon={isDarkMode ? faSun : faMoon} />
                      </button>
                  )}
            </div>
          )}
        <Link to="/" className="nav-right nav-logo-link" style={{ flexShrink: 0, textDecoration: 'none' }}>
          {storeLogo ? <img src={sanitizeUrl(storeLogo)} alt="Logo" className="nav-logo-img" width="150" height="50" /> : (isSettingsLoaded ? <span className="nav-logo-text">{t('store_name', 'متجر كيدا شوب')}</span> : <div style={{ height: '50px', width: '100px' }}></div>)}
        </Link>

        <div className="nav-center">
          {!isAdminPage && (
            <>
              <Link to="/" className="nav-link">{t('nav.home')}</Link>
              {categories.map(cat => (
                <Link key={cat.id} to={`/category/${cat.slug || cat.name}`} className="nav-link">{getLocalizedField(cat, 'name')}</Link>
              ))}
            </>
          )}
        </div>

        <div className="nav-left">
            {!isAdminPage ? (
              <>
                <div className="lang-switcher" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <select
                    value={activeLang}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    style={{ 
                        appearance: 'none', WebkitAppearance: 'none',
                        padding: '6px 12px 6px 32px', borderRadius: '20px', 
                        border: '1.5px solid var(--primary-color)', backgroundColor: 'rgba(191, 101, 31, 0.05)', 
                        color: 'var(--primary-color)', fontSize: '0.85rem', fontWeight: '800',
                        outline: 'none', cursor: 'pointer', height: '38px',
                        boxShadow: '0 2px 5px rgba(191, 101, 31, 0.1)', transition: 'all 0.3s ease'
                    }}
                    dir="ltr"
                  >
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
                    <option value="ku">كوردی</option>
                  </select>
                  <FontAwesomeIcon icon={faGlobe} style={{ position: 'absolute', left: '12px', color: 'var(--primary-color)', fontSize: '0.9rem', pointerEvents: 'none' }} />
                </div>
                {/* أيقونة البحث (للحاسوب) */}
                {!isMobile && (
              <div className="search-nav-item" ref={searchRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <button className="nav-icon-link" aria-label="البحث" title="البحث" onClick={(e) => { e.preventDefault(); setIsSearchOpen(!isSearchOpen); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  <FontAwesomeIcon icon={faSearch} />
                </button>
                <div className={`mini-cart-dropdown ${isSearchOpen ? 'show' : ''}`} style={{ width: '300px', padding: '15px' }}>
                  <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <input
                        type="text"
                    aria-label="ابحث عن منتج"
                        autoFocus={isSearchOpen}
                        placeholder={t('nav.search')}
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        style={{ width: '100%', padding: '10px 15px 10px 35px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.95rem', boxSizing: 'border-box' }}
                      />
                      {searchInput && (
                          <button 
                              type="button" 
                          aria-label="مسح البحث"
                              onClick={() => { setSearchInput(''); setSuggestedProducts([]); }} 
                              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', fontSize: '1rem', padding: '0 5px' }}
                          >
                              <FontAwesomeIcon icon={faTimes} />
                          </button>
                      )}
                    </div>
                <button type="submit" aria-label="تنفيذ البحث" style={{ backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', padding: '0 15px', cursor: 'pointer', transition: '0.2s' }}>
                      <FontAwesomeIcon icon={faSearch} />
                    </button>
                  </form>
                
                {/* النتائج المقترحة (الحاسوب) */}
                {searchInput.trim().length > 1 && (
                    <div className="search-suggestions-container">
                      {isSearching ? (
                    <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>{t('nav.searching', 'جاري البحث...')}</div>
                      ) : suggestedProducts.length > 0 ? (
                        <ul className="search-suggestions-list">
                          {suggestedProducts.map(p => (
                            <li key={p.id}>
                              <Link to={`/product/${p.slug || p.id}`} onClick={() => { setIsSearchOpen(false); setSearchInput(''); setSuggestedProducts([]); }} className="search-suggestion-item">
                                <img src={sanitizeUrl(p.image_url) ? ((sanitizeUrl(p.image_url).startsWith('http') || sanitizeUrl(p.image_url).startsWith('data:')) ? sanitizeUrl(p.image_url) : `${activeBaseUrl}${sanitizeUrl(p.image_url)}`) : 'https://placehold.co/40x40'} alt={p.name} className="search-suggestion-img" loading="lazy" width="45" height="45" />
                            <span className="search-suggestion-title">{getLocalizedField(p, 'name') || p.name}</span>
                              </Link>
                            </li>
                          ))}
                      <li><button onClick={handleSearchSubmit} style={{width: '100%', padding: '10px', background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem'}}>{t('nav.view_all_results', 'عرض جميع النتائج')}</button></li>
                        </ul>
                      ) : (
                    <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>{t('nav.no_results', 'لا توجد منتجات مطابقة')}</div>
                      )}
                    </div>
                )}
                </div>
              </div>
            )}
      <Link to="/account" className="nav-icon-link" aria-label="حسابي" title="حسابي">
            <span className="cart-icon-wrapper">
              <FontAwesomeIcon icon={faUser} />
              {hasNotifications && <span className="notification-dot-badge"></span>}
            </span>
          </Link>
      <Link to="/wishlist" className="nav-icon-link" aria-label="المفضلة" title="المفضلة">
            <span className="cart-icon-wrapper">
              <FontAwesomeIcon icon={faHeart} />
              {wishlist.length > 0 && <span className="cart-badge">{wishlist.length}</span>}
            </span>
          </Link>
          <div className="cart-nav-item" ref={miniCartRef}>
            <Link 
              to="/cart" 
              className="nav-icon-link" 
          aria-label="سلة التسوق"
              title="سلة التسوق"
              onClick={(e) => {
                if (isMobile) {
                  e.preventDefault(); 
                  setIsMiniCartOpen(!isMiniCartOpen);
                }
              }}
            >
              <span className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`}>
                <FontAwesomeIcon icon={faShoppingBag} />
                {cart.length > 0 && <span className="notification-dot-badge" style={{ top: '-2px', right: '-2px' }}></span>}
              </span>
            </Link>
            <Suspense fallback={null}>
              <MiniCart isOpen={isMiniCartOpen} cart={cart} getCartTotal={getCartTotal} getShippingCost={getShippingCost} removeFromCart={removeFromCart} updateQuantity={updateQuantity} onClose={() => setIsMiniCartOpen(false)} />
            </Suspense>
          </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                {!isMobile && (
                  <button className="nav-icon-link" onClick={toggleTheme} title="تبديل مظهر اللوحة" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem' }}>
                    <FontAwesomeIcon icon={isDarkMode ? faSun : faMoon} />
                  </button>
                )}
                
                <div className="cart-nav-item" ref={adminProfileRef}>
                  <button 
                    className="nav-icon-link" 
                    onClick={() => setIsAdminProfileOpen(!isAdminProfileOpen)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem' }}
                  >
                    <FontAwesomeIcon icon={faUserCircle} />
                  </button>
                  <div className={`mini-cart-dropdown ${isAdminProfileOpen ? 'show' : ''}`} style={{ width: '200px', left: 0, padding: '10px' }}>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      <li style={{ padding: '10px', borderBottom: '1px solid var(--border-color)', fontWeight: 'bold', color: 'var(--text-main)', textAlign: 'center' }}>
                    {t('nav.admin', 'المدير')}
                      </li>
                      <li>
                        <Link to="/kida-secure-panel/settings" onClick={() => setIsAdminProfileOpen(false)} className="mini-cart-btn view-cart" style={{ display: 'block', margin: '10px 0', border: 'none' }}>
                      <FontAwesomeIcon icon={faCog} style={{ marginLeft: '8px' }} /> {t('nav.profile', 'الملف الشخصي')}
                        </Link>
                      </li>
                      <li style={{ display: 'flex', marginTop: '10px' }}>
                        <button onClick={() => { setIsAdminProfileOpen(false); localStorage.removeItem('admin_token'); sessionStorage.removeItem('admin_token'); navigate('/admin/login'); }} className="mini-cart-btn checkout" style={{ width: '100%', margin: 0, backgroundColor: '#e74c3c' }}>
                      <FontAwesomeIcon icon={faSignOutAlt} style={{ marginLeft: '8px' }} /> {t('nav.logout', 'تسجيل الخروج')}
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
        </div>
      </nav>
      </div>
      )}

      {shouldShowCategories && (
        <div className="categories-section">
          <div className="container" style={{ paddingBottom: '0', paddingTop: '10px' }}>
        <h3 style={{ margin: '0 0 15px 0', fontSize: '1.2rem', color: 'var(--text-main)', textAlign: 'right', fontWeight: '800' }}>{t('nav.shop_by_category', 'تسوق حسب القسم')}</h3>
          </div>
          <div className="categories-grid">
            {categories.slice(0, isMobile ? 6 : categories.length).map(cat => (
              <Link 
                key={cat.id} 
                to={`/category/${cat.slug || cat.name}`} 
                className={`category-card ${location.pathname === `/category/${cat.slug || cat.name}` || location.pathname === encodeURI(`/category/${cat.slug || cat.name}`) ? 'active' : ''}`}
              >
                {cat.image_url ? (
                  <img src={sanitizeUrl(cat.image_url)} alt={cat.name} loading="lazy" decoding="async" width="150" height="150" />
                  <img src={(sanitizeUrl(cat.image_url).startsWith('http') || sanitizeUrl(cat.image_url).startsWith('data:')) ? sanitizeUrl(cat.image_url) : `${activeBaseUrl}${sanitizeUrl(cat.image_url)}`} alt={cat.name} loading="lazy" decoding="async" width="150" height="150" style={{ objectFit: 'cover' }} />
                ) : (
                  <div className="category-icon-placeholder">{cat.name[0]}</div>
                )}
            <span>{getLocalizedField(cat, 'name')}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {isMobile && !hideHeaderFooter && (
        <>
          <div className={`mobile-sidebar ${isMobileMenuOpen ? 'open' : ''}`}>
            <div className="mobile-sidebar-header" style={{ marginBottom: '15px' }}>
          <h3 style={{ margin: 0, color: 'var(--primary-color)', fontSize: '1.4rem' }}>{t('store_name', 'متجر كيدا شوب')}</h3>
          <button className="close-sidebar-btn" aria-label="إغلاق القائمة" onClick={() => setIsMobileMenuOpen(false)}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <div style={{ padding: '0 5px 15px 5px', borderBottom: '1px dashed var(--border-color)', marginBottom: '15px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: 'var(--bg-body)', padding: '5px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <button 
                        onClick={() => handleLanguageChange('ar')} 
                        style={{ flex: 1, padding: '8px 5px', borderRadius: '8px', border: 'none', backgroundColor: activeLang === 'ar' ? 'var(--primary-color)' : 'transparent', color: activeLang === 'ar' ? 'white' : 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.3s' }}
                    >
                        العربية
                    </button>
                    <button 
                        onClick={() => handleLanguageChange('en')} 
                        style={{ flex: 1, padding: '8px 5px', borderRadius: '8px', border: 'none', backgroundColor: activeLang === 'en' ? 'var(--primary-color)' : 'transparent', color: activeLang === 'en' ? 'white' : 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.3s' }}
                    >
                        English
                    </button>
                    <button 
                        onClick={() => handleLanguageChange('ku')} 
                        style={{ flex: 1, padding: '8px 5px', borderRadius: '8px', border: 'none', backgroundColor: activeLang === 'ku' ? 'var(--primary-color)' : 'transparent', color: activeLang === 'ku' ? 'white' : 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.3s' }}
                    >
                        کوردی
                    </button>
                </div>
            </div>

            <div className="mobile-nav-links">
              <Link to="/" className="mobile-nav-link" onClick={() => setIsMobileMenuOpen(false)}>
                <FontAwesomeIcon icon={faHome} />
                <span>{t('nav.home')}</span>
              </Link>
              {categories.map(cat => (
                <Link key={cat.id} to={`/category/${cat.slug || cat.name}`} className="mobile-nav-link" onClick={() => setIsMobileMenuOpen(false)}>
                  {cat.image_url ? (
                    <img src={(sanitizeUrl(cat.image_url).startsWith('http') || sanitizeUrl(cat.image_url).startsWith('data:')) ? sanitizeUrl(cat.image_url) : `${activeBaseUrl}${sanitizeUrl(cat.image_url)}`} alt={cat.name} style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <FontAwesomeIcon icon={categoryIconMap[cat.name] || defaultCategoryIcon} />
                  )}
                  <span>{getLocalizedField(cat, 'name')}</span>
                </Link>
              ))}
            </div>
            
            <div className="mobile-social-links">
              {socialLinks.whatsapp && (
                <a href={sanitizeUrl(`https://api.whatsapp.com/send?phone=${encodeURIComponent(socialLinks.whatsapp)}`)} target="_blank" rel="noopener noreferrer" aria-label="تواصل معنا عبر واتساب" className="mobile-social-link whatsapp">
                  <FontAwesomeIcon icon={faWhatsapp} />
                </a>
              )}
              {socialLinks.facebook && (
                <a href={sanitizeUrl(socialLinks.facebook)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على فيسبوك" className="mobile-social-link facebook">
                  <FontAwesomeIcon icon={faFacebookF} />
                </a>
              )}
              {socialLinks.instagram && (
                <a href={sanitizeUrl(socialLinks.instagram)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على انستغرام" className="mobile-social-link instagram">
                  <FontAwesomeIcon icon={faInstagram} />
                </a>
              )}
              {socialLinks.tiktok && (
                <a href={sanitizeUrl(socialLinks.tiktok)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على تيك توك" className="mobile-social-link tiktok">
                  <FontAwesomeIcon icon={faTiktok} />
                </a>
              )}
            </div>
          </div>
          {isMobileMenuOpen && (
            <div className="mobile-sidebar-overlay" onClick={() => setIsMobileMenuOpen(false)}></div>
          )}
        </>
      )}

      <Suspense fallback={<div style={{ minHeight: '80vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}><LoadingSpinner /></div>}>
      <Routes>
        <Route path="/" element={<ProductList />} />
        <Route path="/category/:categoryName" element={<ProductList categories={categories} />} />
        <Route path="/archived" element={<ProductList showArchived={true} />} />
        <Route path="/product/:id" element={<ProductDetail />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/thank-you" element={<ThankYouPage />} />
        
        {/* 🔴 التعديل الثاني: إضافة مسار صفحة التتبع هنا */}
        <Route path="/track-order" element={<OrderTrackingPage />} /> 
        <Route path="/links" element={<BioPage />} />
        
        <Route path="/account" element={<MyAccountPage />} />
        <Route path="/login" element={<LoginPage />} /> {/* المسار القديم (احتياطي) */}
        <Route path="/admin/login" element={<LoginPage />} /> {/* المسار الجديد المخصص للإدارة */}
        <Route path="/vendor/login" element={<VendorLoginPage />} /> {/* مسار مخصص لدخول التجار */}
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/shipping-policy" element={<ShippingPolicy />} />

        {/* مسارات التاجر المستقلة والمعزولة */}
        <Route path="/vendor-stats" element={<AdminLayout />}>
            <Route index element={<VendorStatsPage />} />
        </Route>
        <Route path="/vendor-products" element={<AdminLayout />}>
            <Route index element={<AdminProductList />} />
            <Route path="new" element={<AddProduct />} />
            <Route path="edit/:id" element={<AddProduct />} />
        </Route>

        <Route path="/kida-secure-panel" element={<AdminLayout />}>
            <Route index element={<Navigate to="stats" replace />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="registrants" element={<RegistrantsPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="products" element={<AdminProductList />} />
            <Route path="products/new" element={<AddProduct />} />
            <Route path="products/edit/:id" element={<AddProduct />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="collections" element={<CollectionsPage />} />
            <Route path="properties" element={<PropertiesPage />} />
            <Route path="gallery" element={<GalleryPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="admins" element={<AdminManagementPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="footer" element={<FooterSettingsPage />} />
            <Route path="coupons" element={<CouponsPage />} />
            <Route path="abandoned-carts" element={<AbandonedCartsPage />} /> {/* 🚀 مسار السلات المتروكة */}
            <Route path="advanced-api" element={<AdvancedAPIPage />} />
            <Route path="notifications" element={<AdminNotificationsPage />} />
            <Route path="expenses" element={<ExpensesPage />} />
        </Route>
        {/* مسار الصفحة غير الموجودة 404 - يجب أن يوضع دائماً في نهاية قائمة الروابط */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>

      {/* إخفاء شريط التنقل السفلي تماماً في صفحة تفاصيل المنتج، صفحة البايو، وصفحة إتمام الطلب */}
      {!hideHeaderFooter && isMobile && !location.pathname.startsWith('/product/') && location.pathname !== '/checkout' && (
        <nav className="mobile-bottom-nav">
      <Link to="/" onClick={handleNavClick} aria-label="الرئيسية" className={`mobile-nav-item ${location.pathname === '/' ? 'active' : ''}`}>
            <FontAwesomeIcon icon={faHome} />
            <span>{t('nav.home')}</span>
          </Link>
      <Link to="/wishlist" onClick={handleNavClick} aria-label="المفضلة" className={`mobile-nav-item ${location.pathname.startsWith('/wishlist') ? 'active' : ''}`}>
            <div className="cart-icon-wrapper">
              <FontAwesomeIcon icon={faHeart} />
            {wishlist.length > 0 && <span className="cart-badge" style={{top: '-8px', right: '-14px', transform: 'scale(0.85)'}}>{wishlist.length}</span>}
            </div>
            <span>{t('nav.wishlist')}</span>
          </Link>
      <button onClick={() => { handleNavClick(); setIsSlideUpCartOpen(true); }} aria-label="السلة" className={`mobile-nav-item ${isSlideUpCartOpen ? 'active' : ''}`} style={{ background: 'none', border: 'none', padding: 0 }}>
            <div className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`}>
              <FontAwesomeIcon icon={faShoppingBag} />
            {cart.length > 0 && <span className="notification-dot-badge" style={{top: '0px', right: '-2px'}}></span>}
            </div>
            <span>{t('nav.cart')}</span>
      </button>
      <Link to="/account" onClick={handleNavClick} aria-label="حسابي" className={`mobile-nav-item ${location.pathname.startsWith('/account') ? 'active' : ''}`}>
            <div className="cart-icon-wrapper">
              <FontAwesomeIcon icon={faUser} />
            {hasNotifications && <span className="notification-dot-badge" style={{top: '-4px', right: '-6px'}}></span>}
            </div>
            <span>{t('nav.account')}</span>
          </Link>
        </nav>
      )}

      {!hideHeaderFooter && (
    <button className={`scroll-to-top-btn ${showScrollTop ? 'show' : ''}`} aria-label="العودة للأعلى" onClick={scrollToTop} title="العودة للأعلى">
          <FontAwesomeIcon icon={faArrowUp} />
        </button>
      )}

      {!hideHeaderFooter && (
      <Suspense fallback={<div style={{ height: '300px' }}></div>}>
        <Footer />
      </Suspense>
      )}

      {/* لوحة السلة المنزلقة (Slide-up Panel) للموبايل */}
      {isMobile && (
          <KidaModal isOpen={isSlideUpCartOpen} onClose={() => setIsSlideUpCartOpen(false)} title="سلة المشتريات 🛍️" maxWidth="100%">
              <Suspense fallback={<LoadingSpinner />}>
                  <CartPage />
              </Suspense>
          </KidaModal>
      )}

      {/* شاشة البداية المتحركة (Animated Splash Screen) */}
      <LazyMotion features={loadFramerFeatures}>
        <AnimatePresence>
          {showWebSplash && (
            <m.div
              initial={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.1, filter: 'blur(10px)' }}
              transition={{ duration: 0.6, ease: 'easeInOut' }}
              style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: isDarkMode ? '#111827' : '#ffffff', zIndex: 99999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
            >
              <m.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.8, ease: "easeOut" }}>
                {storeLogo ? (
                  <img src={sanitizeUrl(storeLogo)} alt="KIDA Logo" fetchpriority="high" decoding="async" style={{ width: '220px', height: 'auto', objectFit: 'contain' }} />
                ) : (
                  <h1 style={{ color: 'var(--primary-color)', fontSize: '3.5rem', margin: 0 }}>كيدا شوب</h1>
                )}
              </m.div>
              {/* شريط التحميل اللطيف */}
              <m.div initial={{ width: 0 }} animate={{ width: '180px' }} transition={{ delay: 0.5, duration: 1.5, ease: "easeInOut" }} style={{ height: '4px', backgroundColor: 'var(--primary-color)', marginTop: '40px', borderRadius: '4px' }} />
            </m.div>
          )}
        </AnimatePresence>
      </LazyMotion>
      </div>
    </HelmetProvider>
  );
}

export default App;
