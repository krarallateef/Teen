import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPrint, faSignOutAlt, faPhone, faUserEdit, faSave, faTimes, faBoxOpen, faShoppingBag, faMoneyBillWave, faStar, faPen, faShieldAlt, faClock, faCog, faTruck, faCheckCircle, faBan, faBell, faBellSlash, faMoon, faSun, faDownload, faCopy, faSyncAlt, faChevronDown, faChevronUp, faTrash, faMapMarkerAlt, faPlus, faHome, faTicketAlt, faHeadset, faQuestionCircle, faExchangeAlt, faRulerCombined, faInfoCircle, faChevronRight, faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { faStar as farStar, faMap as farMap, faCreditCard as farCreditCard, faComments as farComments, faClipboard as farClipboard } from '@fortawesome/free-regular-svg-icons';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';
import { useCart } from './context/CartContext.jsx';
import { useTheme } from './context/ThemeContext.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import { safeParseItems, escapeHTML, sanitizeUrl } from './helpers.js';
import { useProductsDict } from './context/ProductsDictContext.jsx';
import DOMPurify from 'dompurify';
import KidaModal from './components/KidaModal.jsx';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';

const governoratesList = [
    "بغداد", "البصرة", "نينوى", "أربيل", "النجف", "ذي قار", "كركوك", 
    "الأنبار", "ديالى", "بابل", "واسط", "القادسية", "السليمانية", 
    "صلاح الدين", "المثنى", "ميسان", "كربلاء", "دهوك"
];

const MyAccountPage = () => {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [phone, setPhone] = useState(() => {
        try { return localStorage.getItem('customer_phone') || ''; } catch (e) { return ''; }
    });
    const [savedOrderId, setSavedOrderId] = useState(() => {
        try { return localStorage.getItem('customer_latest_order') || ''; } catch (e) { return ''; }
    });
    const [inputPhone, setInputPhone] = useState('');
    const [inputOrderId, setInputOrderId] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [logo, setLogo] = useState('');
    const [invoiceOrder, setInvoiceOrder] = useState(null);
    const { addToCart } = useCart();
    const { isDarkMode, toggleTheme } = useTheme();
    const { productsDict } = useProductsDict(); // استخدام السياق الموحد لصور المنتجات
    const [isPushEnabled, setIsPushEnabled] = useState(true);
    const { t, i18n } = useTranslation();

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
    
    const getOrderTotal = (o) => {
        if (!o) return 0;
        const val = o.total_amount ?? o.total ?? o.totalAmount;
        if (val !== undefined && val !== null && val !== '') {
            const clean = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '');
            const num = parseFloat(clean);
            if (!isNaN(num)) return num;
        }
        const items = o.parsedItems || safeParseItems(o.items || o.cart || o.order_items || o.products);
        let sum = 0;
        items.forEach(i => {
            const p = i.variant?.sale_price > 0 && i.variant?.sale_price < i.variant?.selling_price ? i.variant.sale_price : (i.variant?.selling_price || i.price || 0);
            sum += Number(p) * (i.quantity || 1);
        });
        return sum > 0 ? sum + 5000 : 0;
    };

    // حالة بيانات العنوان والاتصال
    const [addresses, setAddresses] = useState(() => {
        try {
            const saved = localStorage.getItem('customer_addresses');
            if (saved) return JSON.parse(saved);
            const oldGov = localStorage.getItem('customer_governorate');
            const oldLand = localStorage.getItem('customer_landmark');
            if (oldGov || oldLand) return [{ id: 'default', governorate: oldGov || '', landmark: oldLand || '', isDefault: true }];
            return [];
        } catch (e) { return []; }
    });
    const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
    const [addressFormData, setAddressFormData] = useState({ id: null, governorate: '', landmark: '', isDefault: false });
    const [expandedOrderId, setExpandedOrderId] = useState(null);
    const [whatsappNumber, setWhatsappNumber] = useState('');
    const [activeTab, setActiveTab] = useState('orders');
    const [isMobileDetailView, setIsMobileDetailView] = useState(false);

    useEffect(() => {
        if (orders.length > 0 && expandedOrderId === null) {
            setExpandedOrderId(orders[0].id);
        }
    }, [orders]);

    useEffect(() => {
        if (phone && savedOrderId) {
            fetchOrders(phone, savedOrderId);
        }
        fetchLogo();
    }, [phone, savedOrderId]);

    useEffect(() => {
        const checkPushStatus = async () => {
            try {
                if (Capacitor.isNativePlatform()) {
                    const OS = window.plugins?.OneSignal;
                    if (OS && OS.User && OS.User.pushSubscription) {
                        const enabled = await OS.User.pushSubscription.getOptedInAsync();
                        setIsPushEnabled(enabled);
                    }
                } else {
                    const OneSignal = (await import('react-onesignal')).default;
                    if (OneSignal.User && OneSignal.User.pushSubscription) {
                        const enabled = OneSignal.User.pushSubscription.optedIn;
                        setIsPushEnabled(enabled);
                    }
                }
            } catch (e) {
                console.error("Error checking push status:", e);
            }
        };
        setTimeout(checkPushStatus, 1500);
    }, []);

    const togglePushNotifications = async () => {
        try {
            const newValue = !isPushEnabled;
            // تحديث الواجهة وتغيير أيقونة الجرس فوراً لضمان استجابة سريعة
            setIsPushEnabled(newValue);

            if (Capacitor.isNativePlatform()) {
                const OS = window.plugins?.OneSignal;
                if (OS && OS.User && OS.User.pushSubscription) {
                    if (newValue) await OS.User.pushSubscription.optIn();
                    else await OS.User.pushSubscription.optOut();
                }
            } else {
                const OneSignal = (await import('react-onesignal')).default;
                if (OneSignal && OneSignal.User && OneSignal.User.pushSubscription) {
                    if (newValue) await OneSignal.User.pushSubscription.optIn();
                    else await OneSignal.User.pushSubscription.optOut();
                }
            }
            
            // عرض إشعار لطيف يؤكد العملية
            if (newValue) toast.success(t('account.notifications_enabled', 'تم تفعيل الإشعارات بنجاح 🔔'), { position: "top-center", autoClose: 2000 });
            else toast.info(t('account.notifications_disabled', 'تم إيقاف الإشعارات 🔕'), { position: "top-center", autoClose: 2000 });
        } catch (e) {
            console.error("Error toggling push notifications:", e);
        }
    };

    const fetchLogo = async () => {
        try {
            const res = await fetch('/api/settings');
            const data = await res.json();
            if (data.store_logo) setLogo(data.store_logo);
            if (data.social_whatsapp) setWhatsappNumber(data.social_whatsapp);
        } catch (err) {
            console.error(err);
        }
    };


    // مزامنة العناوين تلقائياً من آخر طلب إذا كانت القائمة فارغة
    useEffect(() => {
        if (orders.length > 0 && addresses.length === 0) {
            const latestOrder = orders[0];
            if (latestOrder.governorate || latestOrder.landmark) {
                const newAddr = {
                    id: Date.now().toString(),
                    governorate: latestOrder.governorate || '',
                    landmark: latestOrder.landmark || '',
                    isDefault: true
                };
                setAddresses([newAddr]);
                try {
                    localStorage.setItem('customer_addresses', JSON.stringify([newAddr]));
                    // للحفاظ على توافق صفحة الدفع
                    localStorage.setItem('customer_governorate', newAddr.governorate);
                    localStorage.setItem('customer_landmark', newAddr.landmark);
                } catch (e) {}
            }
        }
    }, [orders]);

    const fetchOrders = async (phoneNumber, orderId) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/orders/track?phone=${encodeURIComponent(phoneNumber)}&orderId=${encodeURIComponent(orderId)}&all=true`);
            if (res.ok) {
                const data = await res.json();
                // 🛡️ تحسين الأداء: فك تشفير المنتجات مسبقاً مرة واحدة
                const preParsedData = data.map(order => ({
                    ...order,
                    parsedItems: safeParseItems(order.items || order.cart || order.order_items || order.products)
                }));
                setOrders(preParsedData);
            } else {
                const err = await res.json();
                setError(err.message || 'بيانات التحقق غير مطابقة، يرجى التأكد من رقم الهاتف ورقم الطلب.');
                setPhone('');
                setSavedOrderId('');
                try {
                    localStorage.removeItem('customer_phone');
                    localStorage.removeItem('customer_latest_order');
                } catch (e) {}
            }
        } catch (err) {
            console.error(err);
            setError('فشل الاتصال بالخادم، يرجى المحاولة لاحقاً.');
            setPhone('');
            setSavedOrderId('');
            try {
                localStorage.removeItem('customer_phone');
                localStorage.removeItem('customer_latest_order');
            } catch (e) {}
        } finally {
            setLoading(false);
        }
    };
    
    const handleOpenAddAddress = () => {
        setAddressFormData({ id: null, governorate: '', landmark: '', isDefault: addresses.length === 0 });
        setIsAddressModalOpen(true);
    };

    const handleOpenEditAddress = (addr) => {
        setAddressFormData({ ...addr });
        setIsAddressModalOpen(true);
    };

    const handleDeleteAddress = async (id) => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: t('account.delete_address_title', 'حذف العنوان؟'), 
            text: t('account.delete_address_desc', 'هل أنت متأكد من حذف هذا العنوان؟'), 
            icon: 'warning',
            showCancelButton: true, confirmButtonText: t('account.yes_delete', 'نعم، احذف'), 
            cancelButtonText: t('account.undo', 'تراجع'), confirmButtonColor: '#e74c3c'
        });
        if (result.isConfirmed) {
            const newAddrs = addresses.filter(a => a.id !== id);
            if (newAddrs.length > 0 && !newAddrs.some(a => a.isDefault)) newAddrs[0].isDefault = true;
            setAddresses(newAddrs);
            localStorage.setItem('customer_addresses', JSON.stringify(newAddrs));
            if (newAddrs.length > 0 && newAddrs.some(a => a.isDefault)) {
                const def = newAddrs.find(a => a.isDefault);
                localStorage.setItem('customer_governorate', def.governorate);
                localStorage.setItem('customer_landmark', def.landmark);
            }
            toast.success(t('account.address_deleted', 'تم حذف العنوان بنجاح'));
        }
    };

    const handleSetDefaultAddress = (id) => {
        const newAddrs = addresses.map(a => ({ ...a, isDefault: a.id === id }));
        setAddresses(newAddrs);
        localStorage.setItem('customer_addresses', JSON.stringify(newAddrs));
        const def = newAddrs.find(a => a.isDefault);
        localStorage.setItem('customer_governorate', def.governorate);
        localStorage.setItem('customer_landmark', def.landmark);
        toast.success(t('account.address_default_set', 'تم تعيين العنوان كافتراضي 📍'));
    };

    const handleSaveAddress = (e) => {
        e.preventDefault();
        let newAddrs = [...addresses];
        if (addressFormData.id) {
            newAddrs = newAddrs.map(a => a.id === addressFormData.id ? { ...addressFormData } : a);
        } else {
            newAddrs.push({ ...addressFormData, id: Date.now().toString() });
        }
        if (addressFormData.isDefault) newAddrs = newAddrs.map(a => ({ ...a, isDefault: a.id === addressFormData.id }));
        setAddresses(newAddrs);
        try {
            localStorage.setItem('customer_addresses', JSON.stringify(newAddrs));
            if (addressFormData.isDefault) {
                localStorage.setItem('customer_governorate', addressFormData.governorate);
                localStorage.setItem('customer_landmark', addressFormData.landmark);
            }
        } catch (e) {}
        setIsAddressModalOpen(false);
        toast.success(t('account.address_saved', 'تم حفظ العنوان بنجاح ✅'));
    };

    // دالة التعرف التلقائي على تفاصيل العنوان (أقرب نقطة دالة)
    const detectLocationDetails = async (e) => {
        e.preventDefault();
        if (!navigator.geolocation) {
            toast.error(t('account.geo_not_supported', 'المتصفح الخاص بك لا يدعم تحديد الموقع.'));
            return;
        }
        
        const toastId = toast.loading(t('account.geo_locating', 'جاري تحديد موقعك بدقة...'));
        
        navigator.geolocation.getCurrentPosition(async (position) => {
            try {
                const { latitude, longitude } = position.coords;
                // استخدام Nominatim باللغة العربية مع زوم 18 للحصول على تفاصيل الشارع والحي
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=ar`);
                const data = await res.json();
                
                if (data && data.address) {
                    const addr = data.address;
                    // تجميع تفاصيل العنوان (الحي، الشارع، المنطقة)
                    const details = [addr.neighbourhood, addr.suburb, addr.road, addr.city_district, addr.city].filter(Boolean);
                    const uniqueDetails = [...new Set(details)];
                    
                    if (uniqueDetails.length > 0) {
                        const landmarkStr = uniqueDetails.join('، ');
                        setAddressFormData(prev => ({ ...prev, landmark: prev.landmark ? `${prev.landmark} - ${landmarkStr}` : landmarkStr }));
                        toast.update(toastId, { render: t('account.geo_success', 'تم تحديد الموقع: {{location}} 📍', { location: landmarkStr }), type: "success", isLoading: false, autoClose: 3000 });
                    } else {
                        toast.update(toastId, { render: t('account.geo_warning', 'لم نتمكن من تحديد تفاصيل دقيقة، يرجى إدخالها يدوياً.'), type: "warning", isLoading: false, autoClose: 4000 });
                    }
                } else {
                    toast.update(toastId, { render: t('account.geo_error', 'لم نتمكن من جلب العنوان، يرجى المحاولة لاحقاً.'), type: "error", isLoading: false, autoClose: 3000 });
                }
            } catch (err) {
                toast.update(toastId, { render: t('account.geo_fetch_error', 'حدث خطأ أثناء جلب الموقع.'), type: "error", isLoading: false, autoClose: 3000 });
            }
        }, (error) => {
            toast.update(toastId, { render: t('account.geo_permission_error', 'يرجى السماح بالوصول للموقع للمتابعة.'), type: "error", isLoading: false, autoClose: 3000 });
        }, { enableHighAccuracy: true, timeout: 10000 });
    };

    const handleReorder = async (order) => {
        const items = order.parsedItems || [];
        if (!items || items.length === 0) return;

        const toastId = toast.loading(t('account.checking_availability', 'جاري التحقق من توفر المنتجات...'));

        try {
            // استخراج معرفات المنتجات الفريدة الموجودة في الطلب
            const uniqueProductIds = [...new Set(items.map(item => item.product?.id || item.product_id).filter(Boolean))];
            
            // جلب المنتجات للتحقق من المخزون بطلب مجمع واحد
            const res = await fetch('/api/products/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids: uniqueProductIds })
            });
            const currentProducts = res.ok ? await res.json() : [];

            let addedCount = 0;
            let outOfStockCount = 0;
            let partialStockCount = 0;

            items.forEach(item => {
                const variantId = item.variant?.id || item.variant_id;
                
                if (variantId) {
                    let realProduct = null;
                    let realVariant = null;

                    for (const p of currentProducts) {
                        if (p.variants && Array.isArray(p.variants)) {
                            const v = p.variants.find(v => String(v.id) === String(variantId));
                            if (v) {
                                realProduct = p;
                                realVariant = v;
                                break;
                            }
                        }
                    }

                    if (realProduct && realVariant) {
                        const requestedQty = item.quantity || 1;
                        const availableQty = parseInt(realVariant.stock_quantity) || 0;

                        if (availableQty >= requestedQty) {
                            addToCart(realProduct, realVariant, requestedQty);
                            addedCount++;
                        } else if (availableQty > 0) {
                            addToCart(realProduct, realVariant, availableQty);
                            addedCount++;
                            partialStockCount++;
                        } else {
                            outOfStockCount++;
                        }
                    } else {
                        outOfStockCount++;
                    }
                }
            });

            toast.dismiss(toastId);

            if (addedCount > 0) {
                if (outOfStockCount > 0 || partialStockCount > 0) {
                    toast.warning(t('account.partial_added', 'تمت إضافة المتاح للسلة 🛒. بعض المنتجات نفذت كميتها أو لم تتوفر بالكامل ⚠️'));
                } else {
                    toast.success(t('account.all_added', 'تمت إضافة {{count}} منتج إلى السلة بنجاح 🛒', { count: addedCount }));
                }
                navigate('/cart');
            } else if (outOfStockCount > 0) {
                toast.error(t('account.all_out_of_stock', 'نعتذر، جميع المنتجات في هذا الطلب قد نفذت كميتها من المخزون 😔'));
            } else {
                toast.info(t('account.cannot_reorder', 'عذراً، لا يمكن إعادة طلب هذه المنتجات حالياً ⚠️'));
            }

        } catch (err) {
            toast.dismiss(toastId);
            toast.error(t('account.stock_check_error', 'حدث خطأ أثناء التحقق من المخزون.'));
        }
    };

    const handleCancelOrder = async (order) => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: t('account.cancel_title', 'إلغاء الطلب؟'),
            text: t('account.cancel_desc', 'هل أنت متأكد من رغبتك في إلغاء هذا الطلب نهائياً؟'),
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: t('account.yes_cancel', 'نعم، إلغاء'),
            cancelButtonText: t('account.undo', 'تراجع'),
            confirmButtonColor: '#e74c3c'
        });

        if (result.isConfirmed) {
            try {
                const res = await fetch('/api/orders/cancel', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: order.customer_phone || order.customerNumber || phone, orderId: order.id })
                });

                if (res.ok) {
                    toast.success(t('account.cancel_success', 'تم إلغاء الطلب بنجاح ❌'));
                    fetchOrders(phone, savedOrderId);
                } else {
                    const data = await res.json();
                    toast.error(data.message || t('account.cancel_failed', 'فشل إلغاء الطلب'));
                }
            } catch (e) {
                toast.error(t('account.connection_error', 'حدث خطأ في الاتصال'));
            }
        }
    };

    const getStatusStyles = (status) => {
        const s = (status || '').trim();
        if (s.includes('استلام') || s.includes('مكتمل')) return { color: '#27ae60', bg: '#eafaf1', pulse: 'rgba(39, 174, 96, 0.5)' };
        if (s.includes('تسليم') || s.includes('توصيل') || s.includes('طريق') || s.includes('شحن')) return { color: '#3498db', bg: '#ebf5fb', pulse: 'rgba(52, 152, 219, 0.5)' };
        if (s.includes('تجهيز') || s.includes('معالجة')) return { color: '#f39c12', bg: '#fdf2e9', pulse: 'rgba(243, 156, 18, 0.5)' };
        if (s.includes('رفض') || s.includes('ملغي')) return { color: '#e74c3c', bg: '#fdedec', pulse: 'rgba(231, 76, 60, 0.5)' };
        return { color: '#f1c40f', bg: '#fef9e7', pulse: 'rgba(241, 196, 15, 0.6)' };
    };

    // دالة ذكية لرسم شريط التقدم المرئي بناءً على حالة الطلب
    const renderOrderProgress = (status) => {
        const steps = [
            { id: 'pending', label: t('tracking.step_pending', 'تأكيد الطلب'), icon: faClock },
            { id: 'processing', label: t('tracking.step_processing', 'قيد التجهيز'), icon: faCog },
            { id: 'handed_over', label: t('tracking.step_handed_over', 'شركة التوصيل'), icon: faBoxOpen },
            { id: 'shipping', label: t('tracking.step_shipping', 'في الطريق'), icon: faTruck },
            { id: 'completed', label: t('tracking.step_completed', 'تم الاستلام'), icon: faCheckCircle }
        ];

        const safeStatus = (status || '').trim();
        let currentIndex = 0;
        if (safeStatus.includes('استلام') || safeStatus.includes('مكتمل')) currentIndex = 4;
        else if (safeStatus.includes('طريق')) currentIndex = 3;
        else if (safeStatus.includes('تسليم') || safeStatus.includes('توصيل') || safeStatus.includes('شحن')) currentIndex = 2;
        else if (safeStatus.includes('تجهيز') || safeStatus.includes('معالجة')) currentIndex = 1;
        else if (safeStatus.includes('تأكيد') || safeStatus.includes('جديد')) currentIndex = 0;
        else return (
            <div style={{ padding: '15px', backgroundColor: '#fef2f2', color: '#dc2626', borderRadius: '12px', textAlign: 'center', fontWeight: 'bold', margin: '20px 0', border: '1px dashed #fecaca' }}>
                <FontAwesomeIcon icon={faBan} style={{ marginLeft: '8px', fontSize: '1.2rem' }} />
                {status || t('tracking.rejected_or_cancelled', 'تم رفض الطلب أو إلغاؤه')}
            </div>
        );

        const currentStyles = getStatusStyles(safeStatus);

        return (
            <div className="order-tracking-progress" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px', marginBottom: '30px', position: 'relative' }}>
                {steps.map((step, index) => {
                    const isCompleted = index <= currentIndex;
                    const isCurrent = index === currentIndex;
                    return (
                        <div key={step.id} className="tracking-step-item">
                            {index < steps.length && index > 0 && (
                                <div className="tracking-connector" style={{ backgroundColor: isCompleted ? currentStyles.color : 'var(--border-color)' }}></div>
                            )}
                            <div 
                                className="tracking-icon-circle"
                                style={{ 
                                backgroundColor: isCompleted ? currentStyles.color : 'var(--bg-card)', 
                                color: isCompleted ? '#fff' : '#9ca3af',
                                borderColor: isCompleted ? currentStyles.color : 'var(--border-color)',
                                '--pulse-color': currentStyles.pulse,
                                animation: isCurrent ? 'pulse-tracking 2s infinite' : 'none'
                                }}>
                                <FontAwesomeIcon icon={step.icon} />
                            </div>
                            <span className="tracking-step-label" style={{ color: isCompleted ? currentStyles.color : '#9ca3af' }}>
                                {step.label}
                            </span>
                        </div>
                    );
                })}
            </div>
        );
    };

    const handlePrintOrder = (order) => {
        setInvoiceOrder(order);
    };

    const executePrint = () => {
        const order = invoiceOrder;
        if (!order) return;
        
        const appUrl = encodeURIComponent(`https://play.google.com/store/apps/details?id=com.kida_iq.shop.official`);
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${appUrl}`;

        const printWindow = window.open('', '', 'width=800,height=600');
        
        const htmlContent = `
            <html dir="${i18n.language === 'en' ? 'ltr' : 'rtl'}">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>${t('account.invoice_title')}_${escapeHTML(String(order.id))}</title>
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 20px; direction: ${i18n.language === 'en' ? 'ltr' : 'rtl'}; text-align: ${i18n.language === 'en' ? 'left' : 'right'}; }
                        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
                        .info-section { margin-bottom: 20px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 15px; }
                        .info-section > div { text-align: ${i18n.language === 'en' ? 'left' : 'right'}; flex: 1; min-width: 200px; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; direction: ${i18n.language === 'en' ? 'ltr' : 'rtl'}; }
                        th, td { border: 1px solid #ddd; padding: 10px; text-align: ${i18n.language === 'en' ? 'left' : 'right'}; }
                        th { background-color: #f4f4f4; }
                        .total-section { margin-top: 20px; text-align: ${i18n.language === 'en' ? 'right' : 'left'}; font-size: 1.2rem; font-weight: bold; direction: ${i18n.language === 'en' ? 'ltr' : 'rtl'}; }
                        @media print { .no-print { display: none !important; } }
                        @media (max-width: 600px) {
                            body { padding: 10px; font-size: 0.9rem; }
                            th, td { padding: 6px 4px; font-size: 0.8rem; }
                            .product-img { width: 35px !important; height: 35px !important; }
                            .total-section { font-size: 1rem; }
                        }
                    </style>
                </head>
                <body>
                    <button id="close-invoice-btn" class="no-print" style="width: 100%; padding: 15px; background-color: #e74c3c; color: white; border: none; border-radius: 8px; font-size: 1.1rem; font-weight: bold; margin-bottom: 20px; cursor: pointer; box-shadow: 0 4px 10px rgba(231,76,60,0.3);">${t('account.close_invoice')}</button>
                    <div class="header">
                        ${logo ? `<img src="${escapeHTML(sanitizeUrl(logo))}" alt="Logo" style="height: 80px; margin-bottom: 10px;" />` : ''}
                        <p>${t('account.invoice_title')}</p>
                    </div>
                    <div class="info-section">
                        <div>
                            <p><strong>${t('account.order_no_label')}</strong> #${escapeHTML(String(order.id))}</p>
                            <p><strong>${t('account.date')}</strong> <span dir="ltr">${order.created_at ? new Date(order.created_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric' }) : ''}</span></p>
                            <p><strong>${t('account.status')}</strong> ${escapeHTML(order.status || '')}</p>
                        </div>
                        <div>
                            <p><strong>${t('account.customer')}</strong> ${escapeHTML(order.customer_phone)}</p>
                            <p><strong>${t('account.address')}</strong> ${escapeHTML(order.governorate)}، ${escapeHTML(order.landmark)}</p>
                            <p><strong>${t('account.payment_method')}</strong> ${order.payment_method === 'zain_cash' ? t('account.zain_cash') : t('account.cash_on_delivery')}</p>
                            ${order.notes ? `<p><strong>${t('account.notes')}</strong> ${escapeHTML(order.notes)}</p>` : ''}
                        </div>
                    </div>
                    
                    <table>
                        <thead>
                            <tr>
                                <th>${t('account.product_details')}</th>
                                <th>${t('account.quantity')}</th>
                                <th>${t('account.price')}</th>
                                <th>${t('account.total')}</th>
                            </tr>
                        </thead>
                        <tbody>
                        ${(() => {
                            let subtotal = 0;
                            const itemsHtml = (order.parsedItems || []).map(item => {
                            const productName = item.product?.name || item.product_name || item.name || 'منتج';
                                    const details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value).join(' - ')) : item.variant_details || '-';
                            const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                            const qty = item.quantity || 1;
                            subtotal += Number(price) * qty;
                            const productId = String(item.product?.id || item.product_id || '');
                            const variantId = String(item.variant?.id || item.variant_id || '');
                            const sku = String(item.variant?.sku || item.sku || item.product?.sku || item.product_sku || '');
                            let imgUrl = item.variant?.image_url || item.product?.image_url || (item.product?.images && item.product.images[0]) || item.image_url || item.product_image || item.image;
                            
                            if (!imgUrl || imgUrl.includes('placehold.co')) {
                                imgUrl = (productId && variantId && productsDict[`${productId}-${variantId}`]) || 
                                         (sku && productsDict[sku]) || 
                                         (variantId && productsDict[variantId]) || 
                                         (productId && productsDict[productId]) || 
                                         'https://placehold.co/50x50';
                            }
                            return `
                                <tr>
                                <td>
                                    <div style="display: flex; align-items: center; gap: 10px;">
                                                <img src="${escapeHTML(sanitizeUrl(imgUrl))}" alt="${escapeHTML(productName)}" class="product-img" style="width: 45px; height: 45px; object-fit: cover; border-radius: 6px; border: 1px solid #eee;" />
                                        <div>
                                            <div style="font-weight: bold;">${escapeHTML(productName)}</div>
                                            ${productId ? `<a href="https://kida-iq.app/product/${escapeHTML(productId)}" target="_blank" style="font-size: 0.85rem; color: #3498db; text-decoration: none; display: block; margin-top: 4px;">رابط المنتج 🔗</a>` : ''}
                                        </div>
                                    </div>
                                </td>
                                <td>${escapeHTML(String(qty))}</td>
                                <td>${escapeHTML(String(Number(price).toLocaleString()))} ${t('account.iqd')}</td>
                                <td>${escapeHTML(String((Number(price) * qty).toLocaleString()))} ${t('account.iqd')}</td>
                                </tr>
                            `}).join('');
                            
                            const total = getOrderTotal(order);
                            const shippingOrDiscount = total - subtotal;
                            
                            let hasFreeShipping = false;
                            const itemsToPrintForCheck = order.parsedItems || [];
                            itemsToPrintForCheck.forEach(item => {
                                let settings = item.product?.settings;
                                if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch(e) {} }
                                if (settings && (settings.free_shipping === true || settings.free_shipping === 'true')) hasFreeShipping = true;
                            });
                            
                            let shippingText = '';
                            if (shippingOrDiscount < 0) {
                                shippingText = `<span dir="ltr" style="color: #e74c3c; direction: ltr; font-weight: bold;">${escapeHTML(String(shippingOrDiscount.toLocaleString()))}</span> ${t('account.iqd', 'د.ع')}`;
                            } else if (shippingOrDiscount === 0 || hasFreeShipping) {
                                shippingText = `<span style="color: #27ae60; font-weight: bold;">${t('account.free_shipping', 'مجاني')}</span>`;
                            } else {
                                shippingText = `<span dir="ltr">+${escapeHTML(String(shippingOrDiscount.toLocaleString()))}</span> ${t('account.iqd', 'د.ع')}`;
                            }
                            
                            return itemsHtml + `
                                </tbody>
                                </table>
                                <div class="total-section" style="margin-top: 20px; text-align: left;">
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">${t('account.subtotal', 'المجموع الفرعي:')} ${escapeHTML(String(subtotal.toLocaleString()))} ${t('account.iqd', 'د.ع')}</p>
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">${t('account.shipping_fees', 'أجور التوصيل / خصومات:')} ${shippingText}</p>
                                    <p style="margin: 10px 0 0 0; padding-top: 10px; border-top: 2px dashed #ddd; font-size: 1.3rem; font-weight: bold;">${t('account.grand_total', 'المجموع الكلي:')} ${escapeHTML(String(total.toLocaleString()))} ${t('account.iqd', 'د.ع')}</p>
                                </div>
                            `;
                        })()}

                    <div style="text-align: center; margin-top: 40px; border-top: 1px dashed #ddd; padding-top: 20px;">
                        <img src="${escapeHTML(sanitizeUrl(qrCodeUrl))}" alt="تحميل التطبيق" style="width: 100px; height: 100px;" />
                        <p style="font-size: 0.95rem; color: #BF651F; font-weight: bold; margin-top: 10px;">${t('account.scan_qr_app', 'امسح الرمز (QR) لتحميل تطبيق كيدا شوب')}</p>
                        <div style="display: flex; justify-content: center; gap: 10px; margin-top: 10px;">
                            <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Get it on Google Play" style="height: 35px;" />
                            <img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" alt="Download on the App Store" style="height: 35px;" />
                        </div>
                    </div>
                    <p style="text-align: center; font-size: 1.1rem; color: #333; margin-top: 30px; font-weight: bold;">${t('account.thank_you_shopping', 'شكراً لتسوقكم من كيدا شوب، نتمنى لكم يوماً سعيداً! 🌸')}</p>
                </body>
            </html>
        `;

        if (printWindow) {
            const cleanHtml = DOMPurify.sanitize(htmlContent, { WHOLE_DOCUMENT: true, ADD_TAGS: ['style', 'meta'], ADD_ATTR: ['dir', 'id', 'class', 'style', 'target', 'rel', 'name', 'content', 'charset'] });
            printWindow.document.documentElement.innerHTML = cleanHtml;
            printWindow.document.close();
            
            const closeBtn = printWindow.document.getElementById('close-invoice-btn');
            if (closeBtn) {
                closeBtn.onclick = () => { printWindow.close(); };
            }
            
            printWindow.focus();
            setTimeout(() => { printWindow.print(); }, 200);
        }
    };

    const handleShareWhatsApp = () => {
        if (!invoiceOrder) return;
        const total = getOrderTotal(invoiceOrder).toLocaleString();
        const trackingUrl = `https://kida-iq.app/track-order?phone=${invoiceOrder.customer_phone || invoiceOrder.customerNumber || ''}&orderId=${invoiceOrder.id}`;
        let itemsText = '';
        (invoiceOrder.parsedItems || []).forEach((item) => {
            const productName = item.product?.name || item.product_name || item.name || 'منتج';
            const qty = item.quantity || 1;
            itemsText += `\n- ${productName} x${qty}`;
        });
        const message = encodeURIComponent(`مرحباً، أشارك معك تفاصيل فاتورتي من كيدا شوب 🛍️\n\n📦 رقم الطلب: #${invoiceOrder.id}\n💰 الإجمالي: ${total} د.ع\n🛒 المنتجات:${itemsText}\n\n🔗 لمتابعة الطلب وتحميل الفاتورة:\n${trackingUrl}`);
        window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank');
    };

    const handleDeleteAccount = async () => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: 'مسح الحساب نهائياً؟',
            text: 'هل أنت متأكد من رغبتك في مسح حسابك وجميع بياناتك نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، مسح البيانات 🗑️',
            cancelButtonText: 'تراجع',
            confirmButtonColor: '#e74c3c'
        });

        if (result.isConfirmed) {
            try {
                const response = await fetch('/api/customers/delete-account', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: phone }) 
                });

                if (response.ok) {
                    toast.success(t('account.account_deleted', 'تم مسح الحساب والبيانات بنجاح ✅'));
                    localStorage.removeItem('customer_phone');
                    localStorage.removeItem('customer_latest_order');
                    window.location.href = '/';
                } else {
                    toast.error(t('account.account_delete_error', 'حدث خطأ أثناء محاولة مسح الحساب.'));
                }
            } catch (error) {
                toast.error(t('account.connection_error', 'فشل الاتصال بالخادم.'));
            }
        }
    };

    // دالة التحقق الذكي من رقم الهاتف أثناء الكتابة
    const handlePhoneChange = (e) => {
        let val = e.target.value.replace(/[^\d]/g, ''); // السماح بالأرقام فقط
        
        // معالجة ذكية في حال قام الزبون بلصق الرقم مع كود الدولة
        if (val.startsWith('00964')) val = '0' + val.substring(5);
        if (val.startsWith('964')) val = '0' + val.substring(3);
        
        // إجبار الرقم على البدء بـ 07
        if (val.length > 0) {
            if (val[0] !== '0') {
                if (val[0] === '7') val = '0' + val;
                else val = '07' + val;
            }
        }
        if (val.length > 1 && val[1] !== '7') {
            val = '07' + val.substring(2);
        }
        if (val.length > 11) val = val.substring(0, 11); // تقييد الطول

        setInputPhone(val);
        
        // التحقق اللحظي أثناء الكتابة وعرض الملاحظات
        if (val.length > 0 && val.length < 11) {
            setError('');
        } else if (val.length === 11) {
            const validPrefixes = ['077', '078', '079', '075', '074', '076'];
            if (!validPrefixes.includes(val.substring(0, 3))) {
                setError('يرجى إدخال رقم لشبكة عراقية صحيحة (زين، اسياسيل، كورك...)');
            } else {
                setError('');
            }
        } else {
            setError('');
        }
    };

    const handleLogin = (e) => {
        e.preventDefault();
        const phoneRegex = /^07[4-9]\d{8}$/;
        const cleanPhone = inputPhone.trim();
        const cleanOrderId = inputOrderId.trim();

        if (!cleanPhone) {
            setError(t('checkout.errors.phone_required', 'رقم الهاتف مطلوب'));
            return;
        } else if (cleanPhone.length < 11) {
            setError(t('checkout.errors.phone_length', 'يجب أن يتكون الرقم من 11 خانة'));
            return;
        } else if (!phoneRegex.test(cleanPhone)) {
            setError(t('checkout.errors.phone_invalid', 'يرجى إدخال رقم لشبكة عراقية صحيحة'));
            return;
        } else if (!cleanOrderId) {
            setError(t('account.order_required', 'رقم الطلب السابق مطلوب للأمان'));
            return;
        }
        
        setPhone(cleanPhone);
        setSavedOrderId(cleanOrderId);
        try {
            localStorage.setItem('customer_phone', cleanPhone);
            localStorage.setItem('customer_latest_order', cleanOrderId);
        } catch (e) {}
        setError('');
    };

    const handleTabClick = (tab) => {
        setActiveTab(tab);
        setIsMobileDetailView(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleLogout = () => {
        setPhone('');
        setSavedOrderId('');
        setOrders([]);
        try {
            localStorage.removeItem('customer_phone');
            localStorage.removeItem('customer_latest_order');
        } catch (e) {}
    };

    const validOrders = orders.filter(o => o.status !== 'تم رفض الطلب' && !o.status?.includes('رفض') && o.status !== 'ملغي');
    const totalSpent = validOrders.reduce((sum, order) => sum + getOrderTotal(order), 0);
    const rewardPoints = Math.floor(totalSpent / 1000);

    if (!phone || !savedOrderId) {
        return (
            <div className="container account-page">
                <h1>{t('account.login_title')}</h1>
                <div className="settings-card" style={{maxWidth: '450px', margin: '40px auto', padding: '40px 30px', textAlign: 'center', borderRadius: '20px', boxShadow: '0 10px 40px rgba(0,0,0,0.08)', border: 'none'}}>
                    <div style={{ width: '80px', height: '80px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: '2.5rem' }}>
                        <FontAwesomeIcon icon={faBoxOpen} />
                    </div>
                    <h2 style={{ marginBottom: '10px', color: 'var(--text-main)', fontSize: '1.4rem' }}>{t('account.welcome_back')}</h2>
                    <p style={{marginBottom: '25px', color: '#666', lineHeight: '1.6'}}>{t('account.login_desc')}</p>
                    <form onSubmit={handleLogin}>
                        {error && <span className="error-message" style={{ marginBottom: '15px', display: 'block', textAlign: 'center' }}>{error}</span>}
                        <div className="form-group" style={{ marginBottom: '15px' }}>
                            <div className="search-input-wrapper" style={{maxWidth: '100%'}}>
                                <FontAwesomeIcon icon={faPhone} className="search-icon" style={{left: '15px', right: 'auto', color: '#000', fontSize: '1.2rem'}} />
                                <input 
                                    type="tel" 
                                    id="login-phone"
                                    name="phone"
                                    autoComplete="tel"
                                    value={inputPhone} 
                                onChange={handlePhoneChange} 
                                    placeholder={t('account.phone_placeholder')}
                                    style={{paddingLeft: '50px', textAlign: 'left'}}
                                    required 
                                    maxLength="11"
                                    className={`phone-input-large ${error ? 'input-error' : ''}`}
                                />
                            </div>
                        </div>
                        <div className="form-group">
                            <div className="search-input-wrapper" style={{maxWidth: '100%', marginTop: '15px'}}>
                                <FontAwesomeIcon icon={faBoxOpen} className="search-icon" style={{left: '15px', right: 'auto', color: '#000', fontSize: '1.2rem'}} />
                                <input 
                                    type="number" 
                                    value={inputOrderId} 
                                    onChange={(e) => setInputOrderId(e.target.value)} 
                                    placeholder={t('account.order_placeholder')}
                                    style={{paddingLeft: '50px', textAlign: 'left'}}
                                    required 
                                />
                            </div>
                        </div>
                        <button type="submit" className="submit-button" style={{ marginTop: '10px', borderRadius: '12px', padding: '14px', fontSize: '1.1rem', fontWeight: 'bold' }}>{t('account.login_btn')}</button>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <LazyMotion features={domAnimation}>
            <div className="container account-page" style={{ padding: '20px 10px', maxWidth: '900px' }}>
                <style dangerouslySetInnerHTML={{__html: `
                @media (max-width: 768px) {
                    .account-sidebar.mobile-hidden,
                    .account-content.mobile-hidden,
                    .customer-stats-grid.mobile-hidden,
                    .account-header.mobile-hidden {
                        display: none !important;
                    }
                    .mobile-back-to-menu-btn {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        background: transparent;
                        border: none;
                        color: var(--primary-color);
                        font-size: 1.6rem;
                        margin-bottom: 15px;
                        cursor: pointer;
                        padding: 5px 15px 5px 0;
                        width: fit-content;
                        transition: all 0.2s;
                    }
                    .mobile-back-to-menu-btn:active {
                        transform: scale(0.9) translateX(5px);
                    }
                }
                @media (min-width: 769px) {
                    .mobile-back-to-menu-btn {
                        display: none !important;
                    }
                }
                    details summary::-webkit-details-marker {
                        display: none;
                    }
                    details[open] summary .faq-icon {
                        transform: rotate(180deg);
                    }
                    .faq-icon {
                        transition: transform 0.3s ease;
                    }
            `}} />

                <div className={`account-header ${isMobileDetailView ? 'mobile-hidden' : ''}`} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)'}}>
                <h1 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>{t('account.title')}</h1>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button 
                        onClick={toggleTheme} 
                        className="action-btn-icon" 
                        title={isDarkMode ? t('nav.light_mode', "الوضع النهاري") : t('nav.dark_mode', "الوضع الليلي")}
                        style={{ 
                            width: '40px', height: '40px', borderRadius: '50%', fontSize: '1.2rem', margin: 0,
                            backgroundColor: isDarkMode ? 'rgba(241, 196, 15, 0.1)' : 'rgba(52, 152, 219, 0.1)',
                            color: isDarkMode ? '#f1c40f' : '#3498db',
                            border: `1px solid ${isDarkMode ? 'rgba(241, 196, 15, 0.3)' : 'rgba(52, 152, 219, 0.3)'}`
                        }}
                    >
                        <FontAwesomeIcon icon={isDarkMode ? faSun : faMoon} />
                    </button>
                    <button 
                        onClick={togglePushNotifications} 
                        className="action-btn-icon" 
                        title={isPushEnabled ? t('account.disable_notifications', "إيقاف الإشعارات") : t('account.enable_notifications', "تشغيل الإشعارات")}
                        style={{ 
                            width: '40px', height: '40px', borderRadius: '50%', fontSize: '1.2rem', margin: 0,
                            backgroundColor: isPushEnabled ? 'rgba(39, 174, 96, 0.1)' : 'rgba(220, 20, 60, 0.1)',
                            color: isPushEnabled ? '#27ae60' : '#dc143c',
                            border: `1px solid ${isPushEnabled ? 'rgba(39, 174, 96, 0.3)' : 'rgba(220, 20, 60, 0.3)'}`
                        }}
                    >
                        <FontAwesomeIcon icon={isPushEnabled ? faBell : faBellSlash} />
                    </button>
                    <button onClick={handleLogout} className="action-btn-icon delete" style={{width: '40px', height: '40px', borderRadius: '50%', fontSize: '1.2rem', margin: 0}} title={t('nav.logout', 'تسجيل الخروج')}>
                        <FontAwesomeIcon icon={faSignOutAlt} />
                    </button>
                </div>
            </div>
            
            {/* ملخص الحساب */}
            <div className={`customer-stats-grid ${isMobileDetailView ? 'mobile-hidden' : ''}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '35px' }}>
                <div className="stat-card" style={{ padding: '15px 5px', textAlign: 'center', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: 'none', boxShadow: '0 8px 30px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', transition: 'transform 0.3s ease' }}>
                    <div style={{ width: '42px', height: '42px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faShoppingBag} />
                    </div>
                    <div>
                        <h3 style={{ margin: '0 0 5px 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('account.orders')}</h3>
                        <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: 'var(--text-main)' }}>{validOrders.length}</p>
                    </div>
                </div>
                <div className="stat-card" style={{ padding: '15px 5px', textAlign: 'center', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: 'none', boxShadow: '0 8px 30px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', transition: 'transform 0.3s ease' }}>
                    <div style={{ width: '42px', height: '42px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faMoneyBillWave} />
                    </div>
                    <div>
                        <h3 style={{ margin: '0 0 5px 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('account.purchases')}</h3>
                        <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: 'var(--text-main)' }}>{totalSpent >= 1000 ? `${(totalSpent / 1000).toLocaleString()}K` : totalSpent.toLocaleString()}</p>
                    </div>
                </div>
                <div className="stat-card" style={{ padding: '15px 5px', textAlign: 'center', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: 'none', boxShadow: '0 8px 30px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', transition: 'transform 0.3s ease' }}>
                    <div style={{ width: '42px', height: '42px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faStar} />
                    </div>
                    <div>
                        <h3 style={{ margin: '0 0 5px 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('account.points')}</h3>
                        <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: 'var(--text-main)' }}>{rewardPoints}</p>
                    </div>
                </div>
            </div>

            {/* قسم إدارة الحساب */}
            <div className="account-dashboard-wrapper" style={{ display: 'flex', flexWrap: 'wrap', gap: '30px', alignItems: 'flex-start', marginBottom: '40px' }}>
                {/* القائمة الجانبية (العمودية) */}
                <div className={`account-sidebar ${isMobileDetailView ? 'mobile-hidden' : ''}`} style={{ flex: '1 1 250px', backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '24px', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: '10px', border: '1px solid var(--border-color)' }}>
                    <button onClick={() => handleTabClick('orders')} style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '15px', width: '100%', padding: '12px 16px', borderRadius: '16px', fontSize: '1.05rem', fontWeight: 'bold', border: 'none', backgroundColor: activeTab === 'orders' ? 'rgba(229,142,79,0.1)' : 'transparent', color: activeTab === 'orders' ? 'var(--primary-color)' : 'var(--text-main)', cursor: 'pointer', transition: 'all 0.3s ease'}}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: activeTab === 'orders' ? 'var(--primary-color)' : 'var(--hover-bg)', color: activeTab === 'orders' ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', transition: 'all 0.3s ease' }}>
                            <FontAwesomeIcon icon={farClipboard} />
                        </div>
                        {t('account.orders')}
                        <FontAwesomeIcon icon={activeLang === 'en' ? faChevronRight : faChevronLeft} style={{ marginRight: activeLang === 'en' ? '0' : 'auto', marginLeft: activeLang === 'en' ? 'auto' : '0', opacity: 0.5, fontSize: '0.9rem' }} />
                    </button>
                    <button onClick={() => handleTabClick('addresses')} style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '15px', width: '100%', padding: '12px 16px', borderRadius: '16px', fontSize: '1.05rem', fontWeight: 'bold', border: 'none', backgroundColor: activeTab === 'addresses' ? 'rgba(229,142,79,0.1)' : 'transparent', color: activeTab === 'addresses' ? 'var(--primary-color)' : 'var(--text-main)', cursor: 'pointer', transition: 'all 0.3s ease'}}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: activeTab === 'addresses' ? 'var(--primary-color)' : 'var(--hover-bg)', color: activeTab === 'addresses' ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', transition: 'all 0.3s ease' }}>
                            <FontAwesomeIcon icon={farMap} />
                        </div>
                        {t('account.addresses')}
                        <FontAwesomeIcon icon={activeLang === 'en' ? faChevronRight : faChevronLeft} style={{ marginRight: activeLang === 'en' ? '0' : 'auto', marginLeft: activeLang === 'en' ? 'auto' : '0', opacity: 0.5, fontSize: '0.9rem' }} />
                    </button>
                    <button onClick={() => handleTabClick('coupons')} style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '15px', width: '100%', padding: '12px 16px', borderRadius: '16px', fontSize: '1.05rem', fontWeight: 'bold', border: 'none', backgroundColor: activeTab === 'coupons' ? 'rgba(229,142,79,0.1)' : 'transparent', color: activeTab === 'coupons' ? 'var(--primary-color)' : 'var(--text-main)', cursor: 'pointer', transition: 'all 0.3s ease'}}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: activeTab === 'coupons' ? 'var(--primary-color)' : 'var(--hover-bg)', color: activeTab === 'coupons' ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', transition: 'all 0.3s ease' }}>
                            <FontAwesomeIcon icon={farCreditCard} />
                        </div>
                        {t('account.coupons')}
                        <FontAwesomeIcon icon={activeLang === 'en' ? faChevronRight : faChevronLeft} style={{ marginRight: activeLang === 'en' ? '0' : 'auto', marginLeft: activeLang === 'en' ? 'auto' : '0', opacity: 0.5, fontSize: '0.9rem' }} />
                    </button>
                    <button onClick={() => handleTabClick('points')} style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '15px', width: '100%', padding: '12px 16px', borderRadius: '16px', fontSize: '1.05rem', fontWeight: 'bold', border: 'none', backgroundColor: activeTab === 'points' ? 'rgba(229,142,79,0.1)' : 'transparent', color: activeTab === 'points' ? 'var(--primary-color)' : 'var(--text-main)', cursor: 'pointer', transition: 'all 0.3s ease'}}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: activeTab === 'points' ? 'var(--primary-color)' : 'var(--hover-bg)', color: activeTab === 'points' ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', transition: 'all 0.3s ease' }}>
                            <FontAwesomeIcon icon={farStar} />
                        </div>
                        {t('account.rewards')}
                        <FontAwesomeIcon icon={activeLang === 'en' ? faChevronRight : faChevronLeft} style={{ marginRight: activeLang === 'en' ? '0' : 'auto', marginLeft: activeLang === 'en' ? 'auto' : '0', opacity: 0.5, fontSize: '0.9rem' }} />
                    </button>
                    <button onClick={() => handleTabClick('contact')} style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '15px', width: '100%', padding: '12px 16px', borderRadius: '16px', fontSize: '1.05rem', fontWeight: 'bold', border: 'none', backgroundColor: activeTab === 'contact' ? 'rgba(229,142,79,0.1)' : 'transparent', color: activeTab === 'contact' ? 'var(--primary-color)' : 'var(--text-main)', cursor: 'pointer', transition: 'all 0.3s ease'}}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: activeTab === 'contact' ? 'var(--primary-color)' : 'var(--hover-bg)', color: activeTab === 'contact' ? '#fff' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', transition: 'all 0.3s ease' }}>
                            <FontAwesomeIcon icon={farComments} />
                        </div>
                        {t('account.contact')}
                        <FontAwesomeIcon icon={activeLang === 'en' ? faChevronRight : faChevronLeft} style={{ marginRight: activeLang === 'en' ? '0' : 'auto', marginLeft: activeLang === 'en' ? 'auto' : '0', opacity: 0.5, fontSize: '0.9rem' }} />
                    </button>
                </div>

                <div className={`account-content ${!isMobileDetailView ? 'mobile-hidden' : ''}`} style={{ flex: '1 1 600px', minWidth: '300px' }}>
                    <button 
                        className="mobile-back-to-menu-btn" 
                        onClick={() => setIsMobileDetailView(false)}
                        title="عودة للقائمة"
                    >
                        <FontAwesomeIcon icon={i18n.language === 'en' ? faChevronLeft : faChevronRight} />
                    </button>
                <AnimatePresence mode="wait">
                {activeTab === 'addresses' && (
                    <m.div key="addresses" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                        {/* قسم العناوين */}
                        <div className="account-section settings-card" style={{ padding: '30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FontAwesomeIcon icon={faMapMarkerAlt} style={{ color: 'var(--primary-color)' }}/> {t('account.addresses')}
                    </h2>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="action-btn-icon delete" onClick={handleDeleteAccount} title="مسح الحساب نهائياً" style={{ width: '35px', height: '35px', borderRadius: '50%' }}>
                            <FontAwesomeIcon icon={faTrash} />
                        </button>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', backgroundColor: 'var(--hover-bg)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <strong style={{ color: 'var(--text-secondary)' }}>{t('account.default_phone')}</strong> 
                    <span dir="ltr" style={{ fontWeight: 'bold', color: 'var(--text-main)', fontSize: '1.1rem' }}>{phone}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '15px' }}>
                    {addresses.map((addr) => (
                        <div key={addr.id} style={{ padding: '20px', borderRadius: '15px', border: addr.isDefault ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: addr.isDefault ? 'rgba(229,142,79,0.05)' : 'var(--bg-body)', position: 'relative', transition: 'all 0.3s' }}>
                            {addr.isDefault && <span style={{ position: 'absolute', top: '10px', left: activeLang === 'en' ? 'auto' : '10px', right: activeLang === 'en' ? '10px' : 'auto', backgroundColor: 'var(--primary-color)', color: 'white', padding: '3px 8px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 'bold' }}><FontAwesomeIcon icon={faStar} /> {t('account.default')}</span>}
                            <h4 style={{ margin: '0 0 10px 0', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faHome} style={{ color: 'var(--text-secondary)' }} /> {addr.governorate || t('account.no_governorate', 'بدون محافظة')}</h4>
                            <p style={{ margin: '0 0 15px 0', fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{addr.landmark || t('account.no_address')}</p>
                            
                            <div style={{ display: 'flex', gap: '10px', borderTop: '1px dashed var(--border-color)', paddingTop: '15px' }}>
                                <button onClick={() => handleOpenEditAddress(addr)} className="action-button edit" style={{ flex: 1, margin: 0, fontSize: '0.85rem', padding: '6px' }}><FontAwesomeIcon icon={faPen} /> {t('account.edit')}</button>
                                <button onClick={() => handleDeleteAddress(addr.id)} className="action-button delete" style={{ flex: 1, margin: 0, fontSize: '0.85rem', padding: '6px' }}><FontAwesomeIcon icon={faTrash} /> {t('account.delete')}</button>
                                {!addr.isDefault && (
                                    <button onClick={() => handleSetDefaultAddress(addr.id)} className="action-button view" style={{ flex: 1, margin: 0, fontSize: '0.85rem', padding: '6px', backgroundColor: 'var(--text-secondary)' }}>{t('account.set_default')}</button>
                                )}
                            </div>
                        </div>
                    ))}
                    
                    <button onClick={handleOpenAddAddress} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', minHeight: '150px', padding: '20px', borderRadius: '15px', border: '2px dashed var(--border-color)', backgroundColor: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.3s' }} onMouseOver={e => {e.currentTarget.style.borderColor = 'var(--primary-color)'; e.currentTarget.style.color = 'var(--primary-color)';}} onMouseOut={e => {e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.color = 'var(--text-secondary)';}}>
                        <FontAwesomeIcon icon={faPlus} style={{ fontSize: '2rem' }} />
                        <span style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{t('account.add_address')}</span>
                    </button>
                </div>
            </div>
                    </m.div>
                )}
                {activeTab === 'orders' && (
                    <m.div key="orders" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                        <div className="account-section settings-card" style={{ padding: '30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)' }}>
                <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '25px', fontSize: '1.4rem' }}>
                    <FontAwesomeIcon icon={faBoxOpen} style={{ color: 'var(--primary-color)' }} /> {t('account.my_orders')}
                </h2>
                {loading ? <LoadingSpinner /> : (
                orders.length === 0 ? (
                    <div className="no-orders">
                        <p>{t('account.no_orders')}</p>
                        <Link to="/" className="back-button" style={{marginTop: '15px'}}>{t('account.start_shopping')}</Link>
                    </div>
                ) : (
                    <div className="orders-list">
                        <AnimatePresence>
                        {orders.map(order => (
                            <m.div 
                                key={order.id} 
                                className="order-card boutique-order-card"
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.4 }}
                                style={{ padding: '0', borderRadius: '20px', marginBottom: '20px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', overflow: 'hidden' }}
                            >
                                {/* رأس القائمة المنسدلة (Accordion Header) */}
                                <div 
                                    onClick={() => setExpandedOrderId(expandedOrderId === order.id ? null : order.id)}
                                    style={{ 
                                        display: 'flex', 
                                        justifyContent: 'space-between', 
                                        alignItems: 'center', 
                                        padding: '20px', 
                                        cursor: 'pointer',
                                        backgroundColor: expandedOrderId === order.id ? 'var(--hover-bg)' : 'transparent',
                                        transition: 'background-color 0.3s'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
                                        <span className="order-id" style={{ fontSize: '1.1rem', color: 'var(--text-main)', fontWeight: 'bold' }}>{t('account.order_num')}{order.id}</span>
                                        <span style={{ backgroundColor: getStatusStyles(order.status).bg, color: getStatusStyles(order.status).color, padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 'bold', border: `1px solid ${getStatusStyles(order.status).color}40`, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: getStatusStyles(order.status).color, display: 'inline-block' }}></span>
                                            {order.status || t('account.new_status', 'جديد')}
                                        </span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#888' }}>
                                            <FontAwesomeIcon icon={faClock} style={{ color: '#aaa' }} />
                                            <span dir="ltr">{new Date(order.created_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
                                        </div>
                                    </div>
                                    <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: 'var(--bg-body)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
                                        <FontAwesomeIcon 
                                            icon={expandedOrderId === order.id ? faChevronUp : faChevronDown} 
                                            style={{ transition: 'transform 0.3s' }} 
                                        />
                                    </div>
                                </div>

                                {/* محتوى الطلب المنزلق (Accordion Body) */}
                                <AnimatePresence>
                                    {expandedOrderId === order.id && (
                                        <m.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.3 }}
                                            style={{ overflow: 'hidden' }}
                                        >
                                            <div style={{ padding: '0 20px 20px 20px', borderTop: '1px dashed var(--border-color)', marginTop: '5px', paddingTop: '20px' }}>
                                                <div className="order-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '15px', marginBottom: '15px', flexWrap: 'wrap', gap: '15px' }}>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('account.order_no_label')}</span>
                                                            <strong style={{ fontSize: '1.3rem', color: 'var(--primary-color)', letterSpacing: '1px' }}>#{order.id}</strong>
                                                            <button 
                                                                onClick={() => { navigator.clipboard.writeText(order.id.toString()); toast.success(t('account.order_no_copied', 'تم نسخ رقم الطلب بنجاح 📋')); }} 
                                                                style={{ background: 'var(--hover-bg)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', cursor: 'pointer', padding: '6px 10px', fontSize: '0.9rem', borderRadius: '6px', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                                title={t('account.copy_order_no', 'نسخ رقم الطلب')}
                                                                onMouseOver={e => {e.currentTarget.style.color='var(--primary-color)'; e.currentTarget.style.borderColor='var(--primary-color)';}} 
                                                                onMouseOut={e => {e.currentTarget.style.color='var(--text-secondary)'; e.currentTarget.style.borderColor='var(--border-color)';}}
                                                            >
                                                                <FontAwesomeIcon icon={faCopy} />
                                                            </button>
                                                        </div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#888' }}>
                                                            <FontAwesomeIcon icon={faClock} style={{ color: '#aaa' }} />
                                                            <span dir="ltr">{new Date(order.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                {/* شريط التقدم المرئي */}
                                {renderOrderProgress(order.status)}

                                <div className="order-items-preview" style={{ margin: '20px -10px', backgroundColor: 'var(--hover-bg)', padding: '20px 15px', borderRadius: '16px' }}>
                                    <h4 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <div style={{ width: '35px', height: '35px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-color)', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' }}>
                                            <FontAwesomeIcon icon={faBoxOpen} />
                                        </div>
                                        {t('account.order_items')}
                                    </h4>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                        {(order.parsedItems || []).map((item, idx) => {
                                            const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || 'منتج';
                                            const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                                            
                                            const productId = item.product?.id || item.product_id || item.productId || item.id || '';
                                            const variantId = String(item.variant?.id || item.variant_id || '');
                                            const sku = String(item.variant?.sku || item.sku || item.product?.sku || item.product_sku || '');
                                            let imgUrl = item.variant?.image_url || item.product?.image_url || (item.product?.images && item.product.images[0]) || item.image_url || item.product_image || item.image;
                                            if (!imgUrl || imgUrl.includes('placehold.co')) {
                                                imgUrl = (productId && variantId && productsDict[`${productId}-${variantId}`]) || 
                                                         (sku && productsDict[sku]) || 
                                                         (variantId && productsDict[variantId]) || 
                                                         (productId && productsDict[productId]) || 
                                                         'https://placehold.co/60x60';
                                            }
                                            
                                            let variantDetails = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ')) : item.variant_details;
                                            if (typeof variantDetails !== 'string') {
                                                try { variantDetails = JSON.stringify(variantDetails); } catch(e) { variantDetails = ''; }
                                            }
                                            if (!variantDetails || variantDetails === '""' || variantDetails === '[]' || variantDetails === '{}') variantDetails = '';

                                            return (
                                                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--bg-card)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)', transition: 'transform 0.2s' }}>
                                                    <img src={sanitizeUrl(imgUrl)} alt={productName} loading="lazy" decoding="async" style={{ width: '55px', height: '55px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0 }} />
                                                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                                                        <a href={`/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ display: 'block', fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--primary-color)', textDecoration: 'none', lineHeight: '1.4', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={productName}>{productName} 🔗</a>
                                                        <div style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {variantDetails}
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <span style={{ backgroundColor: 'var(--hover-bg)', padding: '2px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)', border: '1px solid var(--border-color)' }}>{t('account.qty')} {item.quantity || 1}</span>
                                                            <span style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--primary-color)' }}>{(Number(price) * (item.quantity || 1)).toLocaleString()} {t('account.iqd', 'د.ع')}</span>
                                                        </div>
                                                        {productId && (order.status.includes('استلام') || order.status.includes('مكتمل')) && (
                                                            <div style={{ marginTop: '10px' }}>
                                                                <a 
                                                                    href={`/product/${productId}?review=true`}
                                                                    className="action-button"
                                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#f39c12', padding: '6px 12px', fontSize: '0.85rem', textDecoration: 'none' }}
                                                                >
                                                                    <FontAwesomeIcon icon={faStar} /> {t('account.rate_product', 'قيّم المنتج')}
                                                                </a>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div className="order-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '20px', borderTop: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '15px' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <span style={{ fontSize: '0.85rem', color: '#666' }}>{t('account.total_amount')}</span>
                                        <span className="order-total" style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>{getOrderTotal(order).toLocaleString()} {t('account.iqd', 'د.ع')}</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'nowrap' }}>
                                        {(() => {
                                            const s = (order.status || '').trim();
                                            if (s.includes('استلام') || s.includes('مكتمل') || s.includes('رفض') || s.includes('ملغي')) {
                                                return (
                                                    <button 
                                                        onClick={() => handleReorder(order)} 
                                                        title="إعادة الطلب"
                                                        style={{ padding: '8px 15px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, border: '1px solid var(--primary-color)', backgroundColor: 'var(--primary-color)', color: 'white', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(229,142,79,0.2)', whiteSpace: 'nowrap' }}
                                                        onMouseOver={e => {e.currentTarget.style.transform='translateY(-2px)';}}
                                                        onMouseOut={e => {e.currentTarget.style.transform='none';}}
                                                    >
                                                        <FontAwesomeIcon icon={faSyncAlt} /> {t('account.reorder')}
                                                    </button>
                                                );
                                            } else if (s.includes('تأكيد') || s.includes('جديد')) {
                                                return (
                                                    <button 
                                                        onClick={() => handleCancelOrder(order)} 
                                                        title="إلغاء الطلب"
                                                        style={{ padding: '8px 15px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, border: '1px solid var(--border-color)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                                                        onMouseOver={e => {e.currentTarget.style.backgroundColor='#fdedec'; e.currentTarget.style.color='#e74c3c'; e.currentTarget.style.borderColor='#e74c3c';}}
                                                        onMouseOut={e => {e.currentTarget.style.backgroundColor='transparent'; e.currentTarget.style.color='var(--text-secondary)'; e.currentTarget.style.borderColor='var(--border-color)';}}
                                                    >
                                                        <FontAwesomeIcon icon={faTimes} /> {t('account.cancel_order')}
                                                    </button>
                                                );
                                            }
                                            return null;
                                        })()}
                                        <button 
                                            onClick={() => handlePrintOrder(order)} 
                                            title="طباعة الفاتورة"
                                            style={{ padding: '8px 15px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', whiteSpace: 'nowrap' }}
                                            onMouseOver={e => {e.currentTarget.style.borderColor='var(--primary-color)'; e.currentTarget.style.color='var(--primary-color)'; e.currentTarget.style.transform='translateY(-2px)';}}
                                            onMouseOut={e => {e.currentTarget.style.borderColor='var(--border-color)'; e.currentTarget.style.color='var(--text-main)'; e.currentTarget.style.transform='none';}}
                                        >
                                            <FontAwesomeIcon icon={faPrint} /> {t('account.view_invoice')}
                                        </button>
                                    </div>
                                </div>
                                            </div>
                                        </m.div>
                                    )}
                                </AnimatePresence>
                            </m.div>
                        ))}
                            </AnimatePresence>
                    </div>
                ))}
            </div>
                    </m.div>
                )}

                {activeTab === 'points' && (
                    <m.div key="points" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="account-section settings-card" style={{ padding: '40px 30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)' }}>
                        <div style={{ textAlign: 'center', marginBottom: '30px' }}>
                            <div style={{ width: '90px', height: '90px', borderRadius: '50%', backgroundColor: 'rgba(241, 196, 15, 0.1)', color: '#f1c40f', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', margin: '0 auto 15px', boxShadow: '0 10px 20px rgba(241, 196, 15, 0.2)' }}>
                                <FontAwesomeIcon icon={faStar} />
                            </div>
                            <h2 style={{ fontSize: '2.5rem', margin: '0 0 5px 0', color: 'var(--text-main)' }}>{rewardPoints}</h2>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>{t('account.points_earned')}</p>
                        </div>
                        
                        <div style={{ backgroundColor: 'var(--hover-bg)', padding: '25px', borderRadius: '15px', border: '1px dashed var(--border-color)' }}>
                            <h4 style={{ margin: '0 0 15px 0', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontSize: '1.2rem' }}>
                                <FontAwesomeIcon icon={faInfoCircle} style={{ color: 'var(--primary-color)' }} /> {t('account.how_points_work')}
                            </h4>
                            <ul style={{ margin: 0, paddingRight: '20px', color: 'var(--text-secondary)', lineHeight: '1.8', fontSize: '1.05rem' }}>
                                <li>{t('account.points_rule_1')}</li>
                                <li>{t('account.points_rule_2')}</li>
                                <li>{t('account.points_rule_3')}</li>
                            </ul>
                        </div>
                    </m.div>
                )}

                {activeTab === 'coupons' && (
                    <m.div key="coupons" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="account-section settings-card" style={{ padding: '30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)' }}>
                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '25px', fontSize: '1.4rem' }}>
                            <FontAwesomeIcon icon={faTicketAlt} style={{ color: 'var(--primary-color)' }} /> {t('account.coupons')}
                        </h2>
                        <div style={{ display: 'flex', gap: '10px', marginBottom: '25px', backgroundColor: 'var(--hover-bg)', padding: '6px', borderRadius: '12px' }}>
                            <div style={{ flex: 1, padding: '10px', borderRadius: '8px', backgroundColor: 'var(--bg-card)', color: 'var(--primary-color)', textAlign: 'center', fontWeight: 'bold', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', cursor: 'default' }}>{t('account.available_coupons')} (0)</div>
                            <div style={{ flex: 1, padding: '10px', borderRadius: '8px', backgroundColor: 'transparent', color: 'var(--text-secondary)', textAlign: 'center', fontWeight: 'bold', cursor: 'default' }}>{t('account.expired_used')}</div>
                        </div>

                        <div style={{ padding: '50px 30px', borderRadius: '20px', backgroundColor: 'var(--hover-bg)', border: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '250px' }}>
                            <FontAwesomeIcon icon={faTicketAlt} style={{ fontSize: '4rem', color: 'var(--text-secondary)', opacity: 0.2, marginBottom: '20px' }} />
                            <h3 style={{ margin: '0 0 10px 0', color: 'var(--text-main)', fontSize: '1.4rem' }}>{t('account.no_coupons')}</h3>
                            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', maxWidth: '400px', lineHeight: '1.6' }}>{t('account.coupons_desc')}</p>
                        </div>
                    </m.div>
                )}

                {activeTab === 'contact' && (
                    <m.div key="contact" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="account-section settings-card" style={{ padding: '30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)' }}>
                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '25px', fontSize: '1.4rem' }}>
                            <FontAwesomeIcon icon={faHeadset} style={{ color: 'var(--primary-color)' }} /> {t('account.contact')}
                        </h2>
                        {/* شارة التوفر (Agent Online) */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px', backgroundColor: '#eafaf1', padding: '20px', borderRadius: '16px', border: '1px solid #a3e4d7', marginBottom: '30px', boxShadow: '0 4px 15px rgba(39, 174, 96, 0.05)' }}>
                            <div style={{ position: 'relative', width: '12px', height: '12px' }}>
                                <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#27ae60' }}></div>
                                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', borderRadius: '50%', backgroundColor: '#27ae60', animation: 'pulse-sale 1.5s infinite', opacity: 0.5 }}></div>
                            </div>
                            <div>
                                <strong style={{ color: '#1e8449', display: 'block', fontSize: '1.1rem', marginBottom: '4px' }}>{t('account.support_available')}</strong>
                                <span style={{ color: '#1e8449', fontSize: '0.9rem' }}>{t('account.reply_time')}</span>
                            </div>
                        </div>

                        <h3 style={{ margin: '0 0 20px 0', fontSize: '1.3rem', color: 'var(--text-main)' }}>{t('account.how_can_we_help')}</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '15px', marginBottom: '40px' }}>
                            {[
                                { title: t('account.order_inquiry'), icon: faBoxOpen, msg: 'مرحباً، أود الاستفسار عن طلبي رقم: ' },
                                { title: t('account.return_exchange'), icon: faExchangeAlt, msg: 'مرحباً، أود تقديم طلب إرجاع/استبدال لطلبي رقم: ' },
                                { title: t('account.size_inquiry'), icon: faRulerCombined, msg: 'مرحباً، أود الاستفسار عن مقاسات منتج معين.' },
                                { title: t('account.general_inquiry'), icon: faInfoCircle, msg: 'مرحباً، لدي استفسار عام.' }
                            ].map((option, idx) => (
                                <button 
                                    key={idx}
                                    onClick={() => {
                                        const baseUrl = `https://wa.me/${whatsappNumber?.replace('+', '')}?text=${encodeURIComponent(option.msg)}`;
                                        window.open(baseUrl, '_blank');
                                    }}
                                    style={{ backgroundColor: 'var(--hover-bg)', border: '1px solid var(--border-color)', padding: '15px 10px', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', cursor: 'pointer', transition: 'all 0.3s', outline: 'none', textAlign: 'center' }}
                                    onMouseOver={e => { e.currentTarget.style.borderColor = 'var(--primary-color)'; e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 10px 20px rgba(0,0,0,0.05)'; }}
                                    onMouseOut={e => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
                                >
                                    <div style={{ width: '50px', height: '50px', backgroundColor: 'var(--bg-card)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', boxShadow: '0 4px 10px rgba(0,0,0,0.05)' }}>
                                        <FontAwesomeIcon icon={option.icon} />
                                    </div>
                                    <span style={{ fontWeight: 'bold', color: 'var(--text-main)', fontSize: '0.9rem', lineHeight: '1.3' }}>{option.title}</span>
                                </button>
                            ))}
                        </div>

                        <h3 style={{ margin: '0 0 20px 0', borderTop: '1px dashed var(--border-color)', paddingTop: '25px', fontSize: '1.3rem', color: 'var(--text-main)' }}>{t('account.faq')}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '30px' }}>
                            <details style={{ backgroundColor: 'var(--hover-bg)', borderRadius: '12px', padding: '15px', border: '1px solid var(--border-color)' }}>
                                <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 'bold', cursor: 'pointer', outline: 'none', color: 'var(--text-main)', fontSize: '1.05rem', listStyle: 'none' }}>
                                    <span>{t('account.faq_q1')}</span>
                                    <FontAwesomeIcon icon={faChevronDown} className="faq-icon" style={{ color: 'var(--primary-color)', fontSize: '1rem', opacity: 0.7 }} />
                                </summary>
<p style={{ margin: '15px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>{t('account.faq_a1')}</p>                            </details>
                            <details style={{ backgroundColor: 'var(--hover-bg)', borderRadius: '12px', padding: '15px', border: '1px solid var(--border-color)' }}>
                                <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 'bold', cursor: 'pointer', outline: 'none', color: 'var(--text-main)', fontSize: '1.05rem', listStyle: 'none' }}>
                                    <span>{t('account.faq_q2')}</span>
                                    <FontAwesomeIcon icon={faChevronDown} className="faq-icon" style={{ color: 'var(--primary-color)', fontSize: '1rem', opacity: 0.7 }} />
                                </summary>
<p style={{ margin: '15px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>{t('account.faq_a2')}</p>                            </details>
                            <details style={{ backgroundColor: 'var(--hover-bg)', borderRadius: '12px', padding: '15px', border: '1px solid var(--border-color)' }}>
                                <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 'bold', cursor: 'pointer', outline: 'none', color: 'var(--text-main)', fontSize: '1.05rem', listStyle: 'none' }}>
                                    <span>{t('account.faq_q3')}</span>
                                    <FontAwesomeIcon icon={faChevronDown} className="faq-icon" style={{ color: 'var(--primary-color)', fontSize: '1rem', opacity: 0.7 }} />
                                </summary>
                                <p style={{ margin: '15px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>{t('account.faq_a3')}</p>
                            </details>
                        </div>

                        <button 
                            onClick={() => window.open(`https://wa.me/${whatsappNumber?.replace('+', '')}?text=${encodeURIComponent('مرحباً، لدي استفسار')}`, '_blank')}
                            className="submit-button" 
                            style={{ width: '100%', padding: '16px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', fontSize: '1.1rem', backgroundColor: '#25D366' }}
                        >
                            <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: '1.4rem' }} /> {t('account.start_chat')}
                        </button>
                    </m.div>
                )}
            </AnimatePresence>
            </div>
            </div>

            {/* نافذة الفاتورة المنبثقة */}
    <KidaModal
        isOpen={!!invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
        title={`${t('account.invoice_title')} - #${invoiceOrder?.id}`}
        icon={faPrint}
        maxWidth="700px"
    >
        {invoiceOrder && (
            <div>
                {/* رأس الفاتورة */}
                <div style={{ textAlign: 'center', marginBottom: '25px', borderBottom: '2px solid var(--border-color)', paddingBottom: '15px' }}>
                    {logo && <img src={sanitizeUrl(logo)} alt="Logo" style={{ height: '70px', marginBottom: '10px', objectFit: 'contain' }} />}
                    <h2 style={{ margin: 0, color: 'var(--text-main)' }}>{t('account.invoice_title')}</h2>
                    <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>{t('account.order_no_label')} #{invoiceOrder.id}</p>
                </div>

                {/* تفاصيل الزبون والطلب */}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px', marginBottom: '25px', backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px' }}>
                    <div>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.date')}</strong> <span dir="ltr">{new Date(invoiceOrder.created_at || invoiceOrder.date || Date.now()).toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad', day: '2-digit', month: '2-digit', year: 'numeric' })}</span></p>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.customer')}</strong> <span dir="ltr">{invoiceOrder.customer_phone || invoiceOrder.customerNumber}</span></p>
                        <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.status')}</strong> <span style={{ color: getStatusStyles(invoiceOrder?.status).color, fontWeight: 'bold' }}>{invoiceOrder.status || 'جديد'}</span></p>
                    </div>
                    <div>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.address')}</strong> {invoiceOrder.governorate}، {invoiceOrder.landmark}</p>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.payment_method')}</strong> {invoiceOrder.payment_method === 'zain_cash' || invoiceOrder.paymentMethod === 'zain_cash' ? t('account.zain_cash') : t('account.cash_on_delivery')}</p>
                        {invoiceOrder.notes && <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>{t('account.notes')}</strong> {invoiceOrder.notes}</p>}
                    </div>
                </div>

                {/* المنتجات */}
                <div style={{ width: '100%', overflowX: 'hidden' }}>
                <table className="admin-product-table" style={{ width: '100%', minWidth: '100%', marginBottom: '20px', fontSize: '0.85rem' }}>
                    <thead>
                        <tr>
                            <th style={{ padding: '10px 5px' }}>{t('account.product_details')}</th>
                            <th style={{textAlign: 'center', padding: '10px 5px', width: '60px'}}>{t('account.quantity')}</th>
                            <th style={{textAlign: 'center', padding: '10px 5px', width: '80px'}}>{t('account.price')}</th>
                            <th style={{textAlign: 'center', padding: '10px 5px', width: '90px'}}>{t('account.total')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(() => {
                            let subtotal = 0;
                            return (invoiceOrder.parsedItems || []).map((item, idx) => {
                                const productName = item.product?.name || item.product_name || item.name || 'منتج';
                                const details = item.variant_details || (item.variant?.attributes ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => a.value).join(' - ') : Object.values(item.variant.attributes).map(a => a.value).join(' - ')) : '');
                                const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                                const qty = item.quantity || 1;
                                subtotal += Number(price) * qty;
                            const productId = String(item.product?.id || item.product_id || '');
                                const variantId = String(item.variant?.id || item.variant_id || '');
                                const sku = String(item.variant?.sku || item.sku || item.product?.sku || item.product_sku || '');
                                let imgUrl = item.variant?.image_url || item.product?.image_url || (item.product?.images && item.product.images[0]) || item.image_url || item.product_image || item.image;
                                
                                if (!imgUrl || imgUrl.includes('placehold.co')) {
                                    imgUrl = productsDict[`${productId}-${variantId}`] || productsDict[sku] || productsDict[variantId] || productsDict[productId] || 'https://placehold.co/50x50';
                                }

                                return (
                                    <tr key={idx}>
                                        <td style={{ padding: '10px 5px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <img src={sanitizeUrl(imgUrl)} alt={productName} loading="lazy" decoding="async" style={{ width: '45px', height: '45px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                                                <div>
                                                    <div style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{productName}</div>
                                                    {productId && <a href={`https://kida-iq.app/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.85rem', color: '#3498db', textDecoration: 'none', display: 'block', marginTop: '4px' }}>رابط المنتج 🔗</a>}
                                                    {details && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{details}</div>}
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{textAlign: 'center', padding: '10px 5px'}}>{qty}</td>
                                        <td style={{textAlign: 'center', padding: '10px 5px'}}>{Number(price).toLocaleString()} <span style={{fontSize:'0.7rem'}}>{t('account.iqd')}</span></td>
                                        <td style={{textAlign: 'center', fontWeight: 'bold', padding: '10px 5px'}}>{(Number(price) * qty).toLocaleString()} <span style={{fontSize:'0.7rem'}}>{t('account.iqd')}</span></td>
                                    </tr>
                                );
                            });
                        })()}
                    </tbody>
                </table>
                </div>

                {/* المجاميع */}
                {(() => {
                    let subtotal = 0;
                    (invoiceOrder.parsedItems || []).forEach(item => {
                        const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                        subtotal += Number(price) * (item.quantity || 1);
                    });
                        const total = getOrderTotal(invoiceOrder);
                    const shippingOrDiscount = total - subtotal;
                    return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end', padding: '15px', backgroundColor: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                    <span>{t('account.subtotal')}</span>
                                <span>{subtotal.toLocaleString()} {t('account.iqd')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                    <span>{t('account.shipping_fees', 'أجور التوصيل / خصومات:')}</span>
                                    <span dir="ltr" style={{ color: shippingOrDiscount < 0 ? '#e74c3c' : (shippingOrDiscount === 0 ? '#27ae60' : 'inherit'), fontWeight: shippingOrDiscount <= 0 ? 'bold' : 'normal' }}>
                                        {shippingOrDiscount < 0 ? shippingOrDiscount.toLocaleString() : (shippingOrDiscount === 0 ? t('account.free_shipping', 'مجاني 🚚') : `+${shippingOrDiscount.toLocaleString()}`)} {shippingOrDiscount !== 0 && t('account.iqd', 'د.ع')}
                                    </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', marginTop: '10px', paddingTop: '10px', borderTop: '2px dashed var(--border-color)', fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
                                <span>{t('account.grand_total')}</span>
                                <span style={{ color: 'var(--primary-color)' }}>{total.toLocaleString()} {t('account.iqd')}</span>
                            </div>
                        </div>
                    );
                })()}

                {/* أزرار الإجراءات */}
                <div style={{ marginTop: '30px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                        <button onClick={executePrint} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px' }}>
                            <FontAwesomeIcon icon={faPrint} /> {t('account.print_invoice')}
                        </button>
                        <button onClick={handleShareWhatsApp} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#25D366' }}>
                            <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: '1.2rem' }} /> {t('account.share_whatsapp')}
                        </button>
                        <button onClick={() => { toast.info('💡 لتحميل الفاتورة كـ PDF: اختر "حفظ بتنسيق PDF" (Save as PDF) من نافذة الطباعة.', { autoClose: 6000, position: "top-center" }); setTimeout(executePrint, 1000); }} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#e74c3c' }}>
                            <FontAwesomeIcon icon={faDownload} /> {t('account.download_pdf')}
                        </button>
                    </div>
                    <button onClick={() => setInvoiceOrder(null)} className="action-button" style={{ width: '100%', margin: 0, padding: '12px', borderRadius: '10px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', border: '1px solid var(--border-color)', boxShadow: 'none' }}>
                        {t('account.close_invoice')}
                    </button>
                </div>
            </div>
        )}
    </KidaModal>

            {/* نافذة إضافة/تعديل عنوان */}
            <KidaModal isOpen={isAddressModalOpen} onClose={() => setIsAddressModalOpen(false)} title={addressFormData.id ? t('account.edit_address') : t('account.add_address')} icon={faMapMarkerAlt} maxWidth="500px">
                <form onSubmit={handleSaveAddress} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t('account.governorate')}</label>
                        <select 
                            value={addressFormData.governorate} 
                            onChange={(e) => setAddressFormData({ ...addressFormData, governorate: e.target.value })} 
                            required
                            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)' }}
                        >
                            <option value="">{t('account.select_gov')}</option>
                            {governoratesList.map(gov => <option key={gov} value={gov}>{gov}</option>)}
                        </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label style={{ fontWeight: 'bold', margin: 0 }}>{t('account.detailed_address')}</label>
                            <button 
                                type="button" 
                                onClick={detectLocationDetails} 
                                style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', padding: 0, display: 'flex', alignItems: 'center', gap: '5px' }}
                            >
                                <FontAwesomeIcon icon={faMapMarkerAlt} /> {t('account.locate_me')}
                            </button>
                        </div>
                        <textarea 
                            value={addressFormData.landmark} 
                            onChange={(e) => setAddressFormData({ ...addressFormData, landmark: e.target.value })} 
                            required 
                            rows="3" 
                            placeholder="مثال: المنصور قرب المول"
                            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', resize: 'vertical' }}
                        ></textarea>
                    </div>
                    {!addressFormData.isDefault && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', backgroundColor: 'var(--hover-bg)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <input type="checkbox" checked={addressFormData.isDefault} onChange={(e) => setAddressFormData({ ...addressFormData, isDefault: e.target.checked })} style={{ transform: 'scale(1.2)' }} />
                            <strong>{t('account.set_as_default')}</strong>
                        </label>
                    )}
                    <button type="submit" className="submit-button" style={{ marginTop: '10px', borderRadius: '12px' }}>{t('account.save_address')}</button>
                </form>
            </KidaModal>
            </div>
        </LazyMotion>
    );
};

export default MyAccountPage;