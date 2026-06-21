// t:\KIDAPro\client\src\AdminLayout.jsx
import { useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faBars, faTimes, faChartLine, faShoppingBag, faBoxOpen, faChevronUp, faChevronDown, faChevronRight, faChevronLeft, faUserTie, faImages, faBell,
  faCog, faBullhorn, faCode, faSignOutAlt, faDesktop, faMobileAlt, faList, faBoxes, faFingerprint,
  faLayerGroup, faCopyright, faBookmark, faSlidersH, faUsers, faNetworkWired, faStar
} from '@fortawesome/free-solid-svg-icons';
import './App.css';
import './admin.css';
import { faTicketAlt, faShoePrints, faMoneyBillWave, faShoppingCart } from '@fortawesome/free-solid-svg-icons';
import { startRegistration } from '@simplewebauthn/browser';
import LoadingSpinner from './LoadingSpinner.jsx';

const AdminLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // حالة القائمة الجانبية للموبايل
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [notification, setNotification] = useState(null);
  const [unreadOrdersCount, setUnreadOrdersCount] = useState(0);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminRole, setAdminRole] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const isInitialLoad = useRef(true); // لمنع تشغيل الصوت عند أول تحديث للصفحة
  const [biometricRegistrationStatus, setBiometricRegistrationStatus] = useState(null);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  useEffect(() => {
      const savedState = localStorage.getItem('adminSidebarCollapsed');
      if (savedState === 'true') setIsDesktopSidebarCollapsed(true);
  }, []);

  const toggleDesktopSidebar = () => {
      const newState = !isDesktopSidebarCollapsed;
      setIsDesktopSidebarCollapsed(newState);
      localStorage.setItem('adminSidebarCollapsed', newState);
  };

  useEffect(() => {
    const checkAuthAndRole = async () => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const currentPath = location.pathname + location.search;
        
        if (!token) {
            if (location.pathname.startsWith('/vendor-')) {
                navigate(`/vendor/login?redirect=${encodeURIComponent(currentPath)}`);
            } else {
                        navigate(`/kida-secure-panel/login?redirect=${encodeURIComponent(currentPath)}`);
            }
            setIsCheckingAuth(false);
            return;
        }

            try {
            // إضافة cache-busting لمنع تداخل الجلسات واسترجاع الرتبة القديمة
            const res = await fetch(`/api/users/me?t=${Date.now()}`, {
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Cache-Control': 'no-cache'
                }
                });
                if (res.ok) {
                    const data = await res.json();
                    const role = data.user?.role || 'admin';
                    setAdminEmail(data.user?.email);
                    setAdminRole(role);
                    setIsAuthenticated(true);
                    
                    // توجيه التاجر مباشرة إلى لوحته الخاصة إذا دخل بالخطأ إلى مسارات المدير
                    if (role === 'vendor' && location.pathname.startsWith('/kida-secure-panel')) {
                        if (location.pathname.includes('/products')) {
                            navigate(location.pathname.replace('/kida-secure-panel/products', '/vendor-products'), { replace: true });
                        } else {
                            navigate('/vendor-stats', { replace: true });
                        }
                    }
            } else {
                localStorage.removeItem('admin_token');
                sessionStorage.removeItem('admin_token');
                if (location.pathname.startsWith('/vendor-')) {
                    navigate('/vendor/login');
                } else {
                        navigate('/kida-secure-panel/login');
                      navigate('/kida-secure-panel/login');
                }
                }
        } catch (e) { 
            console.error('Failed to fetch user', e); 
        } finally {
            setIsCheckingAuth(false);
        }
    };
    checkAuthAndRole();
  }, [navigate, location.pathname, location.search]);

  // جلب عدد الطلبات غير المقروءة ونظام التنبيه الصوتي وإشعارات المتصفح
  useEffect(() => {
    // إيقاف هذه الميزة تماماً للتاجر (لا يحتاج لإشعارات الطلبات العامة)
    if (adminRole === 'vendor' || !adminRole) return;

    let interval;
    
    // طلب إذن الإشعارات من المتصفح (Push Notifications) للمدير
    if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission();
    }

    const fetchUnreadCount = async () => {
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      if (!token) return;
      try {
        const res = await fetch('/api/orders/unread-count', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setUnreadOrdersCount(prevCount => {
            // تشغيل الصوت وإظهار الإشعار الداخلي والخارجي فقط إذا زاد عدد الطلبات الجديدة
            if (!isInitialLoad.current && data.count > prevCount) {
                setNotification({ message: 'تنبيه: وصل طلب جديد! 🎉', link: '/kida-secure-panel/orders' });
                const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                audio.play().catch(e => console.log('يجب التفاعل مع الصفحة (النقر) أولاً لتفعيل الصوت التلقائي'));
                setTimeout(() => setNotification(null), 6000);
                
                // إطلاق إشعار حقيقي في نظام التشغيل (Push Notification) حتى لو كان المتصفح مصغراً
                if ("Notification" in window && Notification.permission === "granted") {
                    try {
                        const sysNotification = new Notification("طلب جديد! - كيدا شوب 🎉", {
                            body: "لقد استلمت للتو طلباً جديداً في المتجر، اضغط هنا لمراجعته.",
                        });
                        sysNotification.onclick = function () {
                            window.focus(); // جلب المتصفح للمقدمة عند الضغط على الإشعار
                            navigate('/kida-secure-panel/orders');
                        };
                    } catch (e) {
                        // PWA/Mobile Chrome يمنع بناء الإشعار مباشرة ويطلب استدعاءه عبر ServiceWorker
                        if (navigator.serviceWorker) {
                            navigator.serviceWorker.ready.then(function(registration) {
                                registration.showNotification("طلب جديد! - كيدا شوب 🎉", {
                                    body: "لقد استلمت للتو طلباً جديداً في المتجر، اضغط هنا لمراجعته.",
                                    data: { url: '/kida-secure-panel/orders' } // 🚀 تمرير الرابط ليلتقطه الـ Service Worker
                                });
                            }).catch(err => console.log('ServiceWorker notification error:', err));
                        }
                    }
                }
            }
            isInitialLoad.current = false;
            return data.count;
          });
        }
      } catch (e) { console.error(e); }
    };
    fetchUnreadCount();
    // فحص الطلبات الجديدة كل 15 ثانية
    interval = setInterval(fetchUnreadCount, 15000);
    return () => clearInterval(interval);
  }, [location.pathname, navigate, adminRole]);

  const handleLogout = async () => {
      localStorage.removeItem('admin_token');
      sessionStorage.removeItem('admin_token');
      if (adminRole === 'vendor') {
          navigate('/vendor/login');
      } else {
          navigate('/kida-secure-panel/login');
      }
  };

  const handleRegisterBiometrics = async () => {
        setBiometricRegistrationStatus({ message: 'جاري طلب معلومات التسجيل...', type: 'info' });
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

            // 1. طلب خيارات التسجيل من الخادم
            const res = await fetch('/api/admin/webauthn/register-request', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('فشل طلب معلومات تسجيل البصمة من الخادم.');
            const options = await res.json();

            // 2. إنشاء الاعتماد باستخدام جهاز المصادقة (البصمة)
            const credential = await startRegistration(options);

            // 3. إرسال الاعتماد الجديد للخادم للتحقق والتخزين
            const verifyRes = await fetch('/api/admin/webauthn/register-verify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(credential)
            });

            if (!verifyRes.ok) {
                const errorData = await verifyRes.json();
                throw new Error(errorData.message || 'فشل الخادم في التحقق من البصمة.');
            }

            setBiometricRegistrationStatus({ message: '✅ تم تسجيل البصمة بنجاح! يمكنك استخدامها للدخول في المرة القادمة.', type: 'success' });

        } catch (err) {
            let errorMessage = 'حدث خطأ غير متوقع.';
            if (err.name === 'InvalidStateError') {
                errorMessage = 'يبدو أن هذا الجهاز/المتصفح قد تم تسجيله بالفعل.';
            } else if (err.name === 'NotAllowedError') {
                errorMessage = 'تم إلغاء عملية تسجيل البصمة.';
            } else {
                errorMessage = err.message;
            }
            setBiometricRegistrationStatus({ message: `❌ ${errorMessage}`, type: 'error' });
        } finally {
            setTimeout(() => setBiometricRegistrationStatus(null), 7000);
        }
    };

  // عرض شاشة تحميل أثناء التحقق من الصلاحيات لمنع ظهور قوائم المدير للتاجر
  if (isCheckingAuth) {
      return (
          <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-body)' }}>
              <LoadingSpinner />
          </div>
      );
  }

  // منع عرض أي محتوى للوحة الإدارة إذا لم يكن المستخدم مصرحاً له
  if (!isAuthenticated) return null;

  return (
    <div className={`admin-container ${isDesktopSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* شريط علوي للموبايل */}
      <div className="admin-mobile-header">
        <button className="admin-menu-toggle" onClick={toggleSidebar}>
          <FontAwesomeIcon icon={faBars} />
        </button>
        <h2>لوحة التحكم</h2>
        <div style={{ width: '24px' }}></div> {/* مسافة وهمية لضمان توسيط العنوان */}
      </div>

      {/* القائمة الجانبية */}
      <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-header" style={{ justifyContent: 'space-between', padding: '05px 20px', alignItems: 'center' }}>
          <h2 className="sidebar-title" style={{fontSize: '1.2rem', margin: 0}}>القائمة</h2>
          <button className="admin-close-sidebar" onClick={closeSidebar}>
            <FontAwesomeIcon icon={faTimes} />
          </button>
          <button className="desktop-sidebar-toggle" onClick={toggleDesktopSidebar} title={isDesktopSidebarCollapsed ? "توسيع القائمة" : "طي القائمة"}>
            <FontAwesomeIcon icon={isDesktopSidebarCollapsed ? faChevronLeft : faChevronRight} />
          </button>
        </div>
        <nav className="admin-sidebar-nav">
          {adminRole !== 'vendor' && (
            <>
              <Link to="/kida-secure-panel/stats" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/stats' ? 'active' : ''}`} onClick={closeSidebar} title="الإحصائيات">
                <FontAwesomeIcon icon={faChartLine} /> <span className="nav-text">الإحصائيات</span>
              </Link>

              <Link to="/kida-secure-panel/expenses" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/expenses' ? 'active' : ''}`} onClick={closeSidebar} title="المصروفات">
                <FontAwesomeIcon icon={faMoneyBillWave} /> <span className="nav-text">سجل المصروفات</span>
              </Link>

              <Link to="/kida-secure-panel/orders" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/orders' ? 'active' : ''}`} onClick={closeSidebar} title="الطلبات">
                <FontAwesomeIcon icon={faShoppingBag} /> <span className="nav-text">الطلبات</span>
                {unreadOrdersCount > 0 && <span className="admin-badge">{unreadOrdersCount}</span>}
              </Link>
            </>
          )}
          
          {adminRole === 'vendor' && (
            <Link to="/vendor-stats" className={`admin-nav-link ${location.pathname === '/vendor-stats' ? 'active' : ''}`} onClick={closeSidebar} title="مبيعاتي">
              <FontAwesomeIcon icon={faChartLine} /> <span className="nav-text">مبيعاتي</span>
            </Link>
          )}
          
          {adminRole === 'vendor' ? (
            <Link to="/vendor-products" className={`admin-nav-link ${location.pathname.startsWith('/vendor-products') ? 'active' : ''}`} onClick={closeSidebar} title="المنتجات">
              <FontAwesomeIcon icon={faBoxOpen} /> <span className="nav-text">المنتجات</span>
            </Link>
          ) : (
            <Link to="/kida-secure-panel/products" className={`admin-nav-link ${location.pathname.startsWith('/kida-secure-panel/products') ? 'active' : ''}`} onClick={closeSidebar} title="المنتجات">
              <FontAwesomeIcon icon={faBoxOpen} /> <span className="nav-text">المنتجات</span>
            </Link>
          )}
          
          {adminRole !== 'vendor' && (
            <>
              <Link to="/kida-secure-panel/inventory" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/inventory' ? 'active' : ''}`} onClick={closeSidebar} title="المخزون">
                <FontAwesomeIcon icon={faBoxes} /> <span className="nav-text">المخزون</span>
              </Link>
              
              <Link to="/kida-secure-panel/categories" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/categories' ? 'active' : ''}`} onClick={closeSidebar} title="الأقسام">
                <FontAwesomeIcon icon={faLayerGroup} /> <span className="nav-text">الأقسام</span>
              </Link>
              
              <Link to="/kida-secure-panel/collections" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/collections' ? 'active' : ''}`} onClick={closeSidebar} title="التصنيفات">
                <FontAwesomeIcon icon={faBookmark} /> <span className="nav-text">التصنيفات والبراندات</span>
              </Link>
              
              <Link to="/kida-secure-panel/properties" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/properties' ? 'active' : ''}`} onClick={closeSidebar} title="السمات والمقاسات">
                <FontAwesomeIcon icon={faSlidersH} /> <span className="nav-text">السمات والمقاسات</span>
              </Link>
            </>
          )}

          {adminRole !== 'vendor' && (
            <>
              <Link to="/kida-secure-panel/gallery" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/gallery' ? 'active' : ''}`} onClick={closeSidebar} title="معرض الصور">
                <FontAwesomeIcon icon={faImages} /> <span className="nav-text">معرض الصور</span>
              </Link>

              <Link to="/kida-secure-panel/coupons" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/coupons' ? 'active' : ''}`} onClick={closeSidebar} title="الكوبونات">
                <FontAwesomeIcon icon={faTicketAlt} /> <span className="nav-text">الكوبونات</span>
              </Link>

              <Link to="/kida-secure-panel/registrants" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/registrants' ? 'active' : ''}`} onClick={closeSidebar} title="الزبائن والمسجلين">
                <FontAwesomeIcon icon={faUsers} /> <span className="nav-text">الزبائن والمسجلين</span>
              </Link>

              <Link to="/kida-secure-panel/settings" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/settings' ? 'active' : ''}`} onClick={closeSidebar} title="الإعدادات العامة">
                <FontAwesomeIcon icon={faCog} /> <span className="nav-text">الإعدادات العامة</span>
              </Link>
              
              <Link to="/kida-secure-panel/admins" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/admins' ? 'active' : ''}`} onClick={closeSidebar} title="إدارة الحسابات">
                <FontAwesomeIcon icon={faUserTie} /> <span className="nav-text">إدارة الحسابات</span>
              </Link>

              <Link to="/kida-secure-panel/reviews" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/reviews' ? 'active' : ''}`} onClick={closeSidebar} title="التقييمات">
                <FontAwesomeIcon icon={faStar} /> <span className="nav-text">التقييمات والمراجعات</span>
              </Link>

              <Link to="/kida-secure-panel/footer" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/footer' ? 'active' : ''}`} onClick={closeSidebar} title="الفوتر">
                <FontAwesomeIcon icon={faShoePrints} /> <span className="nav-text">الفوتر</span>
              </Link>

              <Link to="/kida-secure-panel/notifications" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/notifications' ? 'active' : ''}`} onClick={closeSidebar} title="إرسال إشعارات">
                <FontAwesomeIcon icon={faBell} /> <span className="nav-text">إرسال إشعارات</span>
              </Link>
              
              <Link to="/kida-secure-panel/advanced-api" className={`admin-nav-link ${location.pathname === '/kida-secure-panel/advanced-api' ? 'active' : ''}`} onClick={closeSidebar} title="API المتقدم">
                <FontAwesomeIcon icon={faNetworkWired} /> <span className="nav-text">API المتقدم</span>
              </Link>
            </>
          )}

          {/* قسم إدارة البصمة */}
          {adminRole !== 'vendor' && (
              <div style={{
                  padding: '10px',
                  margin: '10px 0',
                  borderTop: '1px solid var(--border-color)',
                  borderBottom: '1px solid var(--border-color)',
                  backgroundColor: 'var(--hover-bg)'
              }}>
                  <button onClick={handleRegisterBiometrics} className="admin-nav-link biometric-btn" style={{ width: '100%', justifyContent: 'center', padding: '10px', backgroundColor: 'var(--primary-color)', color: 'white' }} title="تفعيل الدخول بالبصمة">
                      <FontAwesomeIcon icon={faFingerprint} />
                      <span className="nav-text" style={{ marginRight: '8px' }}>تفعيل الدخول بالبصمة</span>
                  </button>
                  {biometricRegistrationStatus && (
                      <p className="nav-text" style={{
                          fontSize: '0.85rem',
                          textAlign: 'center',
                          marginTop: '10px',
                          color: biometricRegistrationStatus.type === 'error' ? '#e74c3c' : (biometricRegistrationStatus.type === 'success' ? '#27ae60' : 'var(--text-main)')
                      }}>{biometricRegistrationStatus.message}</p>
                  )}
              </div>
          )}
          {/* عرض الحساب الحالي */}
          {adminEmail && (
            <div className="account-info-text" style={{ 
              marginTop: 'auto', 
              padding: '10px 0', 
              borderTop: '1px solid var(--border-color)', 
              textAlign: 'center', 
              direction: 'ltr', 
              fontSize: '0.85rem', 
              color: 'var(--text-main)', 
              fontWeight: 'bold',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}>
              <FontAwesomeIcon icon={faUserTie} style={{ color: 'var(--primary-color)', fontSize: '1.1rem' }} />
              <span className="nav-text">{adminEmail}</span>
            </div>
          )}

          <button onClick={handleLogout} className="admin-nav-link logout-btn" title="تسجيل الخروج" style={{ width: '100%', textAlign: 'right', cursor: 'pointer', marginTop: adminEmail ? '0' : 'auto' }}>
            <FontAwesomeIcon icon={faSignOutAlt} /> <span className="nav-text">تسجيل الخروج</span>
          </button>

          <Link to="/" target="_blank" rel="noopener noreferrer" className="admin-nav-link return-btn" title="العودة للمتجر">
            <FontAwesomeIcon icon={faDesktop} /> <span className="nav-text">العودة للمتجر</span>
          </Link>
        </nav>
      </aside>

      {/* خلفية معتمة عند فتح القائمة في الموبايل */}
      {isSidebarOpen && <div className="admin-sidebar-overlay" onClick={closeSidebar}></div>}

      {/* منطقة المحتوى المتغير */}
      <main className="admin-content">
        <div className="content-preview-wrapper">
            <Outlet />
        </div>
      </main>

      {/* عرض الإشعار المنبثق */}
      {notification && (
        <div className="toast-notification" style={{ backgroundColor: '#2c3e50', cursor: 'pointer', bottom: '20px' }} onClick={() => navigate(notification.link)}>
            <FontAwesomeIcon icon={faBullhorn} style={{ marginLeft: '10px' }} />
            {notification.message}
        </div>
      )}
    </div>
  );
};

export default AdminLayout;
