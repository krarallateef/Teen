// t:\KIDAPro\client\src\SettingsPage.jsx
import React, { useState, useEffect } from 'react';
import './App.css';
import { useTheme } from './context/ThemeContext.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTruck, faPhone, faMoneyBillWave, faMobileAlt, faCreditCard, faTimes, faMapMarkedAlt, faImages, faPlus, faTrash, faArrowUp, faArrowDown } from '@fortawesome/free-solid-svg-icons';
import { faFacebook, faInstagram, faWhatsapp, faTiktok, faGoogle, faApple, faGooglePlay } from '@fortawesome/free-brands-svg-icons';
import { toast } from 'react-toastify';
import { compressImage } from './helpers.js';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    let cleanUrl = url.replace('https://kidapro-backend.krar-allateef.workers.dev', '');
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(cleanUrl) ? cleanUrl : '#';
};

const SettingsPage = () => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [logo, setLogo] = useState('');
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [favicon, setFavicon] = useState('');
    const [uploadingFavicon, setUploadingFavicon] = useState(false);
    const [pageTitle, setPageTitle] = useState('');
    const [themeColor, setThemeColor] = useState('#E58E4F');
    const [maintenanceMode, setMaintenanceMode] = useState(false);
    const [maintenanceMessage, setMaintenanceMessage] = useState('');
    const [showGlobalStock, setShowGlobalStock] = useState(true);
    const [showGlobalStockDetail, setShowGlobalStockDetail] = useState(true);
    const [autoHideOutOfStock, setAutoHideOutOfStock] = useState(false);
    const [stockDetailText, setStockDetailText] = useState('الكمية المتاحة حالياً');
    const [facebook, setFacebook] = useState('');
    const [instagram, setInstagram] = useState('');
    const [whatsapp, setWhatsapp] = useState('');
    const [phone, setPhone] = useState('');
    const [tiktok, setTiktok] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [shippingCost, setShippingCost] = useState('');
    const [freeShippingThreshold, setFreeShippingThreshold] = useState('');
    const [shippingType, setShippingType] = useState('fixed'); // 'fixed' or 'governorate'
    const [governorateShippingCosts, setGovernorateShippingCosts] = useState({});
    
    const [zainCashNumber, setZainCashNumber] = useState('');
    const [qiCardNumber, setQiCardNumber] = useState('');
    const [enableCOD, setEnableCOD] = useState(true);
    const [enableZainCash, setEnableZainCash] = useState(false);
    const [enableQiCard, setEnableQiCard] = useState(false);
    const [activePaymentTab, setActivePaymentTab] = useState('cod');
    
    const [waTemplates, setWaTemplates] = useState({
        pending: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأنه تم استلام طلبك رقم #{orderId} بنجاح وهو الآن بانتظار التأكيد ⏳.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nسيتم مراجعة الطلب والتواصل معك قريباً.\nشكراً لتسوقك معنا! ❤️`,
        processing: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأن طلبك رقم #{orderId} قيد التجهيز الآن ⚙️ وسيتم إعداده للشحن قريباً.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nشكراً لتسوقك معنا! ❤️`,
        shipped: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأنه تم تسليم طلبك رقم #{orderId} لشركة التوصيل 📦 وسيبدأ مساره إليك قريباً.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nشكراً لتسوقك معنا! ❤️`,
        onWay: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأن طلبك رقم #{orderId} أصبح الآن في الطريق إليك 🚚.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nالمندوب سيتواصل معك قريباً، يرجى إبقاء هاتفك متاحاً.\nشكراً لتسوقك معنا! ❤️`,
        details: `🎉 تم استلام طلبكم من *كيدا شوب*\n\n📦 رقم الطلب: #{orderId}\n💰 الإجمالي: {total} د.ع{freeShippingNote}\n🛒 المنتجات:{items}\n\n🔗 لمتابعه حالة الطلب وتحميل الفاتورة:\n{trackingUrl}`
    });
    
    const governorates = [
        "بغداد", "البصرة", "نينوى", "أربيل", "النجف", "ذي قار", "كركوك", 
        "الأنبار", "ديالى", "بابل", "واسط", "القادسية", "السليمانية", 
        "صلاح الدين", "المثنى", "ميسان", "كربلاء", "دهوك"
    ];
    const { isDarkMode, toggleTheme } = useTheme();
    const [activeTab, setActiveTab] = useState('general');

    const [announcementText, setAnnouncementText] = useState('');
    const [announcementBgColor, setAnnouncementBgColor] = useState('#E58E4F');
    const [announcementTextColor, setAnnouncementTextColor] = useState('#111827');
    const [announcementIsActive, setAnnouncementIsActive] = useState(false);
    const [announcementLink, setAnnouncementLink] = useState('');
    const [announcementDirection, setAnnouncementDirection] = useState('static');
    const [announcementHeight, setAnnouncementHeight] = useState('40');
    const [announcementSpeed, setAnnouncementSpeed] = useState('15');
    const [freeShippingSuccessText, setFreeShippingSuccessText] = useState('');
    const [popupAdActive, setPopupAdActive] = useState(false);
    const [popupAdImage, setPopupAdImage] = useState('');
    const [popupAdLink, setPopupAdLink] = useState('');
    const [uploadingPopupImage, setUploadingPopupImage] = useState(false);
    const [fbPixelId, setFbPixelId] = useState('');
    const [tiktokPixelId, setTiktokPixelId] = useState('');
    const [gaTrackingId, setGaTrackingId] = useState('');
    const [gtmContainerId, setGtmContainerId] = useState('');
    const [googlePlayUrl, setGooglePlayUrl] = useState('');
    const [appStoreUrl, setAppStoreUrl] = useState('');
    
    // حالة السلايدر
    const [slides, setSlides] = useState([]);
    const [adminRole, setAdminRole] = useState(null);

    useEffect(() => {
        const fetchUserRole = async () => {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            if (token) {
                try {
                    const res = await fetch('/api/users/me', { headers: { 'Authorization': `Bearer ${token}` } });
                    if (res.ok) {
                        const data = await res.json();
                        setAdminRole(data.user?.role || 'admin');
                    }
                } catch (e) {}
            }
        };
        fetchUserRole();
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            if (!token) return;
            const res = await fetch(`/api/settings?t=${Date.now()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.notification_email) {
                setEmail(data.notification_email);
            }
            if (data.store_logo && data.store_logo !== 'null') {
                setLogo(data.store_logo);
            }
            if (data.store_favicon && data.store_favicon !== 'null') {
                setFavicon(data.store_favicon);
            }
            if (data.page_title) {
                setPageTitle(data.page_title);
            }
            if (data.theme_color) {
                setThemeColor(data.theme_color);
            }
            if (data.maintenance_mode !== undefined) {
                setMaintenanceMode(data.maintenance_mode === 'true');
            }
            if (data.show_global_stock !== undefined) {
                setShowGlobalStock(data.show_global_stock !== 'false');
            }
            if (data.show_global_stock_detail !== undefined) {
                setShowGlobalStockDetail(data.show_global_stock_detail !== 'false');
            }
            if (data.auto_hide_out_of_stock !== undefined) {
                setAutoHideOutOfStock(data.auto_hide_out_of_stock === 'true');
            }
            if (data.stock_detail_text) {
                setStockDetailText(data.stock_detail_text);
            }
            if (data.maintenance_message) {
                setMaintenanceMessage(data.maintenance_message);
            }
            if (data.social_facebook) {
                setFacebook(data.social_facebook);
            }
            if (data.social_instagram) {
                setInstagram(data.social_instagram);
            }
            if (data.social_whatsapp) {
                setWhatsapp(data.social_whatsapp);
            }
            if (data.store_phone) {
                setPhone(data.store_phone);
            }
            if (data.social_tiktok) {
                setTiktok(data.social_tiktok);
            }
            if (data.shipping_cost !== undefined && data.shipping_cost !== null) {
                setShippingCost(data.shipping_cost);
            }
            if (data.free_shipping_threshold !== undefined && data.free_shipping_threshold !== null) {
                setFreeShippingThreshold(data.free_shipping_threshold);
            }
            if (data.shipping_type) {
                setShippingType(data.shipping_type);
            }
            if (data.governorate_shipping_costs) {
                try {
                    setGovernorateShippingCosts(JSON.parse(data.governorate_shipping_costs));
                } catch (e) { console.error(e); }
            }
            if (data.zain_cash_number) setZainCashNumber(data.zain_cash_number);
            if (data.qi_card_number) setQiCardNumber(data.qi_card_number);
            if (data.enable_cod !== undefined) setEnableCOD(data.enable_cod === 'true');
            if (data.enable_zain_cash !== undefined) setEnableZainCash(data.enable_zain_cash === 'true');
            if (data.enable_qi_card !== undefined) setEnableQiCard(data.enable_qi_card === 'true');
            if (data.announcement_text) setAnnouncementText(data.announcement_text);
            if (data.announcement_bg_color) setAnnouncementBgColor(data.announcement_bg_color);
            if (data.announcement_text_color) setAnnouncementTextColor(data.announcement_text_color);
            if (data.announcement_is_active !== undefined) setAnnouncementIsActive(data.announcement_is_active === 'true');
            if (data.announcement_link) setAnnouncementLink(data.announcement_link);
            if (data.announcement_direction) setAnnouncementDirection(data.announcement_direction);
            if (data.announcement_height) setAnnouncementHeight(data.announcement_height);
            if (data.announcement_speed) setAnnouncementSpeed(data.announcement_speed);
            if (data.free_shipping_success_text) setFreeShippingSuccessText(data.free_shipping_success_text);
            if (data.popup_ad_active !== undefined) setPopupAdActive(data.popup_ad_active === 'true');
            if (data.popup_ad_image) setPopupAdImage(data.popup_ad_image);
            if (data.popup_ad_link) setPopupAdLink(data.popup_ad_link);
            if (data.facebook_pixel_id) setFbPixelId(data.facebook_pixel_id);
            if (data.tiktok_pixel_id) setTiktokPixelId(data.tiktok_pixel_id);
            if (data.ga_tracking_id) setGaTrackingId(data.ga_tracking_id);
            if (data.gtm_container_id) setGtmContainerId(data.gtm_container_id);
            if (data.google_play_url) setGooglePlayUrl(data.google_play_url);
            if (data.app_store_url) setAppStoreUrl(data.app_store_url);
            if (data.home_slider) {
                try {
                    setSlides(JSON.parse(data.home_slider));
                } catch (e) { console.error(e); }
            }
            if (data.whatsapp_templates) {
                try {
                    setWaTemplates(JSON.parse(data.whatsapp_templates));
                } catch(e) {}
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const settingsToSave = {
                notification_email: email,
                page_title: pageTitle,
                theme_color: themeColor,
                maintenance_mode: String(maintenanceMode),
                maintenance_message: maintenanceMessage,
                show_global_stock: String(showGlobalStock),
                show_global_stock_detail: String(showGlobalStockDetail),
                auto_hide_out_of_stock: String(autoHideOutOfStock),
                stock_detail_text: stockDetailText,
                social_facebook: facebook,
                social_instagram: instagram,
                social_whatsapp: whatsapp,
                store_phone: phone,
                social_tiktok: tiktok,
                shipping_cost: String(shippingCost),
                free_shipping_threshold: String(freeShippingThreshold),
                shipping_type: shippingType,
                governorate_shipping_costs: JSON.stringify(governorateShippingCosts),
                zain_cash_number: zainCashNumber,
                qi_card_number: qiCardNumber,
                enable_cod: String(enableCOD),
                enable_zain_cash: String(enableZainCash),
                enable_qi_card: String(enableQiCard),
                announcement_text: announcementText,
                announcement_bg_color: announcementBgColor,
                announcement_text_color: announcementTextColor,
                announcement_is_active: String(announcementIsActive),
                announcement_link: announcementLink,
                announcement_direction: announcementDirection,
                announcement_height: String(announcementHeight),
                announcement_speed: String(announcementSpeed),
                free_shipping_success_text: freeShippingSuccessText,
                popup_ad_active: String(popupAdActive),
                popup_ad_image: popupAdImage,
                popup_ad_link: popupAdLink,
                facebook_pixel_id: fbPixelId,
                tiktok_pixel_id: tiktokPixelId,
                ga_tracking_id: gaTrackingId,
                gtm_container_id: gtmContainerId,
                google_play_url: googlePlayUrl,
                app_store_url: appStoreUrl,
                home_slider: JSON.stringify(slides),
                store_logo: logo || '',
                store_favicon: favicon || '',
                whatsapp_templates: JSON.stringify(waTemplates)
            };

            // إرسال جميع البيانات دفعة واحدة (Bulk) لضمان حفظها جميعاً بدون تضارب
            const response = await fetch('/api/settings/bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(settingsToSave)
            });
            
            if (!response.ok) {
                let errorDetails = `خطأ ${response.status}`;
                try {
                    const errData = await response.json();
                    errorDetails = errData.error || errData.message || errorDetails;
                } catch(e) {}
                throw new Error(errorDetails);
            }

            toast.success('تم حفظ الإعدادات بنجاح (بما في ذلك إعدادات الشحن) ✅');
            // تم إيقاف إعادة التحميل لتبقى في نفس التبويب وتكمل عملك براحة
            // setTimeout(() => window.location.reload(), 1500); 
        } catch (error) {
            console.error("Save Error:", error);
            toast.error(`فشل الحفظ ❌: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleLogoUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingLogo(true);
        const webpFile = await compressImage(file);

        const uploadData = new FormData();
        uploadData.append('images', webpFile);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch('/api/upload', { 
                method: 'POST', 
                body: uploadData,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                setLogo(data.urls[0]);
                toast.success('تم رفع الشعار 🖼️، لا تنسَ ضغط "حفظ التغييرات" في الأسفل');
            }
        } catch (error) { 
            toast.error('فشل رفع الشعار'); 
        } finally {
            setUploadingLogo(false);
        }
    };

    const handlePopupImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingPopupImage(true);
        const webpFile = await compressImage(file);

        const uploadData = new FormData();
        uploadData.append('images', webpFile);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch('/api/upload', { 
                method: 'POST', 
                body: uploadData,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                setPopupAdImage(data.urls[0]);
                toast.success('تم رفع صورة الإعلان 🖼️');
            }
        } catch (error) { 
            toast.error('فشل رفع الصورة'); 
        } finally {
            setUploadingPopupImage(false);
        }
    };

    const handleFaviconUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingFavicon(true);
        const webpFile = await compressImage(file);

        const uploadData = new FormData();
        uploadData.append('images', webpFile);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch('/api/upload', { 
                method: 'POST', 
                body: uploadData,
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                setFavicon(data.urls[0]);
                toast.success('تم رفع الأيقونة 🖼️، لا تنسَ ضغط "حفظ التغييرات" في الأسفل');
            }
        } catch (error) { 
            toast.error('فشل رفع الأيقونة'); 
        } finally {
            setUploadingFavicon(false);
        }
    };


    const handleSlideUpload = async (index, e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const webpFile = await compressImage(file, 1920, 0.92);
        const uploadData = new FormData();
        uploadData.append('images', webpFile);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/upload', { method: 'POST', body: uploadData, headers: { 'Authorization': `Bearer ${token}` }});
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                const newSlides = [...slides];
                newSlides[index].image_url = data.urls[0];
                setSlides(newSlides);
            }
        } catch (error) { toast.error('فشل رفع صورة السلايد'); }
    };

    const addSlide = () => {
        setSlides([...slides, { id: Date.now(), image_url: '', link: '', title: '' }]);
    };

    const removeSlide = (index) => {
        setSlides(slides.filter((_, i) => i !== index));
    };

    const moveSlide = (index, direction) => {
        const newSlides = [...slides];
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= newSlides.length) return;
        [newSlides[index], newSlides[targetIndex]] = [newSlides[targetIndex], newSlides[index]];
        setSlides(newSlides);
    };

    const handleGovernorateCostChange = (gov, value) => {
        if (['__proto__', 'constructor', 'prototype'].includes(gov)) return;
        setGovernorateShippingCosts(prev => ({
            ...prev,
            [gov]: value
        }));
    };

    const handleWaTemplateChange = (key, value) => {
        setWaTemplates(prev => ({
            ...prev,
            [key]: value
        }));
    };

    if (adminRole === 'vendor') {
        return (
            <div className="container settings-page" style={{ textAlign: 'center', paddingTop: '100px' }}>
                <h2 style={{ color: '#e74c3c' }}>ليس لديك صلاحيات للوصول إلى الإعدادات الشاملة</h2>
                <p>هذه الصفحة مخصصة لمدير النظام (Admin) فقط.</p>
            </div>
        );
    }

    return (
        <div className="container settings-page">
            <h1>إعدادات المتجر ⚙️</h1>
            <LazyMotion features={domAnimation}>
                <div className="settings-card">
                <div className="tabs-container" style={{ marginBottom: '30px' }}>
                    <button type="button" className={`tab-btn ${activeTab === 'general' ? 'active' : ''}`} onClick={() => setActiveTab('general')}>المظهر والعام</button>
                    <button type="button" className={`tab-btn ${activeTab === 'slider' ? 'active' : ''}`} onClick={() => setActiveTab('slider')}>السلايدر الرئيسي</button>
                    <button type="button" className={`tab-btn ${activeTab === 'shipping' ? 'active' : ''}`} onClick={() => setActiveTab('shipping')}>إعدادات الشحن</button>
                    <button type="button" className={`tab-btn ${activeTab === 'payment' ? 'active' : ''}`} onClick={() => setActiveTab('payment')}>الدفع</button>
                    <button type="button" className={`tab-btn ${activeTab === 'social' ? 'active' : ''}`} onClick={() => setActiveTab('social')}>وسائل التواصل</button>
                </div>
                <form onSubmit={handleSave} style={{ position: 'relative', paddingBottom: '80px' }}>
                    <AnimatePresence mode="wait">
                {activeTab === 'general' && (
                <m.div key="general" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }}>
                    
                    <div className="settings-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '20px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>معلومات المتجر الأساسية</h3>
                        
                        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '15px' }}>
                            <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                <label>عنوان الموقع (Page Title):</label>
                                <input 
                                    type="text" 
                                    value={pageTitle} 
                                    onChange={(e) => setPageTitle(e.target.value)} 
                                    placeholder="اسم المتجر"
                                />
                            </div>
                            <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                <label>البريد الإلكتروني لإشعارات الطلبات:</label>
                                <input 
                                    type="email" 
                                    value={email} 
                                    onChange={(e) => setEmail(e.target.value)} 
                                    placeholder="example@domain.com"
                                    required
                                />
                            </div>
                            <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                <label>لون المتصفح (Theme Color):</label>
                                <div style={{display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid var(--border-color)', padding: '5px 10px', borderRadius: '12px', height: '54px', boxSizing: 'border-box', backgroundColor: 'var(--bg-card)'}}>
                                    <input 
                                        type="color" 
                                        value={themeColor} 
                                        onChange={(e) => setThemeColor(e.target.value)} 
                                        style={{width: '40px', height: '35px', padding: 0, border: 'none', background: 'none', cursor: 'pointer'}}
                                    />
                                    <span style={{fontFamily: 'monospace', direction: 'ltr', color: 'var(--text-main)'}}>{themeColor}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="settings-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '20px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>هوية المتجر</h3>
                        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                            <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                <label>شعار المتجر (Logo):</label>
                                <div className="logo-upload-container" style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px dashed var(--border-color)', textAlign: 'center' }}>
                                    {logo ? (
                                        <div style={{ position: 'relative', display: 'inline-block', marginBottom: '10px' }}>
                                            <img src={sanitizeUrl(logo)} alt="Store Logo" className="settings-logo-preview" style={{ maxHeight: '60px', objectFit: 'contain' }} />
                                            <button type="button" onClick={() => setLogo('')} className="action-btn-icon delete" style={{ position: 'absolute', top: '-10px', right: '-10px', width: '25px', height: '25px', fontSize: '0.8rem' }} title="إزالة الشعار">
                                                <FontAwesomeIcon icon={faTimes} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div style={{ marginBottom: '10px', color: 'var(--text-secondary)' }}>لم يتم رفع شعار</div>
                                    )}
                                    <input 
                                        type="file" 
                                        accept="image/*" 
                                        onChange={handleLogoUpload}
                                        className="file-input"
                                        disabled={uploadingLogo}
                                    />
                                    {uploadingLogo && <span style={{fontSize: '0.85rem', color: 'var(--primary-color)', display: 'block', marginTop: '5px'}}>جاري الرفع... ⏳</span>}
                                </div>
                            </div>

                            <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                <label>أيقونة الموقع (Favicon):</label>
                                <div className="logo-upload-container" style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px dashed var(--border-color)', textAlign: 'center' }}>
                                    {favicon ? (
                                        <div style={{ position: 'relative', display: 'inline-block', marginBottom: '10px' }}>
                                            <img src={sanitizeUrl(favicon)} alt="Favicon" className="settings-logo-preview" style={{width: '40px', height: '40px', objectFit: 'contain'}} />
                                            <button type="button" onClick={() => setFavicon('')} className="action-btn-icon delete" style={{ position: 'absolute', top: '-10px', right: '-10px', width: '25px', height: '25px', fontSize: '0.8rem' }} title="إزالة الأيقونة">
                                                <FontAwesomeIcon icon={faTimes} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div style={{ marginBottom: '10px', color: 'var(--text-secondary)' }}>لم يتم رفع أيقونة</div>
                                    )}
                                    <input 
                                        type="file" 
                                        accept="image/*" 
                                        onChange={handleFaviconUpload}
                                        className="file-input"
                                        disabled={uploadingFavicon}
                                    />
                                    {uploadingFavicon && <span style={{fontSize: '0.85rem', color: 'var(--primary-color)', display: 'block', marginTop: '5px'}}>جاري الرفع... ⏳</span>}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="settings-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '20px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>إعدادات العرض والمخزون</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                            <input 
                                type="checkbox" 
                                checked={isDarkMode} 
                                onChange={toggleTheme} 
                                    style={{ transform: 'scale(1.2)', marginLeft: '15px' }}
                            />
                                <span style={{ fontWeight: 'bold' }}>تفعيل الوضع الليلي (Dark Mode) 🌙</span>
                        </label>

                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                            <input 
                                type="checkbox" 
                                    checked={showGlobalStock} 
                                    onChange={(e) => setShowGlobalStock(e.target.checked)} 
                                    style={{ transform: 'scale(1.2)', marginLeft: '15px' }} 
                            />
                                <div>
                                    <span style={{ fontWeight: 'bold', display: 'block' }}>إظهار الكمية المتوفرة في بطاقات المنتجات</span>
                                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>يعرض حالة المخزون (مثال: متوفر، نفذت الكمية) على كل بطاقة منتج في القوائم.</span>
                                </div>
                        </label>

                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                            <input 
                                type="checkbox" 
                                    checked={showGlobalStockDetail} 
                                    onChange={(e) => setShowGlobalStockDetail(e.target.checked)} 
                                    style={{ transform: 'scale(1.2)', marginLeft: '15px' }} 
                            />
                                <div>
                                    <span style={{ fontWeight: 'bold', display: 'block' }}>إظهار الكمية المتوفرة في صفحة تفاصيل المنتج</span>
                                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>يعرض الرقم الدقيق للكمية المتبقية من كل منتج للزبون.</span>
                                </div>
                        </label>
                        
                        {showGlobalStockDetail && (
                            <div className="form-group" style={{ padding: '0 15px', animation: 'fadeInUp 0.3s ease' }}>
                                <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>النص الذي يظهر قبل الرقم (مثال: الكمية المتاحة حالياً):</label>
                                <input 
                                    type="text" 
                                    value={stockDetailText} 
                                    onChange={(e) => setStockDetailText(e.target.value)} 
                                    placeholder="الكمية المتاحة حالياً"
                                    style={{ marginTop: '5px' }}
                                />
                            </div>
                        )}
                        </div>
                    </div>

                    <div className="settings-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '20px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>وضع الصيانة</h3>
                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: maintenanceMode ? 'rgba(231, 76, 60, 0.05)' : 'var(--hover-bg)', borderRadius: '12px', border: `1px solid ${maintenanceMode ? '#e74c3c' : 'var(--border-color)'}` }}>
                            <input 
                                type="checkbox" 
                                checked={maintenanceMode} 
                                onChange={(e) => setMaintenanceMode(e.target.checked)} 
                                style={{ transform: 'scale(1.2)', marginLeft: '15px' }} 
                            />
                            <div>
                                <span style={{ fontWeight: 'bold', display: 'block', color: maintenanceMode ? '#e74c3c' : 'var(--text-main)' }}>تفعيل وضع الصيانة (Maintenance Mode) 🛠️</span>
                                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>عند تفعيل هذا الوضع، لن يظهر الموقع للزوار، ولكن يمكنك الدخول إلى لوحة التحكم بحرية.</span>
                            </div>
                        </label>
                        
                        {maintenanceMode && (
                            <div className="form-group" style={{ marginTop: '15px', animation: 'fadeInUp 0.3s ease' }}>
                                <label>رسالة الصيانة التي ستظهر للزوار:</label>
                                <textarea 
                                    value={maintenanceMessage} 
                                    onChange={(e) => setMaintenanceMessage(e.target.value)} 
                                    placeholder="نحن نعمل حالياً على تحسين الموقع لتقديم تجربة أفضل لكم. سنعود قريباً!"
                                    style={{minHeight: '80px', width: '100%', borderRadius: '12px'}}
                                />
                            </div>
                        )}
                    </div>

                    <div className="settings-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', marginBottom: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '20px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>شريط الإعلانات العلوي والنافذة المنبثقة</h3>
                        
                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: announcementIsActive ? 'rgba(39, 174, 96, 0.05)' : 'var(--hover-bg)', borderRadius: '12px', border: `1px solid ${announcementIsActive ? '#27ae60' : 'var(--border-color)'}`, marginBottom: '20px' }}>
                            <input 
                                type="checkbox" 
                                checked={announcementIsActive} 
                                onChange={(e) => setAnnouncementIsActive(e.target.checked)} 
                                style={{ transform: 'scale(1.2)', marginLeft: '15px' }} 
                            />
                            <div>
                                <span style={{ fontWeight: 'bold', display: 'block', color: announcementIsActive ? '#27ae60' : 'var(--text-main)' }}>تفعيل شريط الإعلانات</span>
                                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>يعرض شريطاً أعلى الموقع للإعلانات والعروض المهمة.</span>
                            </div>
                        </label>

                    {announcementIsActive && (
                            <div style={{ animation: 'fadeInUp 0.3s ease' }}>
                                <div className="announcement-preview-container" style={{ marginBottom: '20px', backgroundColor: 'var(--bg-body)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                    <h4 style={{ marginTop: 0, marginBottom: '10px', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>معاينة حية:</h4>
                                <div 
                                    className="announcement-bar-preview"
                                    style={{ 
                                        backgroundColor: announcementBgColor, 
                                        color: announcementTextColor,
                                        height: `${announcementHeight}px`,
                                        borderRadius: '8px',
                                            border: '1px solid rgba(0,0,0,0.1)',
                                        overflow: 'hidden',
                                        whiteSpace: 'nowrap',
                                        position: 'relative',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    <div className={`announcement-content ${announcementDirection}`} style={{ animationDuration: `${announcementSpeed}s` }}>
                                            <p style={{ margin: 0, fontWeight: 'bold' }}>{announcementText || 'نص الإعلان سيظهر هنا...'}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginBottom: '15px' }}>
                                <label>نص الإعلان:</label>
                                <input 
                                    type="text" 
                                    value={announcementText} 
                                    onChange={(e) => setAnnouncementText(e.target.value)} 
                                    placeholder="مثال: خصم 20% على جميع المنتجات بمناسبة العيد!"
                                />
                            </div>

                            <div className="form-group" style={{ marginBottom: '15px' }}>
                                <label>نص استحقاق الشحن المجاني:</label>
                                <input 
                                    type="text" 
                                    value={freeShippingSuccessText} 
                                    onChange={(e) => setFreeShippingSuccessText(e.target.value)} 
                                    placeholder="🎉 مبروك! طلبك مؤهل للشحن المجاني!"
                                />
                                <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>يظهر هذا النص بدلاً من الإعلان عندما يتجاوز الزبون حد الشحن المجاني.</p>
                            </div>

                            <div className="form-group" style={{ marginBottom: '15px' }}>
                                <label>رابط الإعلان (اختياري):</label>
                                <input 
                                    type="text" 
                                    value={announcementLink} 
                                    onChange={(e) => setAnnouncementLink(e.target.value)} 
                                    placeholder="https://..."
                                    style={{ direction: 'ltr', textAlign: 'left' }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '15px' }}>
                                <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                    <label>لون الخلفية:</label>
                                    <div style={{display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid var(--border-color)', padding: '5px 10px', borderRadius: '12px', height: '54px', boxSizing: 'border-box', backgroundColor: 'var(--bg-card)'}}>
                                        <input 
                                            type="color" 
                                            value={announcementBgColor} 
                                            onChange={(e) => setAnnouncementBgColor(e.target.value)} 
                                            style={{width: '40px', height: '35px', padding: 0, border: 'none', background: 'none', cursor: 'pointer'}}
                                        />
                                        <span style={{fontFamily: 'monospace', direction: 'ltr', color: 'var(--text-main)'}}>{announcementBgColor}</span>
                                    </div>
                                </div>
                                <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                                    <label>لون النص:</label>
                                    <div style={{display: 'flex', alignItems: 'center', gap: '10px', border: '1px solid var(--border-color)', padding: '5px 10px', borderRadius: '12px', height: '54px', boxSizing: 'border-box', backgroundColor: 'var(--bg-card)'}}>
                                        <input 
                                            type="color" 
                                            value={announcementTextColor} 
                                            onChange={(e) => setAnnouncementTextColor(e.target.value)} 
                                            style={{width: '40px', height: '35px', padding: 0, border: 'none', background: 'none', cursor: 'pointer'}}
                                        />
                                        <span style={{fontFamily: 'monospace', direction: 'ltr', color: 'var(--text-main)'}}>{announcementTextColor}</span>
                                    </div>
                                </div>
                            </div>

                                <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '0', backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                <div className="form-group" style={{ flex: 1, minWidth: '150px', marginBottom: 0 }}>
                                        <label style={{ fontSize: '0.9rem' }}>حركة النص (Animation):</label>
                                        <select value={announcementDirection} onChange={(e) => setAnnouncementDirection(e.target.value)} style={{ padding: '10px', borderRadius: '8px' }}>
                                        <option value="static">ثابت (بدون حركة)</option>
                                        <option value="rtl">تمرير من اليمين لليسار</option>
                                        <option value="ltr">تمرير من اليسار لليمين</option>
                                        <option value="ttb">انزلاق عمودي (للأسفل)</option>
                                        <option value="btt">انزلاق عمودي (للأعلى)</option>
                                    </select>
                                </div>
                                <div className="form-group" style={{ flex: 1, minWidth: '100px', marginBottom: 0 }}>
                                        <label style={{ fontSize: '0.9rem' }}>السرعة (ثواني):</label>
                                        <input type="number" value={announcementSpeed} onChange={(e) => setAnnouncementSpeed(e.target.value)} min="1" max="60" style={{ padding: '10px', borderRadius: '8px' }} />
                                </div>
                                <div className="form-group" style={{ flex: 1, minWidth: '100px', marginBottom: 0 }}>
                                        <label style={{ fontSize: '0.9rem' }}>الارتفاع (px):</label>
                                        <input type="number" value={announcementHeight} onChange={(e) => setAnnouncementHeight(e.target.value)} min="20" max="100" style={{ padding: '10px', borderRadius: '8px' }} />
                                </div>
                            </div>
                        </div>
                    )}

                        <hr style={{ margin: '20px 0', borderTop: '1px dashed var(--border-color)' }} />
                        <h4 style={{ color: 'var(--text-main)', marginBottom: '15px' }}>إعلان النافذة المنبثقة (Popup Ad)</h4>

                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '15px', backgroundColor: popupAdActive ? 'rgba(39, 174, 96, 0.05)' : 'var(--hover-bg)', borderRadius: '12px', border: `1px solid ${popupAdActive ? '#27ae60' : 'var(--border-color)'}`, marginBottom: '20px' }}>
                            <input 
                                type="checkbox" 
                                checked={popupAdActive} 
                                onChange={(e) => setPopupAdActive(e.target.checked)} 
                                style={{ transform: 'scale(1.2)', marginLeft: '15px' }} 
                            />
                            <div>
                                <span style={{ fontWeight: 'bold', display: 'block', color: popupAdActive ? '#27ae60' : 'var(--text-main)' }}>تفعيل النافذة المنبثقة</span>
                                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>يعرض صورة إعلانية منبثقة عند فتح الموقع لأول مرة.</span>
                            </div>
                        </label>

                        {popupAdActive && (
                            <div style={{ animation: 'fadeInUp 0.3s ease' }}>
                                <div className="form-group" style={{ marginBottom: '15px' }}>
                                    <label>صورة الإعلان:</label>
                                    <div className="logo-upload-container" style={{ backgroundColor: 'var(--bg-body)', padding: '15px', borderRadius: '12px', border: '1px dashed var(--border-color)', textAlign: 'center' }}>
                                        {popupAdImage ? (
                                            <div style={{ position: 'relative', display: 'inline-block', marginBottom: '10px' }}>
                                                <img src={sanitizeUrl(popupAdImage)} alt="Popup Ad" style={{ maxHeight: '150px', objectFit: 'contain', borderRadius: '8px' }} />
                                                <button type="button" onClick={() => setPopupAdImage('')} className="action-btn-icon delete" style={{ position: 'absolute', top: '-10px', right: '-10px', width: '25px', height: '25px', fontSize: '0.8rem' }} title="إزالة الصورة">
                                                    <FontAwesomeIcon icon={faTimes} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div style={{ marginBottom: '10px', color: 'var(--text-secondary)' }}>لم يتم رفع صورة إعلان</div>
                                        )}
                                        <input 
                                            type="file" 
                                            accept="image/*" 
                                            onChange={handlePopupImageUpload}
                                            className="file-input"
                                            disabled={uploadingPopupImage}
                                        />
                                        {uploadingPopupImage && <span style={{fontSize: '0.85rem', color: 'var(--primary-color)', display: 'block', marginTop: '5px'}}>جاري الرفع... ⏳</span>}
                                    </div>
                                </div>

                                <div className="form-group" style={{ marginBottom: '15px' }}>
                                    <label>رابط الإعلان (اختياري - عند النقر على الصورة):</label>
                                    <input 
                                        type="text" 
                                        value={popupAdLink} 
                                        onChange={(e) => setPopupAdLink(e.target.value)} 
                                        placeholder="https://..."
                                        style={{ direction: 'ltr', textAlign: 'left' }}
                                    />
                                </div>
                    <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                        <label><FontAwesomeIcon icon={faTiktok} /> TikTok Pixel ID:</label>
                        <input 
                            type="text" 
                            value={tiktokPixelId} 
                            onChange={(e) => setTiktokPixelId(e.target.value)} 
                            placeholder="مثال: C1234567890ABCDEF"
                        />
                    </div>
                            </div>
                        )}
                    </div>
                </m.div>
                )}

                {activeTab === 'social' && (
                <m.div key="social" className="settings-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }} style={{ backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
                    <h3>وسائل التواصل الاجتماعي</h3>
                    <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faFacebook} /> رابط فيسبوك:</label>
                            <input 
                                type="text" 
                                value={facebook} 
                                onChange={(e) => setFacebook(e.target.value)} 
                                placeholder="https://facebook.com/yourpage"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faInstagram} /> رابط انستغرام:</label>
                            <input 
                                type="text" 
                                value={instagram} 
                                onChange={(e) => setInstagram(e.target.value)} 
                                placeholder="https://instagram.com/yourpage"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faWhatsapp} /> رقم واتساب:</label>
                            <input 
                                type="text" 
                                value={whatsapp} 
                                onChange={(e) => setWhatsapp(e.target.value)} 
                                placeholder="9647800000000"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faPhone} /> رقم الهاتف (للاتصال):</label>
                            <input 
                                type="text" 
                                value={phone} 
                                onChange={(e) => setPhone(e.target.value)} 
                                placeholder="07xxxxxxxxx"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faTiktok} /> رابط تيك توك:</label>
                            <input 
                                type="text" 
                                value={tiktok} 
                                onChange={(e) => setTiktok(e.target.value)} 
                                placeholder="https://tiktok.com/@yourpage"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faGoogle} /> Google Analytics (GA4):</label>
                            <input 
                                type="text" 
                                value={gaTrackingId} 
                                onChange={(e) => setGaTrackingId(e.target.value)} 
                                placeholder="مثال: G-XXXXXXXXXX"
                                dir="ltr"
                            />
                            <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                                أدخل معرف التتبع الخاص بجوجل لمراقبة أداء المتجر.
                            </p>
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faGoogle} /> Google Tag Manager (GTM):</label>
                            <input 
                                type="text" 
                                value={gtmContainerId} 
                                onChange={(e) => setGtmContainerId(e.target.value)} 
                                placeholder="مثال: GTM-XXXXXXX"
                                dir="ltr"
                            />
                            <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                                يوصى به لإدارة جميع بيكسلات التتبع من لوحة واحدة (يحل محل الأكواد الأخرى).
                            </p>
                        </div>
                    </div>

                    <hr style={{ margin: '30px 0', border: '0', borderTop: '1px dashed var(--border-color)' }} />
                    <h3 style={{ marginBottom: '20px' }}>إعدادات التتبع (Pixel) 📊</h3>
                    <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faFacebook} /> Facebook Pixel ID:</label>
                            <input 
                                type="text" 
                                value={fbPixelId} 
                                onChange={(e) => setFbPixelId(e.target.value)} 
                                placeholder="مثال: 123456789012345"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faTiktok} /> TikTok Pixel ID:</label>
                            <input 
                                type="text" 
                                value={tiktokPixelId} 
                                onChange={(e) => setTiktokPixelId(e.target.value)} 
                                placeholder="مثال: C1234567890ABCDEF"
                            />
                        </div>
                    </div>

                    <hr style={{ margin: '30px 0', border: '0', borderTop: '1px dashed var(--border-color)' }} />
                    
                    <h3 style={{ marginBottom: '20px' }}>روابط تطبيقات الموبايل 📱</h3>
                    <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faGooglePlay} /> رابط Google Play (أندرويد):</label>
                            <input 
                                type="url" 
                                value={googlePlayUrl} 
                                onChange={(e) => setGooglePlayUrl(e.target.value)} 
                                placeholder="https://play.google.com/store/apps/details?id=..."
                                dir="ltr"
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label><FontAwesomeIcon icon={faApple} /> رابط App Store (آيفون):</label>
                            <input 
                                type="url" 
                                value={appStoreUrl} 
                                onChange={(e) => setAppStoreUrl(e.target.value)} 
                                placeholder="https://apps.apple.com/app/..."
                                dir="ltr"
                            />
                        </div>
                    </div>
                </m.div>
                )}

                {activeTab === 'slider' && (
                <m.div key="slider" className="settings-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }} style={{ backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '25px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                            <FontAwesomeIcon icon={faImages} />
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.3rem' }}>سلايدر الصفحة الرئيسية</h3>
                    </div>
                    <p style={{fontSize: '0.9rem', color: '#666', marginBottom: '20px'}}>
                        أضف صوراً لعروضك الترويجية لتظهر في أعلى الصفحة الرئيسية. يفضل استخدام صور بعرض 1200 بكسل وارتفاع 400-500 بكسل.
                    </p>

                    {slides.map((slide, index) => (
                        <div key={slide.id} style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '15px', position: 'relative' }}>
                            <div style={{ position: 'absolute', top: '15px', left: '15px', display: 'flex', gap: '5px' }}>
                                <button type="button" onClick={() => moveSlide(index, 'up')} disabled={index === 0} className="action-btn-icon view"><FontAwesomeIcon icon={faArrowUp} /></button>
                                <button type="button" onClick={() => moveSlide(index, 'down')} disabled={index === slides.length - 1} className="action-btn-icon view"><FontAwesomeIcon icon={faArrowDown} /></button>
                                <button type="button" onClick={() => removeSlide(index)} className="action-btn-icon delete"><FontAwesomeIcon icon={faTrash} /></button>
                            </div>
                            <h4 style={{ marginTop: 0, marginBottom: '15px' }}>شريحة #{index + 1}</h4>
                            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1', minWidth: '250px' }}>
                                    <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>الصورة:</label>
                                    {slide.image_url && <img src={sanitizeUrl(slide.image_url)} alt="Slide Preview" style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: '8px', marginBottom: '10px' }} />}
                                    <input type="file" accept="image/*" onChange={(e) => handleSlideUpload(index, e)} />
                                    <div style={{ marginTop: '10px' }}>
                                        <input type="text" placeholder="أو أدخل رابط الصورة مباشرة" value={slide.image_url} onChange={(e) => { const newSlides = [...slides]; newSlides[index].image_url = e.target.value; setSlides(newSlides); }} style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    </div>
                                </div>
                                <div style={{ flex: '2', minWidth: '250px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>الرابط (عند النقر):</label>
                                        <input type="text" placeholder="مثال: /category/فساتين" value={slide.link} onChange={(e) => { const newSlides = [...slides]; newSlides[index].link = e.target.value; setSlides(newSlides); }} style={{ direction: 'ltr', textAlign: 'left' }} />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>نص ترويجي (اختياري):</label>
                                        <input type="text" placeholder="مثال: تشكيلة العيد وصلت!" value={slide.title} onChange={(e) => { const newSlides = [...slides]; newSlides[index].title = e.target.value; setSlides(newSlides); }} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    <button 
                        type="button" 
                        onClick={addSlide} 
                        className="add-product-button" 
                        style={{ backgroundColor: 'transparent', color: 'var(--primary-color)', border: '2px dashed var(--primary-color)', width: '100%', padding: '15px', marginTop: '10px' }}
                    >
                        <FontAwesomeIcon icon={faPlus} /> إضافة شريحة جديدة
                    </button>
                </m.div>
                )}

                {activeTab === 'shipping' && (
                <m.div key="shipping" className="settings-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }} style={{ backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '25px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                            <FontAwesomeIcon icon={faTruck} />
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.3rem' }}>إعدادات الشحن والتوصيل</h3>
                    </div>
                    
                    <div className="form-group" style={{ marginBottom: '25px' }}>
                        <label style={{ fontSize: '1.1rem', marginBottom: '15px' }}>نوع تسعير الشحن:</label>
                        <div className="payment-methods">
                            <label className={`payment-option ${shippingType === 'fixed' ? 'selected' : ''}`} style={{ justifyContent: 'center', padding: '20px', flexDirection: 'column', gap: '15px' }}>
                                <input 
                                    type="radio" 
                                    name="shippingType" 
                                    value="fixed" 
                                    checked={shippingType === 'fixed'} 
                                    onChange={(e) => setShippingType(e.target.value)} 
                                    style={{ display: 'none' }}
                                />
                                <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: shippingType === 'fixed' ? 'rgba(229, 142, 79, 0.15)' : 'var(--hover-bg)', color: shippingType === 'fixed' ? 'var(--primary-color)' : '#999', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', transition: 'all 0.3s' }}>
                                    <FontAwesomeIcon icon={faTruck} />
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: shippingType === 'fixed' ? 'var(--primary-color)' : 'var(--text-main)' }}>تكلفة ثابتة</div>
                                    <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px' }}>سعر واحد لجميع المحافظات</div>
                                </div>
                            </label>
                            
                            <label className={`payment-option ${shippingType === 'governorate' ? 'selected' : ''}`} style={{ justifyContent: 'center', padding: '20px', flexDirection: 'column', gap: '15px' }}>
                                <input 
                                    type="radio" 
                                    name="shippingType" 
                                    value="governorate" 
                                    checked={shippingType === 'governorate'} 
                                    onChange={(e) => setShippingType(e.target.value)} 
                                    style={{ display: 'none' }}
                                />
                                <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: shippingType === 'governorate' ? 'rgba(52, 152, 219, 0.15)' : 'var(--hover-bg)', color: shippingType === 'governorate' ? '#3498db' : '#999', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', transition: 'all 0.3s' }}>
                                    <FontAwesomeIcon icon={faMapMarkedAlt} />
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: shippingType === 'governorate' ? '#3498db' : 'var(--text-main)' }}>حسب المحافظة</div>
                                    <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px' }}>تحديد سعر مختلف لكل محافظة</div>
                                </div>
                            </label>
                        </div>
                    </div>

                    <div style={{ backgroundColor: 'var(--hover-bg)', padding: '25px', borderRadius: '15px', border: '1px solid var(--border-color)', marginBottom: '25px' }}>
                        <div className="form-group" style={{ marginBottom: shippingType === 'fixed' ? '20px' : '0' }}>
                            <label style={{ fontWeight: 'bold' }}>حد الشحن المجاني (د.ع):</label>
                            <div className="search-input-wrapper" style={{ maxWidth: '100%', marginTop: '8px' }}>
                                <FontAwesomeIcon icon={faMoneyBillWave} className="search-icon" style={{ left: '15px', right: 'auto', color: '#27ae60' }} />
                                <input 
                                    type="number" 
                                    value={freeShippingThreshold} 
                                    onChange={(e) => setFreeShippingThreshold(e.target.value)} 
                                    placeholder="مثال: 50000"
                                    style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', backgroundColor: 'var(--bg-card)' }}
                                />
                            </div>
                            <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '8px'}}>
                                إذا تجاوز إجمالي الطلب هذا المبلغ، سيصبح الشحن مجانياً. اترك الحقل فارغاً للإلغاء.
                            </p>
                        </div>

                        {shippingType === 'fixed' && (
                            <div className="form-group" style={{ marginBottom: '0' }}>
                                <label style={{ fontWeight: 'bold' }}>تكلفة الشحن الافتراضية (د.ع):</label>
                                <div className="search-input-wrapper" style={{ maxWidth: '100%', marginTop: '8px' }}>
                                    <FontAwesomeIcon icon={faTruck} className="search-icon" style={{ left: '15px', right: 'auto', color: 'var(--primary-color)' }} />
                                    <input 
                                        type="number" 
                                        value={shippingCost} 
                                        onChange={(e) => setShippingCost(e.target.value)} 
                                        placeholder="مثال: 5000"
                                        style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', backgroundColor: 'var(--bg-card)' }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {shippingType === 'governorate' && (
                        <div style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '15px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
                            <h4 style={{ marginTop: 0, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-main)' }}>
                                <div style={{ width: '30px', height: '30px', borderRadius: '8px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <FontAwesomeIcon icon={faMapMarkedAlt} />
                                </div>
                                تسعير المحافظات
                            </h4>
                            <div style={{
                                display: 'grid', 
                                gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', 
                                gap: '15px'
                            }}>
                                {governorates.map(gov => (
                                    <div key={gov} className="form-group" style={{ marginBottom: 0 }}>
                                        <label style={{ fontSize: '0.9rem', marginBottom: '8px', color: 'var(--text-secondary)', fontWeight: 'bold', display: 'block' }}>{gov}</label>
                                        <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                                            <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#aaa', fontSize: '0.8rem', pointerEvents: 'none', fontWeight: 'bold' }}>IQD</span>
                                            <input 
                                                type="number" 
                                                value={governorateShippingCosts[gov] || ''} 
                                                onChange={(e) => handleGovernorateCostChange(gov, e.target.value)}
                                                placeholder="0"
                                                style={{ padding: '10px 10px 10px 40px', textAlign: 'left', direction: 'ltr', fontSize: '0.95rem', backgroundColor: 'var(--hover-bg)' }}
                                            />
                                        </div>
                            </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* قوالب رسائل الواتساب */}
                    <div style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '15px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', marginTop: '25px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '25px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)' }}>
                            <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(37, 211, 102, 0.1)', color: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                                <FontAwesomeIcon icon={faWhatsapp} />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.3rem' }}>قوالب رسائل الواتساب</h3>
                        </div>
                        
                        <div style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', marginBottom: '20px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: 'var(--primary-color)' }}>متغيرات يمكنك استخدامها في الرسائل:</p>
                            <ul style={{ margin: 0, paddingRight: '20px' }}>
                                <li><code>{'{orderId}'}</code> : رقم الطلب</li>
                                <li><code>{'{total}'}</code> : إجمالي الطلب</li>
                                <li><code>{'{freeShippingNote}'}</code> : ملاحظة الشحن المجاني (إن وجدت)</li>
                                <li><code>{'{items}'}</code> : تفاصيل المنتجات (خاص برسالة تفاصيل الطلب فقط)</li>
                                <li><code>{'{trackingUrl}'}</code> : رابط تتبع الطلب (خاص برسالة تفاصيل الطلب فقط)</li>
                            </ul>
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ fontWeight: 'bold' }}>رسالة تفاصيل الطلب (عند الضغط على رقم هاتف الزبون):</label>
                            <textarea value={waTemplates.details} onChange={(e) => handleWaTemplateChange('details', e.target.value)} style={{ minHeight: '120px', width: '100%', borderRadius: '12px', padding: '15px' }} />
                        </div>
                        
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ fontWeight: 'bold' }}>رسالة "بانتظار التأكيد":</label>
                            <textarea value={waTemplates.pending} onChange={(e) => handleWaTemplateChange('pending', e.target.value)} style={{ minHeight: '100px', width: '100%', borderRadius: '12px', padding: '15px' }} />
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ fontWeight: 'bold' }}>رسالة "الطلب قيد التجهيز":</label>
                            <textarea value={waTemplates.processing} onChange={(e) => handleWaTemplateChange('processing', e.target.value)} style={{ minHeight: '100px', width: '100%', borderRadius: '12px', padding: '15px' }} />
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ fontWeight: 'bold' }}>رسالة "تم التسليم لشركة الشحن":</label>
                            <textarea value={waTemplates.shipped} onChange={(e) => handleWaTemplateChange('shipped', e.target.value)} style={{ minHeight: '100px', width: '100%', borderRadius: '12px', padding: '15px' }} />
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ fontWeight: 'bold' }}>رسالة "الطلب في طريقه لك":</label>
                            <textarea value={waTemplates.onWay} onChange={(e) => handleWaTemplateChange('onWay', e.target.value)} style={{ minHeight: '100px', width: '100%', borderRadius: '12px', padding: '15px' }} />
                        </div>
                    </div>
                </m.div>
                )}

                {activeTab === 'payment' && (
                <m.div key="payment" className="settings-section" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }} style={{ backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '25px', paddingBottom: '15px', borderBottom: '1px solid var(--border-color)' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                            <FontAwesomeIcon icon={faMoneyBillWave} />
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.3rem' }}>طرق الدفع المتاحة</h3>
                    </div>

                    {/* بطاقة الدفع عند الاستلام */}
                    <div style={{ backgroundColor: enableCOD ? 'var(--bg-card)' : 'var(--hover-bg)', border: `1px solid ${enableCOD ? 'var(--primary-color)' : 'var(--border-color)'}`, borderRadius: '15px', padding: '20px', marginBottom: '15px', transition: 'all 0.3s', boxShadow: enableCOD ? '0 4px 15px rgba(0,0,0,0.03)' : 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setEnableCOD(!enableCOD)}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                 <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: enableCOD ? 'rgba(229, 142, 79, 0.15)' : '#e5e7eb', color: enableCOD ? 'var(--primary-color)' : '#9ca3af', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', transition: 'all 0.3s' }}>
                                     <FontAwesomeIcon icon={faMoneyBillWave} />
                                 </div>
                                 <div>
                                     <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: enableCOD ? 'var(--primary-color)' : 'var(--text-main)' }}>الدفع عند الاستلام</div>
                                     <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px' }}>الدفع نقداً للمندوب عند استلام الطلب</div>
                                 </div>
                            </div>
                            <div style={{ width: '50px', height: '28px', borderRadius: '30px', backgroundColor: enableCOD ? '#27ae60' : '#ccc', position: 'relative', transition: 'background-color 0.3s', flexShrink: 0 }}>
                                <div style={{ position: 'absolute', top: '4px', left: enableCOD ? '4px' : '26px', width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', transition: 'left 0.3s', boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }}></div>
                            </div>
                        </div>
                    </div>

                    {/* بطاقة زين كاش */}
                    <div style={{ backgroundColor: enableZainCash ? 'var(--bg-card)' : 'var(--hover-bg)', border: `1px solid ${enableZainCash ? '#3498db' : 'var(--border-color)'}`, borderRadius: '15px', padding: '20px', marginBottom: '15px', transition: 'all 0.3s', boxShadow: enableZainCash ? '0 4px 15px rgba(0,0,0,0.03)' : 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setEnableZainCash(!enableZainCash)}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                 <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: enableZainCash ? 'rgba(52, 152, 219, 0.15)' : '#e5e7eb', color: enableZainCash ? '#3498db' : '#9ca3af', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', transition: 'all 0.3s' }}>
                                     <FontAwesomeIcon icon={faMobileAlt} />
                                 </div>
                                 <div>
                                     <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: enableZainCash ? '#3498db' : 'var(--text-main)' }}>زين كاش (Zain Cash)</div>
                                     <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px' }}>استلام المدفوعات عبر محفظة زين كاش الإلكترونية</div>
                                 </div>
                            </div>
                            <div style={{ width: '50px', height: '28px', borderRadius: '30px', backgroundColor: enableZainCash ? '#27ae60' : '#ccc', position: 'relative', transition: 'background-color 0.3s', flexShrink: 0 }}>
                                <div style={{ position: 'absolute', top: '4px', left: enableZainCash ? '4px' : '26px', width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', transition: 'left 0.3s', boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }}></div>
                            </div>
                        </div>
                        {enableZainCash && (
                            <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', animation: 'fadeInUp 0.3s ease' }}>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label style={{ fontWeight: 'bold' }}>رقم المحفظة (Wallet Number):</label>
                                    <div className="search-input-wrapper" style={{ maxWidth: '100%', marginTop: '8px' }}>
                                        <FontAwesomeIcon icon={faMobileAlt} className="search-icon" style={{ left: '15px', right: 'auto', color: '#3498db' }} />
                                        <input 
                                            type="text" 
                                            value={zainCashNumber} 
                                            onChange={(e) => setZainCashNumber(e.target.value)} 
                                            placeholder="مثال: 078xxxxxxxx"
                                            style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', backgroundColor: 'var(--bg-card)' }}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* بطاقة خدمات كي */}
                    <div style={{ backgroundColor: enableQiCard ? 'var(--bg-card)' : 'var(--hover-bg)', border: `1px solid ${enableQiCard ? '#9b59b6' : 'var(--border-color)'}`, borderRadius: '15px', padding: '20px', marginBottom: '15px', transition: 'all 0.3s', boxShadow: enableQiCard ? '0 4px 15px rgba(0,0,0,0.03)' : 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setEnableQiCard(!enableQiCard)}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                 <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: enableQiCard ? 'rgba(155, 89, 182, 0.15)' : '#e5e7eb', color: enableQiCard ? '#9b59b6' : '#9ca3af', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', transition: 'all 0.3s' }}>
                                     <FontAwesomeIcon icon={faCreditCard} />
                                 </div>
                                 <div>
                                     <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: enableQiCard ? '#9b59b6' : 'var(--text-main)' }}>خدمات كي (Qi Services)</div>
                                     <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '5px' }}>الدفع عن طريق بطاقة كي كارد أو الطيف</div>
                                 </div>
                            </div>
                            <div style={{ width: '50px', height: '28px', borderRadius: '30px', backgroundColor: enableQiCard ? '#27ae60' : '#ccc', position: 'relative', transition: 'background-color 0.3s', flexShrink: 0 }}>
                                <div style={{ position: 'absolute', top: '4px', left: enableQiCard ? '4px' : '26px', width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', transition: 'left 0.3s', boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }}></div>
                            </div>
                        </div>
                        {enableQiCard && (
                            <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', animation: 'fadeInUp 0.3s ease' }}>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label style={{ fontWeight: 'bold' }}>رقم الحساب / البطاقة (Account Number):</label>
                                    <div className="search-input-wrapper" style={{ maxWidth: '100%', marginTop: '8px' }}>
                                        <FontAwesomeIcon icon={faCreditCard} className="search-icon" style={{ left: '15px', right: 'auto', color: '#9b59b6' }} />
                                        <input 
                                            type="text" 
                                            value={qiCardNumber} 
                                            onChange={(e) => setQiCardNumber(e.target.value)} 
                                            placeholder="أدخل رقم البطاقة أو الحساب هنا"
                                            style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', backgroundColor: 'var(--bg-card)' }}
                                        />
                                    </div>
                                    <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '8px'}}>
                                        سيظهر هذا الرقم للزبون كإشعار عند إتمام الطلب للتحويل إليه.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </m.div>
                )}
                    </AnimatePresence>

                <div style={{ position: 'fixed', bottom: '25px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, width: '90%', maxWidth: '500px', backgroundColor: 'var(--bg-card)', padding: '10px', borderRadius: '50px', boxShadow: '0 15px 40px rgba(0,0,0,0.15)', border: '1px solid rgba(229,142,79,0.3)', display: 'flex', justifyContent: 'center' }}>
                    <button type="submit" className="checkout-btn" disabled={loading || uploadingLogo || uploadingFavicon} style={{ width: '100%', margin: 0, padding: '15px', borderRadius: '40px', fontSize: '1.2rem', boxShadow: 'none' }}>
                        {loading ? 'جاري الحفظ...' : 'حفظ التغييرات ✅'}
                    </button>
                </div>
                </form>
                </div>
            </LazyMotion>
        </div>
    );
};

export default SettingsPage;
