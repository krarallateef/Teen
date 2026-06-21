import React, { useState, useEffect, useRef } from 'react';
import { useCart } from './context/CartContext.jsx';
import { useNavigate } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faPhone, faMapMarkerAlt, faShieldAlt, faLock, faMoneyBillWave, faMobileScreenButton, faCreditCard, faCheckCircle } from '@fortawesome/free-solid-svg-icons';
import { LazyMotion, m } from 'framer-motion';
const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';
import { FacebookLogin } from '@capacitor-community/facebook-login';
import { sanitizeUrl, generateEventId, hashData, getMetaPixelData } from './helpers.js';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';

// دالة مساعدة لقراءة الكوكيز للحصول على معرّفات التتبع
const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return '';
};

const CheckoutPage = () => {
    const { cart, clearCart, getCartTotal, getSubtotal, getShippingCost, coupon, shippingSettings } = useCart();
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();

    // دالة ذكية لاختيار الحقل المناسب للغة الحالية
    const activeLang = i18n.language || 'ar';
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
    
    const [formData, setFormData] = useState(() => {
        try {
            return {
                phone: localStorage.getItem('checkout_draft_phone') || localStorage.getItem('customer_phone') || '',
                governorate: localStorage.getItem('checkout_draft_gov') || localStorage.getItem('customer_governorate') || '',
                landmark: localStorage.getItem('checkout_draft_landmark') || localStorage.getItem('customer_landmark') || '',
                notes: localStorage.getItem('checkout_draft_notes') || '',
                paymentMethod: 'cash_on_delivery'
            };
        } catch (e) { return { phone: '', governorate: '', landmark: '', notes: '', paymentMethod: 'cash_on_delivery' }; }
    });

    const [settings, setSettings] = useState({
        enable_cod: 'true',
        enable_zain_cash: 'false',
        zain_cash_number: '',
        enable_qi_card: 'false',
        qi_card_number: ''
    });

    const [errors, setErrors] = useState({});
    const [isSuccess, setIsSuccess] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const governorates = [
        "بغداد", "البصرة", "نينوى", "أربيل", "النجف", "ذي قار", "كركوك", 
        "الأنبار", "ديالى", "بابل", "واسط", "القادسية", "السليمانية", 
        "صلاح الدين", "المثنى", "ميسان", "كربلاء", "دهوك"
    ];

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch('/api/settings');
                if (res.ok) {
                    const data = await res.json();
                    setSettings({
                        enable_cod: data.enable_cod !== undefined ? data.enable_cod : 'true',
                        enable_zain_cash: data.enable_zain_cash || 'false',
                        zain_cash_number: data.zain_cash_number || '',
                        enable_qi_card: data.enable_qi_card || 'false',
                        qi_card_number: data.qi_card_number || ''
                    });
                    
                    if (data.enable_cod === 'true' || data.enable_cod === undefined) {
                        setFormData(prev => ({ ...prev, paymentMethod: 'cash_on_delivery' }));
                    } else if (data.enable_zain_cash === 'true') {
                        setFormData(prev => ({ ...prev, paymentMethod: 'zain_cash' }));
                    } else if (data.enable_qi_card === 'true') {
                        setFormData(prev => ({ ...prev, paymentMethod: 'qi_card' }));
                    }
                }
            } catch (e) { console.error('Error fetching settings', e); }
        };
        fetchSettings();
    }, []);

    const hasTracked = useRef(false);

    // تتبع حدث بدء الدفع (InitiateCheckout)
    useEffect(() => {
           if (cart.length > 0 && !hasTracked.current) {
            hasTracked.current = true;
            const eventId = generateEventId();
            const totalValue = getCartTotal();
            
            const eventData = {
                value: totalValue,
                currency: 'IQD',
                content_type: 'product',
                contents: cart.map(item => ({
                    id: `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`,
                    quantity: item.quantity
                })),
                num_items: cart.reduce((sum, item) => sum + item.quantity, 0)
            };

            // GTM
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ ecommerce: null });
            window.dataLayer.push({
                event: 'InitiateCheckout',
                ecommerce: { currency: 'IQD', value: totalValue, items: cart.map(item => ({ item_id: `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`, item_name: item.product.name, price: (item.variant.sale_price > 0 && item.variant.sale_price < item.variant.selling_price) ? item.variant.sale_price : item.variant.selling_price, quantity: item.quantity })) },
                event_id: eventId
            });

            // ✅ التتبع المباشر لـ Zaraz
            if (typeof window.zaraz !== 'undefined') {
                const trackWithZaraz = async () => {
                    const metaData = getMetaPixelData();
                    let formattedPhone = formData.phone;
                    if (formattedPhone && formattedPhone.startsWith('0')) {
                        formattedPhone = '964' + formattedPhone.substring(1);
                    }
                    const hashedPhone = await hashData(formattedPhone);
                    window.zaraz.track('InitiateCheckout', {
                        value: totalValue,
                        currency: 'IQD',
                        content_ids: cart.map(item => `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`),
                        content_type: 'product',
                        contents: cart.map(item => ({
                            id: `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`,
                            quantity: Number(item.quantity),
                            item_price: Number((item.variant.sale_price > 0 && item.variant.sale_price < item.variant.selling_price) ? item.variant.sale_price : item.variant.selling_price)
                        })),
                        num_items: cart.reduce((sum, item) => sum + item.quantity, 0),
                        event_id: eventId,
                        phone: hashedPhone, // إرسال مشفر بـ SHA-256
                        city: formData.governorate,
                        country: 'iq',
                        fbc: metaData.fbc,
                        fbp: metaData.fbp
                    });
                };
                trackWithZaraz();
            }

            // ✅ التتبع لـ Facebook SDK في التطبيق الأصلي
            if (Capacitor.isNativePlatform()) {
                FacebookLogin.logEvent({
                    eventName: 'InitiateCheckout',
                    valueToSum: totalValue,
                    parameters: {
                        currency: 'IQD',
                        content_type: 'product',
                        content_ids: cart.map(item => `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`),
                        num_items: cart.reduce((sum, item) => sum + item.quantity, 0)
                    }
                }).catch(e => console.error(e));
            }

            // ✅ إرسال الحدث إلى الخادم (CAPI) لضمان عدم فقدان البيانات وتجاوز حظر الإعلانات
            const metaDataCapi = getMetaPixelData();
            fetch('/api/integrations/meta-capi/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    eventName: 'InitiateCheckout',
                    eventId: eventId,
                    eventUrl: window.location.href,
                    customData: {
                        currency: 'IQD',
                        value: totalValue,
                        content_type: 'product',
                        content_ids: cart.map(item => `${item.product.id || item.product_id}_${item.variant?.id || item.variant_id}`),
                        num_items: cart.reduce((sum, item) => sum + item.quantity, 0)
                    },
                    userData: {
                        phone: formData.phone || undefined,
                        city: formData.governorate || undefined,
                        fbc: metaDataCapi.fbc,
                        fbp: metaDataCapi.fbp
                    }
                })
            }).catch(err => console.error('CAPI InitiateCheckout Error:', err));
        }
    }, [cart]); // ✅ يتم الاعتماد على السلة لضمان إرسال الحدث بدقة بعد تحميل المنتجات

    // التعديل 1: استخدام useEffect للحماية من تفريغ السلة وتجنب الغاء الانتقال
    useEffect(() => {
        if (cart.length === 0 && !isSuccess) {
            navigate('/cart', { replace: true });
        }
    }, [cart.length, isSuccess, navigate]);

    // ✅ حسابات التسعير الدقيقة والمتوافقة 100% مع الخادم
    const subtotal = getSubtotal();
    
    const hasFreeShippingItem = cart.some(item => {
        let settings = item.product?.settings;
        if (typeof settings === 'string') {
            try { settings = JSON.parse(settings); } catch(e) { return false; }
        }
        return settings && (settings.free_shipping === true || settings.free_shipping === 'true');
    });
    
    let displayShipping = getShippingCost(formData.governorate);
    let hasCustomShipping = false;
    let customShippingVal = 0;
    cart.forEach(item => {
        let settings = item.product?.settings;
        if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch(e) {} }
        if (settings && settings.custom_shipping_cost) {
            hasCustomShipping = true;
            customShippingVal = Math.max(customShippingVal, parseInt(settings.custom_shipping_cost));
        }
    });
    if (hasCustomShipping) {
        displayShipping = customShippingVal;
    }

    if (hasFreeShippingItem || (shippingSettings && shippingSettings.threshold > 0 && subtotal >= shippingSettings.threshold)) {
        displayShipping = 0;
    }

    let discountAmount = 0;
    if (coupon) {
        const discType = coupon.discount_type || coupon.discountType;
        const discVal = parseFloat(coupon.discount_value || coupon.discountValue || 0) || 0;
        if (discType === 'percentage') {
            discountAmount = subtotal * (discVal / 100);
        } else {
            discountAmount = discVal;
        }
    }
    
    const displayTotal = Math.max(0, subtotal - discountAmount) + displayShipping;

    // ✅ التقاط السلة المتروكة تلقائياً بمجرد إدخال رقم هاتف صحيح
    useEffect(() => {
        if (formData.phone && formData.phone.length === 11 && !errors.phone && cart.length > 0 && !isSuccess) {
            const timeoutId = setTimeout(() => {
                // إرسال البيانات بهدوء للسيرفر (Silent Catch)
                fetch('/api/orders/abandoned', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        phone: formData.phone,
                        cart: cart,
                        total: displayTotal
                    })
                }).catch(() => {}); // تجاهل أي خطأ لعدم إزعاج الزبون
            }, 1500); // تأخير 1.5 ثانية لتجنب الضغط على السيرفر (Debounce)

            return () => clearTimeout(timeoutId);
        }
    }, [formData.phone, cart, displayTotal, errors.phone, isSuccess]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
        
        if (name === 'phone') {
            let val = value.replace(/[^\d]/g, ''); // السماح بالأرقام فقط
            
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

            setFormData(prev => ({ ...prev, [name]: val }));
            
            // التحقق اللحظي أثناء الكتابة وعرض الملاحظات المناسبة
            if (val.length > 0 && val.length < 11) {
                setErrors(prev => ({ ...prev, [name]: null }));
            } else if (val.length === 11) {
                const validPrefixes = ['077', '078', '079', '075', '074', '076'];
                if (!validPrefixes.includes(val.substring(0, 3))) {
                    setErrors(prev => ({ ...prev, [name]: t('checkout.errors.phone_invalid') }));
                } else {
                    setErrors(prev => ({ ...prev, [name]: null }));
                }
            } else {
                setErrors(prev => ({ ...prev, [name]: null }));
            }
            
            try { localStorage.setItem('checkout_draft_phone', val); } catch (e) {}
            return;
        }

        setFormData(prev => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: null }));
        }
        
        // حفظ فوري في المسودة لمنع فقدان البيانات عند التحديث أو الخروج بالخطأ
        try {
            if (name === 'phone') localStorage.setItem('checkout_draft_phone', value);
            if (name === 'governorate') localStorage.setItem('checkout_draft_gov', value);
            if (name === 'landmark') localStorage.setItem('checkout_draft_landmark', value);
            if (name === 'notes') localStorage.setItem('checkout_draft_notes', value);
        } catch (e) {}
    };

    const validate = () => {
        const newErrors = {};
        const phoneRegex = /^07[4-9]\d{8}$/;
        if (!formData.phone) newErrors.phone = t('checkout.errors.phone_required');
        else if (formData.phone.length < 11) newErrors.phone = t('checkout.errors.phone_length');
        else if (!phoneRegex.test(formData.phone)) newErrors.phone = t('checkout.errors.phone_invalid');
        if (!formData.governorate) newErrors.governorate = t('checkout.errors.gov_required');
        if (!formData.landmark.trim()) newErrors.landmark = t('checkout.errors.landmark_required');
        if (!formData.paymentMethod) newErrors.paymentMethod = t('checkout.errors.payment_required');

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const detectLocationDetails = async (e) => {
        e.preventDefault();
        if (!navigator.geolocation) {
            toast.error('المتصفح الخاص بك لا يدعم تحديد الموقع.');
            return;
        }
        
        const toastId = toast.loading('جاري تحديد موقعك بدقة...');
        
        navigator.geolocation.getCurrentPosition(async (position) => {
            try {
                const { latitude, longitude } = position.coords;
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=ar`);
                const data = await res.json();
                
                if (data && data.address) {
                    const addr = data.address;
                    const details = [addr.neighbourhood, addr.suburb, addr.road, addr.city_district, addr.city].filter(Boolean);
                    const uniqueDetails = [...new Set(details)];
                    
                    if (uniqueDetails.length > 0) {
                        const landmarkStr = uniqueDetails.join('، ');
                        setFormData(prev => ({ ...prev, landmark: prev.landmark ? `${prev.landmark} - ${landmarkStr}` : landmarkStr }));
                        toast.update(toastId, { render: `تم تحديد الموقع: ${landmarkStr} 📍`, type: "success", isLoading: false, autoClose: 3000 });
                    } else {
                        toast.update(toastId, { render: 'لم نتمكن من تحديد تفاصيل دقيقة، يرجى إدخالها يدوياً.', type: "warning", isLoading: false, autoClose: 4000 });
                    }
                } else {
                    toast.update(toastId, { render: 'لم نتمكن من جلب العنوان، يرجى المحاولة لاحقاً.', type: "error", isLoading: false, autoClose: 3000 });
                }
            } catch (err) {
                toast.update(toastId, { render: 'حدث خطأ أثناء جلب الموقع.', type: "error", isLoading: false, autoClose: 3000 });
            }
        }, (error) => {
            toast.update(toastId, { render: 'يرجى السماح بالوصول للموقع للمتابعة.', type: "error", isLoading: false, autoClose: 3000 });
        }, { enableHighAccuracy: true, timeout: 10000 });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        // 🛡️ خط الدفاع الأول: منع النقرات المزدوجة المتتالية (Double Submission)
        if (isSubmitting) return;

        if (!validate()) {
            // التمرير السلس لأول حقل يحتوي على خطأ لتنبيه الزبون
            setTimeout(() => {
                const firstErrorElement = document.querySelector('.input-error, .error-message');
                if (firstErrorElement) {
                    firstErrorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    // التركيز على الحقل إذا كان قابلاً للكتابة
                    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(firstErrorElement.tagName)) {
                        firstErrorElement.focus({ preventScroll: true });
                    }
                }
            }, 100);
            return;
        }
        setIsSubmitting(true);

        // حفظ المبالغ قبل التفريغ
        const finalTotal = displayTotal;
        const finalShipping = displayShipping;
        const metaData = getMetaPixelData();
        const eventId = generateEventId(); // توليد معرف فريد للحدث

        // تنسيق السلة بشكل صريح لتتوافق مع أي نوع من أنواع الباك اند (خصوصاً variant_id)
        const formattedCart = cart.map(item => ({
            ...item,
            product_id: item.product?.id || item.product_id,
            variant_id: item.variant?.id || item.variant_id,
            quantity: Number(item.quantity) || 1,
            price: Number((item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0)),
            cost_price: Number(item.variant?.cost_price || item.product?.cost_price || 0)
        }));

        const currentPlatform = Capacitor.getPlatform();

        const orderData = {
            total: finalTotal,
            items: formattedCart,
            cart: formattedCart, // توفير السلة بأسماء بديلة لتفادي ضياعها
            order_items: formattedCart,
            customerNumber: formData.phone,
            governorate: formData.governorate,
            landmark: formData.landmark,
            notes: formData.notes,
            paymentMethod: formData.paymentMethod,
            couponCode: coupon ? coupon.code : null,
            fcm_token: localStorage.getItem('oneSignalPlayerId') || localStorage.getItem('fcm_token') || null,
            fbc: metaData.fbc || null, // ✅ إضافة fbc المولد
            fbp: metaData.fbp || null, // ✅ إضافة fbp المولد
            event_id: eventId, // ✅ إرسال event_id للسيرفر لدعم CAPI Deduplication
            platform: currentPlatform // ✅ تحديد منصة الطلب (ويب، أندرويد، ios)
        };

        try {
            const response = await fetch('/api/orders/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(orderData)
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'فشل إرسال الطلب');
            }
            const result = await response.json();
            try {
                localStorage.setItem('customer_phone', formData.phone);
                localStorage.setItem('customer_governorate', formData.governorate);
                localStorage.setItem('customer_landmark', formData.landmark);
                // تنظيف المسودة المؤقتة بعد نجاح الطلب
                localStorage.removeItem('checkout_draft_phone');
                localStorage.removeItem('checkout_draft_gov');
                localStorage.removeItem('checkout_draft_landmark');
                localStorage.removeItem('checkout_draft_notes');
                localStorage.setItem('customer_latest_order', result.orderId); // حفظ رقم الطلب كبصمة أمان
            } catch (e) {}

            setIsSuccess(true); // منع صفحة الدفع من إرجاع الزبون للسلة            

            // الانتقال الفوري لصفحة الشكر
            navigate('/thank-you', { 
                state: { 
                    total: finalTotal,
                    shipping: finalShipping,
                    orderId: result.orderId || result.id || 'جاري التوليد',
                    items: cart,
                    eventId: eventId, // ✅ تمرير event_id لصفحة الشكر لضمان تطابقه مع CAPI
                    customerPhone: formData.phone, // تمرير رقم الهاتف لرفع جودة المطابقة
                    customerCity: formData.governorate // تمرير المحافظة
                },
                replace: true
            });

            // التعديل 2: تأخير تفريغ السلة قليلاً لضمان انتقال المتصفح لصفحة الشكر قبل تحديث السياق (Context)
            setTimeout(() => {
                clearCart();
            }, 300);

        } catch (error) {
            toast.error(error.message || 'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى.');
            console.error(error);
            setIsSubmitting(false);
        }
    };

    if (cart.length === 0 && !isSuccess) {
         return null; // منع عرض الصفحة أثناء إعادة التوجيه
    }

    return (
        <div className="container checkout-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'nowrap', gap: '10px' }}>
                <h1 style={{ margin: 0, fontSize: 'clamp(1.2rem, 4vw, 1.8rem)', color: 'var(--text-main)', whiteSpace: 'nowrap' }}>{t('checkout.title')}</h1>
                <button 
                    onClick={() => navigate('/cart')} 
                    className="back-button"
                    style={{ margin: 0, padding: '6px 12px', borderRadius: '50px', fontSize: '0.85rem', whiteSpace: 'nowrap', minHeight: '35px', height: 'auto' }}
                >
                    <FontAwesomeIcon icon={faArrowRight} /> {t('checkout.back_to_cart')}
                </button>
            </div>

            <LazyMotion features={loadFramerFeatures}>
                <m.form 
                    onSubmit={handleSubmit} 
                    className="checkout-layout"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: '30px', alignItems: 'flex-start' }}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                >
                    {/* القسم الأيمن: البيانات وطرق الدفع مجمعة في إطار واحد احترافي */}
                    <div className="checkout-form-container" style={{ flex: '1 1 60%', minWidth: '300px' }}>
                        <div className="checkout-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '24px', boxShadow: '0 8px 30px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '25px' }}>
                            
                            {/* 1. معلومات التوصيل والاتصال مجمعة بدون فواصل */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                <h3 style={{ marginTop: 0, marginBottom: '5px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem', color: 'var(--text-main)' }}>
                                    <div style={{ width: '40px', height: '40px', backgroundColor: 'rgba(229,142,79,0.1)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FontAwesomeIcon icon={faMapMarkerAlt} /></div>
                                    {t('checkout.delivery_info')}
                                </h3>
                                
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor="phone" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 'bold', marginBottom: '6px', display: 'block' }}>{t('checkout.phone')}</label>
                                    {errors.phone && <span className="error-message" style={{ marginBottom: '8px', display: 'block' }}>{errors.phone}</span>}
                                    <div style={{ position: 'relative' }}>
                                        <input 
                                            type="tel" 
                                            id="phone"
                                            name="phone" 
                                            autoComplete="tel"
                                            value={formData.phone} 
                                            onChange={handleChange} 
                                            placeholder={t('checkout.phone_placeholder')}
                                            maxLength="11"
                                            className={`phone-input-large ${errors.phone ? 'input-error' : ''}`}
                                            style={{ width: '100%', direction: 'ltr', textAlign: 'left', fontSize: '1.1rem', padding: '14px 15px', letterSpacing: '2px', fontWeight: 'bold', border: (formData.phone && formData.phone.length === 11 && !errors.phone) ? '2px solid #27ae60' : '1px solid var(--border-color)', borderRadius: '12px', backgroundColor: (formData.phone && formData.phone.length === 11 && !errors.phone) ? '#eafaf1' : 'var(--bg-body)', outline: 'none', transition: 'all 0.3s ease', boxSizing: 'border-box' }}
                                            autoFocus
                                        />
                                        {formData.phone && formData.phone.length === 11 && !errors.phone && (
                                            <FontAwesomeIcon icon={faCheckCircle} style={{ position: 'absolute', right: '15px', top: '50%', transform: 'translateY(-50%)', color: '#27ae60', fontSize: '1.2rem' }} />
                                        )}
                                    </div>
                                </div>
                                
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label htmlFor="governorate" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 'bold', marginBottom: '6px', display: 'block' }}>{t('checkout.governorate')}</label>
                                    <select 
                                        id="governorate"
                                        name="governorate" 
                                        autoComplete="address-level1"
                                        value={formData.governorate} 
                                        onChange={handleChange}
                                        className={errors.governorate ? 'input-error' : ''}
                                    style={{ width: '100%', padding: '14px 15px', fontSize: '1rem', border: '1px solid var(--border-color)', borderRadius: '12px', backgroundColor: 'var(--bg-body)', outline: 'none', transition: 'all 0.3s ease', cursor: 'pointer', boxSizing: 'border-box' }}
                                    >
                                        <option value="">{t('checkout.select_governorate')}</option>
                                        {governorates.map(gov => (
                                            <option key={gov} value={gov}>{gov}</option>
                                        ))}
                                    </select>
                                        {errors.governorate && <span className="error-message" style={{ marginTop: '8px', display: 'block' }}>{errors.governorate}</span>}
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                        <label htmlFor="landmark" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 'bold', margin: 0, display: 'block' }}>{t('checkout.landmark')}</label>
                                        <button 
                                            type="button" 
                                            onClick={detectLocationDetails} 
                                            style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', padding: 0, display: 'flex', alignItems: 'center', gap: '5px' }}
                                        >
                                            <FontAwesomeIcon icon={faMapMarkerAlt} /> {t('checkout.locate_me')}
                                        </button>
                                    </div>
                                    <input 
                                        type="text" 
                                        id="landmark"
                                        name="landmark" 
                                        autoComplete="street-address"
                                        value={formData.landmark} 
                                        onChange={handleChange} 
                                    placeholder={t('checkout.landmark_placeholder')}
                                        className={errors.landmark ? 'input-error' : ''}
                                    style={{ width: '100%', padding: '14px 15px', fontSize: '1rem', border: '1px solid var(--border-color)', borderRadius: '12px', backgroundColor: 'var(--bg-body)', outline: 'none', transition: 'all 0.3s ease', boxSizing: 'border-box' }}
                                    />
                                        {errors.landmark && <span className="error-message" style={{ marginTop: '8px', display: 'block' }}>{errors.landmark}</span>}
                                </div>
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                <label htmlFor="notes" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 'bold', marginBottom: '6px', display: 'block' }}>{t('checkout.notes')}</label>
                                <textarea 
                                    id="notes"
                                    name="notes" 
                                    value={formData.notes} 
                                    onChange={handleChange} 
                                    placeholder={t('checkout.notes_placeholder')}
                                style={{ width: '100%', padding: '14px 15px', fontSize: '1rem', minHeight: '80px', border: '1px solid var(--border-color)', borderRadius: '12px', backgroundColor: 'var(--bg-body)', outline: 'none', transition: 'all 0.3s ease', resize: 'vertical', boxSizing: 'border-box' }}
                                />
                            </div>
                            </div>
                        </div>
                    </div>

                    {/* القسم الأيسر: ملخص الطلب الثابت */}
                    <div className="checkout-summary-container" style={{ flex: '1 1 30%', minWidth: '300px' }}>
                        <div className="settings-card" style={{ padding: '30px', borderRadius: '24px', border: 'none', boxShadow: '0 10px 40px rgba(0,0,0,0.08)', backgroundColor: 'var(--bg-card)' }}>
                            <h3 style={{ marginTop: 0, marginBottom: '20px', fontSize: '1.3rem', color: 'var(--text-main)', borderBottom: '2px dashed var(--border-color)', paddingBottom: '15px' }}>{t('checkout.order_summary')}</h3>
                            
                            <div className="checkout-items-preview" style={{ maxHeight: '320px', overflowY: 'auto', paddingRight: '5px', marginBottom: '20px' }}>
                        {cart.map((item, index) => {
                            const price = (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                            const variantDetails = item.variant?.attributes ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value).join(' - ') : '';
                            const localizedProductName = getLocalizedField(item.product, 'name') || item.product?.name;
                            return (
                                <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '15px', marginBottom: '15px', padding: '10px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                    <div style={{ position: 'relative' }}>
                                        <img 
                                            src={sanitizeUrl(item.variant?.image_url || item.product?.image_url) || 'https://placehold.co/60x60'} 
                                        alt={item.product?.name || 'المنتج'} 
                                            style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '10px' }} 
                                            loading="lazy"
                                            decoding="async"

                                        />
                                        <span style={{ position: 'absolute', top: '-8px', right: '-8px', backgroundColor: 'var(--text-main)', color: '#fff', width: '22px', height: '22px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold', border: '2px solid var(--bg-card)' }}>
                                            {item.quantity || 1}
                                        </span>
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{localizedProductName}</div>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{variantDetails}</div>
                                    </div>
                                    <div style={{ fontWeight: '900', fontSize: '1rem', color: 'var(--text-main)' }}>
                                        {(Number(price) * (item.quantity || 1)).toLocaleString()}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '1rem', color: 'var(--text-secondary)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{t('cart.subtotal')}:</span>
                                <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{subtotal.toLocaleString()} د.ع</span>
                                </div>
                            {coupon && discountAmount > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span style={{ color: 'var(--primary-color)' }}>{t('cart.discount')} ({coupon.code}):</span>
                                    <span style={{ fontWeight: 'bold', color: '#16a34a' }} dir="ltr">
                                        - {discountAmount.toLocaleString()} د.ع
                                    </span>
                                </div>
                            )}
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>{t('cart.shipping')}:</span>
                                    <span style={{ fontWeight: 'bold', color: displayShipping === 0 ? '#27ae60' : 'var(--text-main)' }}>
                                        {displayShipping === 0 ? t('cart.free_shipping_badge') : `${displayShipping.toLocaleString()} د.ع`}
                                    </span>
                                </div>
                                
                                <div style={{ borderTop: '2px dashed var(--border-color)', marginTop: '10px', paddingTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>{t('cart.total')}:</span>
                                    <span style={{ fontSize: '1.6rem', fontWeight: '900', color: 'var(--primary-color)' }}>{displayTotal.toLocaleString()} د.ع</span>
                                </div>
                            </div>

                            {/* 3. طريقة الدفع (تم نقلها هنا) */}
                            <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
                                <h3 style={{ marginTop: 0, marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem', color: 'var(--text-main)' }}>
                                    <div style={{ width: '30px', height: '30px', backgroundColor: 'rgba(46, 204, 113, 0.1)', color: '#27ae60', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem' }}><FontAwesomeIcon icon={faShieldAlt} /></div>
                                    {t('checkout.payment_method')}
                                </h3>
                                <div className="payment-methods" style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: 0 }}>
                                    {settings.enable_cod === 'true' && (
                                    <label className={`payment-option ${formData.paymentMethod === 'cash_on_delivery' ? 'selected' : ''}`} style={{ padding: '10px 12px', borderRadius: '12px', border: formData.paymentMethod === 'cash_on_delivery' ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: formData.paymentMethod === 'cash_on_delivery' ? 'rgba(229,142,79,0.05)' : 'var(--bg-body)', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', transition: 'all 0.2s', margin: 0, minWidth: 'auto' }}>
                                        <input type="radio" name="paymentMethod" value="cash_on_delivery" checked={formData.paymentMethod === 'cash_on_delivery'} onChange={handleChange} style={{ transform: 'scale(1.2)', margin: 0 }} />
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <div style={{ fontSize: '1.4rem', color: '#27ae60' }}><FontAwesomeIcon icon={faMoneyBillWave} /></div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--text-main)' }}>{t('checkout.cod')}</div>
                                        </div>
                                    </label>
                                    )}
                                    
                                    {settings.enable_zain_cash === 'true' && (
                                    <label className={`payment-option ${formData.paymentMethod === 'zain_cash' ? 'selected' : ''}`} style={{ padding: '10px 12px', borderRadius: '12px', border: formData.paymentMethod === 'zain_cash' ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: formData.paymentMethod === 'zain_cash' ? 'rgba(229,142,79,0.05)' : 'var(--bg-body)', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', transition: 'all 0.2s', margin: 0, minWidth: 'auto' }}>
                                        <input type="radio" name="paymentMethod" value="zain_cash" checked={formData.paymentMethod === 'zain_cash'} onChange={handleChange} style={{ transform: 'scale(1.2)', margin: 0 }} />
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <div style={{ fontSize: '1.4rem', color: '#e67e22' }}><FontAwesomeIcon icon={faMobileScreenButton} /></div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--text-main)' }}>{t('checkout.zain_cash')}</div>
                                        </div>
                                    </label>
                                    )}

                                    {settings.enable_qi_card === 'true' && (
                                    <label className={`payment-option ${formData.paymentMethod === 'qi_card' ? 'selected' : ''}`} style={{ padding: '10px 12px', borderRadius: '12px', border: formData.paymentMethod === 'qi_card' ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: formData.paymentMethod === 'qi_card' ? 'rgba(229,142,79,0.05)' : 'var(--bg-body)', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', transition: 'all 0.2s', margin: 0, minWidth: 'auto' }}>
                                        <input type="radio" name="paymentMethod" value="qi_card" checked={formData.paymentMethod === 'qi_card'} onChange={handleChange} style={{ transform: 'scale(1.2)', margin: 0 }} />
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <div style={{ fontSize: '1.4rem', color: '#9b59b6' }}><FontAwesomeIcon icon={faCreditCard} /></div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--text-main)' }}>{t('checkout.qi_card')}</div>
                                        </div>
                                    </label>
                                    )}
                                </div>
                                
                                {formData.paymentMethod === 'zain_cash' && (
                                    <div className="zain-cash-info" style={{ marginTop: '10px', padding: '12px', borderRadius: '10px', backgroundColor: '#fff8f0', border: '1px dashed #f39c12' }}>
                                        <p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', fontWeight: 'bold', color: '#d35400' }}>{t('checkout.zain_wallet')}</p>
                                        <div style={{ display: 'inline-block', backgroundColor: '#fff', padding: '5px 10px', borderRadius: '6px', fontSize: '1rem', fontWeight: 'bold', letterSpacing: '1px', color: '#e67e22', border: '1px solid #f39c12', direction: 'ltr' }}>{settings.zain_cash_number || t('checkout.not_specified')}</div>
                                    </div>
                                )}
                                {formData.paymentMethod === 'qi_card' && (
                                    <div className="zain-cash-info" style={{ marginTop: '10px', padding: '12px', borderRadius: '10px', backgroundColor: '#f5eef8', border: '1px dashed #9b59b6' }}>
                                        <p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', fontWeight: 'bold', color: '#8e44ad' }}>{t('checkout.qi_account')}</p>
                                        <div style={{ display: 'inline-block', backgroundColor: '#fff', padding: '5px 10px', borderRadius: '6px', fontSize: '1rem', fontWeight: 'bold', letterSpacing: '1px', color: '#9b59b6', border: '1px solid #9b59b6', direction: 'ltr' }}>{settings.qi_card_number || t('checkout.not_specified')}</div>
                                    </div>
                                )}
                                {errors.paymentMethod && <span className="error-message" style={{ marginTop: '8px', fontSize: '0.85rem' }}>{errors.paymentMethod}</span>}
                            </div>

                            {/* تم تفعيل الغلاف (Wrapper) لتثبيت زر الإرسال أسفل الشاشة في الموبايل */}
                            <div className="checkout-submit-wrapper">
                                <div className="floating-total-mobile" style={{ display: 'none' }}>
                                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>{t('cart.total')}:</span>
                                    <span style={{ fontSize: '1.4rem', fontWeight: '900', color: 'var(--primary-color)', lineHeight: 1 }}>{displayTotal.toLocaleString()} <span style={{fontSize: '0.8rem'}}>د.ع</span></span>
                                </div>
                                <button type="submit" className="checkout-btn" disabled={isSubmitting} style={{ width: '100%', marginTop: '15px', padding: '16px', fontSize: '1.2rem', borderRadius: '16px' }}>
                                    {isSubmitting ? t('checkout.processing') : t('checkout.confirm_order')}
                                </button>
                            </div>
                        </div>
                    </div>
                </m.form>
            </LazyMotion>
        </div>
    );
};

export default CheckoutPage;