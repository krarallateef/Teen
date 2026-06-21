// t:\KIDA\client\src\OrdersPage.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import './App.css';
import LoadingSpinner from './LoadingSpinner.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch, faTrashAlt, faPrint, faFilter, faCalendarAlt, faMoneyBillWave, faTimes, faCheck, faEdit, faCopy, faSortUp, faSortDown, faEye, faEyeSlash, faEnvelope, faEnvelopeOpen, faChartPie, faChevronDown, faChevronUp, faBoxOpen, faDownload, faPlus, faSave, faGlobe, faTrashRestore, faStar, faTruckFast, faShoppingCart } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp, faAndroid, faApple } from '@fortawesome/free-brands-svg-icons';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { safeParseItems, escapeHTML, getBaghdadTime } from './helpers.js';
import KidaSwal from './swalUtils.js';
import KidaModal from './components/KidaModal.jsx';
import { toast } from 'react-toastify';
import { useProductsDict } from './context/ProductsDictContext.jsx';
import DOMPurify from 'dompurify';
import { useTranslation } from 'react-i18next';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const isFreeShipping = (product) => {
    if (!product || !product.settings) return false;
    let settings = product.settings;
    if (typeof settings === 'string') {
        try { settings = JSON.parse(settings); } catch(e) { return false; }
    }
    return settings.free_shipping === true || settings.free_shipping === 'true';
};

// دالة ذكية للتحقق من الطلبات المحفوظة مسبقاً بناءً على إجمالي المبالغ
const hasOrderFreeShipping = (order) => {
    if (!order) return false;
    const items = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products) || [];
    const subtotal = items.reduce((sum, item) => sum + (Number(item.price || item.variant?.selling_price || 0) * (item.quantity || 1)), 0);
    const shipping = Number(order.total_amount || order.total || 0) - subtotal;
    return shipping <= 0;
};

const OrdersPage = () => {
    const location = useLocation();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState(new URLSearchParams(location.search).get('search') || '');
    const [filterStatus, setFilterStatus] = useState(''); // حالة لفلتر الحالة
    const [selectedOrders, setSelectedOrders] = useState([]); // حالة للطلبات المحددة
    const [showAdvancedSearch, setShowAdvancedSearch] = useState(false); // إظهار/إخفاء البحث المتقدم
    const [startDate, setStartDate] = useState(''); // بداية التاريخ
    const [endDate, setEndDate] = useState(''); // نهاية التاريخ
    const [filterGovernorate, setFilterGovernorate] = useState(''); // حالة فلتر المحافظة
    const [bulkStatus, setBulkStatus] = useState(''); // حالة لتغيير الحالة الجماعي
    const [sortOrder, setSortOrder] = useState('desc'); // حالة ترتيب الطلبات
    const [showUnreadOnly, setShowUnreadOnly] = useState(false); // فلتر غير المقروءة
    const [showCustomerCancelledOnly, setShowCustomerCancelledOnly] = useState(false); // فلتر الطلبات الملغاة من الزبون
    const [logo, setLogo] = useState('');
    const [showChart, setShowChart] = useState(false); // إظهار/إخفاء الرسم البياني
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [selectedOrderDetails, setSelectedOrderDetails] = useState(null); // حالة للطلب المحدد في النافذة المنبثقة
    const [invoiceOrder, setInvoiceOrder] = useState(null); // حالة فاتورة الطباعة
    const { productsDict } = useProductsDict(); // استخدام السياق الموحد لصور المنتجات
    
    const { t, i18n } = useTranslation();
    const activeLang = (i18n.language || 'ar').split('-')[0];
    const getLocalizedField = (obj, field) => {
        if (!obj) return '';
        if (activeLang === 'en' && obj?.[`${field}_en`]) return obj?.[`${field}_en`];
        if (activeLang === 'ku' && obj?.[`${field}_ku`]) return obj?.[`${field}_ku`];
        return obj?.[field] || '';
    };

    const [waTemplates, setWaTemplates] = useState({
        pending: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأنه تم استلام طلبك رقم #{orderId} بنجاح وهو الآن بانتظار التأكيد ⏳.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nسيتم مراجعة الطلب والتواصل معك قريباً.\nشكراً لتسوقك معنا! ❤️`,
        processing: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأن طلبك رقم #{orderId} قيد التجهيز الآن ⚙️ وسيتم إعداده للشحن قريباً.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nشكراً لتسوقك معنا! ❤️`,
        shipped: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأنه تم تسليم طلبك رقم #{orderId} لشركة التوصيل 📦 وسيبدأ مساره إليك قريباً.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nشكراً لتسوقك معنا! ❤️`,
        onWay: `مرحباً بك من متجر *كيدا شوب* 🌟\n\nنود إعلامك بأن طلبك رقم #{orderId} أصبح الآن في الطريق إليك 🚚.\n\nالمبلغ الإجمالي: {total} د.ع{freeShippingNote}\n\nالمندوب سيتواصل معك قريباً، يرجى إبقاء هاتفك متاحاً.\nشكراً لتسوقك معنا! ❤️`,
        details: `🎉 تم استلام طلبكم من *كيدا شوب*\n\n📦 رقم الطلب: #{orderId}\n💰 الإجمالي: {total} د.ع{freeShippingNote}\n🛒 المنتجات:{items}\n\n🔗 لمتابعه حالة الطلب وتحميل الفاتورة:\n{trackingUrl}`
    });
    
    // حالات تعديل الطلب
    const [isEditingOrder, setIsEditingOrder] = useState(false);
    const [editedItems, setEditedItems] = useState([]);
    const [originalShipping, setOriginalShipping] = useState(0);
    const [productSearchTerm, setProductSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isSearchingProduct, setIsSearchingProduct] = useState(false);
    
    // حالات إنشاء طلب جديد من قبل الإدارة
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createData, setCreateData] = useState({ phone: '', governorate: '', landmark: '', notes: '' });
    const [createItems, setCreateItems] = useState([]);
    const [createSearchTerm, setCreateSearchTerm] = useState('');
    const [createSearchResults, setCreateSearchResults] = useState([]);
    const [isSearchingCreate, setIsSearchingCreate] = useState(false);
    const [createSubmitting, setCreateSubmitting] = useState(false);
    const governoratesList = [
        "بغداد", "البصرة", "نينوى", "أربيل", "النجف", "ذي قار", "كركوك", 
        "الأنبار", "ديالى", "بابل", "واسط", "القادسية", "السليمانية", 
        "صلاح الدين", "المثنى", "ميسان", "كربلاء", "دهوك"
    ];

    // دالة لتلوين الحالة في النافذة المنبثقة
    const getStatusColor = (status) => {
        if (!status) return '#7f8c8d';
        if (status.includes('استلام') || status.includes('مكتمل')) return '#27ae60';
        if (status.includes('تجهيز') || status.includes('معالجة')) return '#f39c12';
        if (status.includes('تأكيد') || status.includes('جديد')) return '#f1c40f';
        if (status.includes('طريق')) return '#9b59b6';
        if (status.includes('شحن') || status.includes('تسليم')) return '#3498db';
        if (status.includes('رفض') || status.includes('ملغي')) return '#e74c3c';
        return '#7f8c8d';
    };

    // دالة لجلب أيقونة المنصة
    const getPlatformIcon = (platform) => {
        if (!platform) return { icon: faGlobe, color: '#3498db', label: 'ويب' };
        if (platform.toLowerCase() === 'android') return { icon: faAndroid, color: '#3DDC84', label: 'أندرويد' };
        if (platform.toLowerCase() === 'ios') return { icon: faApple, color: '#000000', label: 'تطبيق أبل' };
        return { icon: faGlobe, color: '#3498db', label: 'ويب' };
    };

    // حساب العدادات للتبويبات
    const activeOrders = orders.filter(o => !o.is_deleted);
    const counts = {
        all: activeOrders.length,
        pending: activeOrders.filter(o => o.status === 'بانتظار التأكيد').length,
        processing: activeOrders.filter(o => o.status === 'الطلب قيد التجهيز').length,
        shipping: activeOrders.filter(o => o.status === 'تم تسليم لشركة التوصيل').length,
        completed: activeOrders.filter(o => o.status === 'تم استلام الطلب').length,
        rejected: activeOrders.filter(o => o.status === 'تم رفض الطلب').length,
        trash: orders.filter(o => o.is_deleted).length
    };

    const orderStatuses = [
        'بانتظار التأكيد',
        'الطلب قيد التجهيز',
        'تم تسليم لشركة التوصيل',
        'الطلب بطريقه لك',
        'تم استلام الطلب',
        'تم رفض الطلب'
    ];

    // إعداد بيانات الرسم البياني
    const pieData = [
        { name: 'بانتظار التأكيد', value: orders.filter(o => o.status === 'بانتظار التأكيد').length, color: '#f1c40f' },
        { name: 'قيد التجهيز', value: orders.filter(o => o.status === 'الطلب قيد التجهيز').length, color: '#e67e22' },
        { name: 'تم التسليم للشحن', value: orders.filter(o => o.status === 'تم تسليم لشركة التوصيل').length, color: '#3498db' },
        { name: 'الطلب بطريقه لك', value: orders.filter(o => o.status === 'الطلب بطريقه لك').length, color: '#9b59b6' },
        { name: 'المكتملة', value: orders.filter(o => o.status === 'تم استلام الطلب').length, color: '#2ecc71' },
        { name: 'المرفوضة', value: orders.filter(o => o.status === 'تم رفض الطلب').length, color: '#e74c3c' }
    ].filter(item => item.value > 0);

    useEffect(() => {
        fetchOrders();
        fetchLogo();
    }, []);

    const fetchLogo = async () => {
        try {
            const res = await fetch('/api/settings');
            const data = await res.json();
            if (data.store_logo) setLogo(data.store_logo);
            if (data.whatsapp_templates) {
                try {
                    setWaTemplates(JSON.parse(data.whatsapp_templates));
                } catch(e) {}
            }
        } catch (err) {
            console.error(err);
        }
    };

    const fetchOrders = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const response = await fetch('/api/orders', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const data = await response.json();
                const ordersArray = Array.isArray(data) ? data : (data.orders || data.results || []);
                const parsedData = ordersArray.map(order => ({
                    ...order,
                    customerNumber: String(order.customerNumber || order.customer_phone || ''),
                    governorate: String(order.governorate || ''),
                    landmark: String(order.landmark || ''),
                    parsedItems: safeParseItems(order.items || order.cart || order.order_items || order.products)
                }));
                setOrders(parsedData);
            } else {
                toast.error('فشل الاتصال بقاعدة البيانات لجلب الطلبات.');
            }
        } catch (error) {
            console.error("Error fetching orders:", error);
        } finally {
            setLoading(false);
        }
    };


    const handleStatusChange = async (orderId, newStatus) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        // تنبيه الإدارة إذا كان الطلب يحتوي على منتجات بتوصيل مجاني
        const orderToChange = orders.find(o => o.id === orderId);
        if (orderToChange && hasOrderFreeShipping(orderToChange)) {
            toast.info('🚚 تنبيه للإدارة: هذا الطلب يحتوي على منتج يشمل التوصيل المجاني!', { position: 'top-center', autoClose: 6000 });
        }

        // تحديث الواجهة فوراً
        const updatedOrders = orders.map(order => 
            order.id === orderId ? { ...order, status: newStatus } : order
        );
        setOrders(updatedOrders);
        
        try {
            // تحديث قاعدة البيانات
            const res = await fetch(`/api/orders/${orderId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ status: newStatus })
            });

            if (!res.ok) {
                const errData = await res.json();
                toast.error(`❌ فشل تغيير الحالة: ${errData.error || 'حدث خطأ'}`);
                fetchOrders(); // التراجع للحالة الأصلية
                return;
            }
        } catch(e) {
            toast.error('حدث خطأ أثناء الاتصال بالخادم');
            fetchOrders();
            return;
        }
        
        const buildMessage = (template, order) => {
            let msg = template;
            const total = Number(order.total_amount || order.total || 0).toLocaleString();
            const freeShippingNote = hasOrderFreeShipping(order) ? '\n🚚 التوصيل: مجاني' : '';
            msg = msg.replace(/{orderId}/g, order.id);
            msg = msg.replace(/{total}/g, total);
            msg = msg.replace(/{freeShippingNote}/g, freeShippingNote);
            return encodeURIComponent(msg);
        };

        // إرسال إشعار واتساب للزبون عند تغيير الحالة إلى "الطلب بطريقه لك"
        if (newStatus === 'الطلب بطريقه لك') {
            const order = orders.find(o => o.id === orderId);
            if (order && order.customerNumber) {
                const result = await KidaSwal.fire({
                    title: 'إرسال إشعار واتساب؟',
                    text: 'هل تود إرسال إشعار للزبون لإعلامه بأن الطلب في الطريق؟ 💬',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'نعم، إرسال',
                    cancelButtonText: 'تخطي'
                });
                if (result.isConfirmed) {
                    const phone = order.customerNumber.startsWith('0') ? `964${order.customerNumber.substring(1)}` : order.customerNumber;
                    const message = buildMessage(waTemplates.onWay, order);
                    window.open(sanitizeUrl(`https://api.whatsapp.com/send?phone=${phone}&text=${message}`), '_blank');
                }
            }
        } else if (newStatus === 'بانتظار التأكيد') {
            const order = orders.find(o => o.id === orderId);
            if (order && order.customerNumber) {
                const result = await KidaSwal.fire({
                    title: 'إرسال إشعار واتساب؟',
                    text: 'هل تود إرسال إشعار للزبون لتأكيد استلام الطلب؟ 💬',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'نعم، إرسال',
                    cancelButtonText: 'تخطي'
                });
                if (result.isConfirmed) {
                    const phone = order.customerNumber.startsWith('0') ? `964${order.customerNumber.substring(1)}` : order.customerNumber;
                    const message = buildMessage(waTemplates.pending, order);
                    window.open(sanitizeUrl(`https://api.whatsapp.com/send?phone=${phone}&text=${message}`), '_blank');
                }
            }
        } else if (newStatus === 'الطلب قيد التجهيز') {
            const order = orders.find(o => o.id === orderId);
            if (order && order.customerNumber) {
                const result = await KidaSwal.fire({
                    title: 'إرسال إشعار واتساب؟',
                    text: 'هل تود إرسال إشعار للزبون لإعلامه بأن الطلب قيد التجهيز؟ ⚙️',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'نعم، إرسال',
                    cancelButtonText: 'تخطي'
                });
                if (result.isConfirmed) {
                    const phone = order.customerNumber.startsWith('0') ? `964${order.customerNumber.substring(1)}` : order.customerNumber;
                    const message = buildMessage(waTemplates.processing, order);
                    window.open(sanitizeUrl(`https://api.whatsapp.com/send?phone=${phone}&text=${message}`), '_blank');
                }
            }
        } else if (newStatus === 'تم تسليم لشركة التوصيل') {
            const order = orders.find(o => o.id === orderId);
            if (order && order.customerNumber) {
                const result = await KidaSwal.fire({
                    title: 'إرسال إشعار واتساب؟',
                    text: 'هل تود إرسال إشعار للزبون لإعلامه بأنه تم تسليم الطلب لشركة الشحن؟ 📦',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: 'نعم، إرسال',
                    cancelButtonText: 'تخطي'
                });
                if (result.isConfirmed) {
                    const phone = order.customerNumber.startsWith('0') ? `964${order.customerNumber.substring(1)}` : order.customerNumber;
                    const message = buildMessage(waTemplates.shipped, order);
                    window.open(sanitizeUrl(`https://api.whatsapp.com/send?phone=${phone}&text=${message}`), '_blank');
                }
            }
        }
    };

    // نسخ معلومات الزبون
    const handleCopyCustomerInfo = (order) => {
        const total = Number(order.total_amount || order.total || 0).toLocaleString();
        const info = `\uD83D\uDCE6 *رقم الطلب:* #${order.id}\n\uD83D\uDCB0 *المبلغ الإجمالي:* ${total} د.ع\n\uD83D\uDC64 *معلومات الزبون*\n\uD83D\uDCDE *الهاتف:* ${order.customerNumber}\n\uD83D\uDCCD *المحافظة:* ${order.governorate}\n\uD83C\uDFE0 *العنوان:* ${order.landmark}`;
        navigator.clipboard.writeText(info).then(() => toast.success('تم نسخ معلومات الطلب ✅'));
    };

    // توليد رسالة واتساب جاهزة للزبون تحتوي على تفاصيل الطلب
    const getWhatsAppMessage = (order) => {
        const total = Number(order.total_amount || order.total || 0).toLocaleString();
        const trackingUrl = `https://kida-iq.app/track-order?phone=${order.customerNumber || ''}&orderId=${order.id}`;
        const freeShippingNote = hasOrderFreeShipping(order) ? '\n🚚 التوصيل: مجاني' : '';
        
        let itemsText = '';
        const items = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products);
        items.forEach((item) => {
            const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || 'منتج';
            let details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ')) : item.variant_details || 'الافتراضي';
            const qty = item.quantity || 1;
            itemsText += `\n- ${productName} (${details}) x${qty}`;
        });

        let msg = waTemplates.details;
        msg = msg.replace(/{orderId}/g, order.id);
        msg = msg.replace(/{total}/g, total);
        msg = msg.replace(/{freeShippingNote}/g, freeShippingNote);
        msg = msg.replace(/{items}/g, itemsText);
        msg = msg.replace(/{trackingUrl}/g, trackingUrl);
        
        return encodeURIComponent(msg);
    };

    // تعديل معلومات الزبون
    const handleEditCustomerInfo = async (order) => {
        const newPhone = prompt("تعديل رقم الهاتف:", order.customerNumber);
        if (newPhone === null) return; // إلغاء
        
        const newGov = prompt("تعديل المحافظة:", order.governorate);
        if (newGov === null) return;

        const newLandmark = prompt("تعديل العنوان:", order.landmark);
        if (newLandmark === null) return;

        // تحديث الواجهة فوراً
        const updatedOrders = orders.map(o => 
            o.id === order.id ? { ...o, customerNumber: newPhone, governorate: newGov, landmark: newLandmark } : o
        );
        setOrders(updatedOrders);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        await fetch(`/api/orders/${order.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ customerNumber: newPhone, governorate: newGov, landmark: newLandmark })
        });
    };

    // تبديل حالة القراءة (مقروء/غير مقروء)
    const toggleReadStatus = async (orderId) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updatedOrders = orders.map(order => 
            order.id === orderId ? { ...order, isRead: !order.isRead } : order
        );
        setOrders(updatedOrders);
        
        const order = orders.find(o => o.id === orderId);
        await fetch(`/api/orders/${orderId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ isRead: !order.isRead })
        });
    };

    // التعامل مع تحديد طلب واحد
    const handleSelectOrder = (orderId) => {
        setSelectedOrders(prev => {
            if (prev.includes(orderId)) {
                return prev.filter(id => id !== orderId);
            } else {
                return [...prev, orderId];
            }
        });
    };

    // التعامل مع تحديد الكل
    const handleSelectAll = (e) => {
        if (e.target.checked) {
            // تحديد طلبات الصفحة الحالية فقط
            setSelectedOrders(currentOrders.map(order => order.id));
        } else {
            setSelectedOrders([]);
        }
    };

    // حذف الطلبات المحددة
    const handleDeleteSelected = async () => {
        if (selectedOrders.length === 0) return alert('يرجى تحديد طلبات أولاً');
        
        const isTrash = filterStatus === 'trash';

        // التحقق من أن جميع الطلبات المحددة حالتها "تم رفض الطلب"
        if (!isTrash) {
            const cannotBeDeleted = orders.filter(order => selectedOrders.includes(order.id) && order.status !== 'تم رفض الطلب' && order.status !== 'ملغي');
            if (cannotBeDeleted.length > 0) {
                return toast.error('عذراً، لا يمكن نقل الطلب لسلة المحذوفات إلا إذا كانت حالته "تم رفض الطلب" أو "ملغي" لحماية البيانات.');
            }
        }

        const result = await KidaSwal.fire({
            title: isTrash ? 'حذف نهائي؟' : 'نقل لسلة المحذوفات؟',
            text: isTrash ? `هل أنت متأكد من حذف ${selectedOrders.length} طلبات نهائياً؟ لا يمكن التراجع عن هذا الإجراء.` : `سيتم نقل ${selectedOrders.length} طلبات إلى سلة المحذوفات (سيتم حذفها تلقائياً بعد 7 أيام).`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: isTrash ? 'نعم، احذف نهائياً' : 'نعم، انقل للمحذوفات',
            cancelButtonText: 'إلغاء'
        });
        if (!result.isConfirmed) return;

        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const endpoint = isTrash ? '/api/orders/bulk/force' : '/api/orders/bulk';
        try {
            const response = await fetch(endpoint, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ orderIds: selectedOrders })
            });

            if (response.ok) {
                if (isTrash) {
                    setOrders(prev => prev.filter(order => !selectedOrders.includes(order.id)));
                } else {
                    setOrders(prev => prev.map(order => selectedOrders.includes(order.id) ? { ...order, is_deleted: 1 } : order));
                }
                setSelectedOrders([]); // إلغاء التحديد
                toast.success(isTrash ? 'تم الحذف نهائياً بنجاح ✅' : 'تم النقل لسلة المحذوفات بنجاح 🗑️');
            } else {
                const errData = await response.json();
                toast.error(`خطأ: ${errData.error || 'حدث خطأ أثناء الحذف'}`);
            }
        } catch (error) {
            console.error(error);
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setLoading(false);
        }
    };

    // استعادة طلب من سلة المحذوفات
    const handleRestoreOrder = async (orderId) => {
        const result = await KidaSwal.fire({
            title: 'استعادة الطلب؟',
            text: 'هل تود استعادة هذا الطلب من سلة المحذوفات؟',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، استعده',
            cancelButtonText: 'إلغاء'
        });
        if (!result.isConfirmed) return;

        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const response = await fetch(`/api/orders/${orderId}/restore`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                setOrders(prev => prev.map(order => order.id === orderId ? { ...order, is_deleted: 0 } : order));
                toast.success('تمت استعادة الطلب بنجاح ✅');
            } else {
                toast.error('حدث خطأ أثناء الاستعادة');
            }
        } catch (error) {
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setLoading(false);
        }
    };

    // تغيير حالة مجموعة من الطلبات
    const handleBulkStatusUpdate = async () => {
        if (!bulkStatus) return toast.warning('يرجى اختيار الحالة الجديدة أولاً');
        
        // تنبيه في حالة التحديد الجماعي
        const hasFreeShippingOrders = orders.some(o => selectedOrders.includes(o.id) && hasOrderFreeShipping(o));
        const freeShippingNote = hasFreeShippingOrders ? '\n\n🚚 تنبيه: تتضمن هذه الطلبات منتجات بشحن مجاني!' : '';

        const result = await KidaSwal.fire({
            title: 'تأكيد التحديث',
            text: `هل أنت متأكد من تغيير حالة ${selectedOrders.length} طلبات إلى "${bulkStatus}"؟` + freeShippingNote,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، غيّر الحالة',
            cancelButtonText: 'إلغاء'
        });
        if (!result.isConfirmed) return;

        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const response = await fetch('/api/orders/bulk/status', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ orderIds: selectedOrders, status: bulkStatus })
            });

            if (response.ok) {
                // تحديث الحالة محلياً
                const updatedOrders = orders.map(order => 
                    selectedOrders.includes(order.id) ? { ...order, status: bulkStatus } : order
                );
                setOrders(updatedOrders);
                setSelectedOrders([]); // إلغاء التحديد
                setBulkStatus('');
                toast.success('تم تحديث الحالة بنجاح ✅');
            } else {
                const errData = await response.json();
                toast.error(`خطأ: ${errData.error || 'حدث خطأ أثناء التحديث'}`);
                fetchOrders();
            }
        } catch (error) {
            console.error(error);
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setLoading(false);
        }
    };

    // تصفية الطلبات بناءً على رقم الهاتف والحالة
    const filteredOrders = useMemo(() => {
        return orders.filter(order => {
        const isTrashTab = filterStatus === 'trash';
        
        if (isTrashTab && !order.is_deleted) return false;
        if (!isTrashTab && order.is_deleted) return false;

        const matchesStatus = (filterStatus === '' || filterStatus === 'trash') ? true : order.status === filterStatus;
        const term = searchTerm.toLowerCase();
        const cleanIdTerm = term.replace('#', '').trim();
        const matchesSearch = (order.id && order.id.toString().includes(cleanIdTerm)) ||
                              (order.customerNumber && order.customerNumber.toLowerCase().includes(term)) ||
                              (order.governorate && order.governorate.toLowerCase().includes(term)) ||
                              (order.landmark && order.landmark.toLowerCase().includes(term));
        
        let matchesDate = true;
        if (startDate || endDate) {
            const orderDateObj = new Date(order.created_at || order.date);
            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                if (orderDateObj < start) matchesDate = false;
            }
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                if (orderDateObj > end) matchesDate = false;
            }
        }
        
        const matchesGovernorate = filterGovernorate === '' || (order.governorate && order.governorate === filterGovernorate);
        const matchesUnread = showUnreadOnly ? !order.isRead : true;
        const matchesCustomerCancelled = showCustomerCancelledOnly ? (order.status === 'تم رفض الطلب' && order.notes && order.notes.includes('تم إلغاء الطلب من قبل الزبون')) : true;

        return matchesStatus && matchesSearch && matchesDate && matchesGovernorate && matchesUnread && matchesCustomerCancelled;
    }).sort((a, b) => {
        const dateA = new Date(a.created_at || a.date || 0).getTime();
        const dateB = new Date(b.created_at || b.date || 0).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        });
    }, [orders, filterStatus, searchTerm, startDate, endDate, filterGovernorate, showUnreadOnly, showCustomerCancelledOnly, sortOrder]);

    // حساب مجموع المبالغ للطلبات المعروضة (مع استبعاد المرفوضة من الأرباح)
    const totalAmount = useMemo(() => {
        return filteredOrders.reduce((sum, order) => {
            if (order.status === 'تم رفض الطلب' || order.status?.includes('رفض') || order.status === 'ملغي') return sum;
            return sum + (parseFloat(order.total) || 0);
        }, 0);
    }, [filteredOrders]);

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentOrders = filteredOrders.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);

    const getPaymentMethodLabel = (method) => {
        if (method === 'zain_cash') return 'زين كاش 📱';
        return 'الدفع عند الاستلام 💵';
    };

    const handlePrintOrder = (order) => {
        setInvoiceOrder(order);
    };

    const executePrint = () => {
        const order = invoiceOrder;
        if (!order) return;
        
        const appUrl = encodeURIComponent(`https://www.kida-iq.app/links`);
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${appUrl}`;

        const printWindow = window.open('', '', 'width=800,height=600');
        
        const htmlContent = `
            <html dir="rtl">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Invoice_Order_${escapeHTML(String(order.id))}</title>
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 20px; direction: rtl; text-align: right; }
                        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
                        .info-section { margin-bottom: 20px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 15px; }
                        .info-section > div { text-align: right; flex: 1; min-width: 200px; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; direction: rtl; }
                        th, td { border: 1px solid #ddd; padding: 10px; text-align: right; }
                        th { background-color: #f4f4f4; }
                        .total-section { margin-top: 20px; text-align: left; font-size: 1.2rem; font-weight: bold; direction: rtl; }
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
                    <button id="close-invoice-btn" class="no-print" style="width: 100%; padding: 15px; background-color: #e74c3c; color: white; border: none; border-radius: 8px; font-size: 1.1rem; font-weight: bold; margin-bottom: 20px; cursor: pointer; box-shadow: 0 4px 10px rgba(231,76,60,0.3);">إغلاق الفاتورة والعودة ❌</button>
                    <div class="header">
                        ${logo ? `<img src="${escapeHTML(sanitizeUrl(logo))}" alt="Logo" style="height: 80px; margin-bottom: 10px;" />` : ''}
                        <p>فاتورة مبيعات</p>
                    </div>
                    <div class="info-section">
                        <div>
                            <p><strong>رقم الطلب:</strong> #${escapeHTML(String(order.id))}</p>
                        <p><strong>التاريخ:</strong> <span dir="ltr">${order.created_at ? getBaghdadTime(order.created_at, 'date') : ''}</span></p>
                            <p><strong>الحالة:</strong> ${escapeHTML(order.status || '')}</p>
                        </div>
                        <div>
                            <p><strong>الزبون:</strong> ${escapeHTML(order.customerNumber)}</p>
                            <p><strong>العنوان:</strong> ${escapeHTML(order.governorate)}، ${escapeHTML(order.landmark)}</p>
                            <p><strong>طريقة الدفع:</strong> ${order.paymentMethod === 'zain_cash' ? 'زين كاش' : 'الدفع عند الاستلام'}</p>
                            ${order.notes ? `<p><strong>ملاحظات:</strong> ${escapeHTML(order.notes)}</p>` : ''}
                        </div>
                    </div>
                    
                    <table>
                        <thead>
                            <tr>
                                <th>المنتج</th>
                                <th>التفاصيل</th>
                                <th>الكمية</th>
                                <th>السعر</th>
                                <th>الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                        ${(() => {
                            let subtotal = 0;
                            const itemsToPrint = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products);
                            const itemsHtml = itemsToPrint.map(item => {
                            const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || 'منتج غير معروف';
                            let details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ')) : item.variant_details || 'الافتراضي';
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
                                        <td>${escapeHTML(details)}</td>
                                    <td>${escapeHTML(String(qty))}</td>
                                        <td>السعر: ${escapeHTML(String(Number(price).toLocaleString()))} د.ع</td>
                                    <td>${escapeHTML(String((Number(price) * qty).toLocaleString()))} د.ع</td>
                                    </tr>
                                `;
                            }).join('');
                            
                            const total = Number(order.total || order.total_amount || 0);
                            const shippingOrDiscount = total - subtotal;
                            
                            let hasFreeShipping = false;
                            const itemsToPrintForCheck = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products);
                            itemsToPrintForCheck.forEach(item => {
                                let settings = item.product?.settings;
                                if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch(e) {} }
                                if (settings && (settings.free_shipping === true || settings.free_shipping === 'true')) hasFreeShipping = true;
                            });
                            
                            const shippingText = (hasFreeShipping || shippingOrDiscount <= 0) ? '<span style="color: #27ae60; font-weight: bold;">مجاني 🚚</span>' : `<span dir="ltr">${shippingOrDiscount > 0 ? '+' : ''}${escapeHTML(String(shippingOrDiscount.toLocaleString()))}</span> د.ع`;
                            
                            return itemsHtml + `
                                </tbody>
                                </table>
                                <div class="total-section" style="margin-top: 20px; text-align: left;">
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">السعر: ${escapeHTML(String(subtotal.toLocaleString()))} د.ع</p>
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">أجور التوصيل / أخرى: ${shippingText}</p>
                                    <p style="margin: 10px 0 0 0; padding-top: 10px; border-top: 2px dashed #ddd; font-size: 1.3rem; font-weight: bold;">المجموع الكلي: ${escapeHTML(String(total.toLocaleString()))} د.ع</p>
                                </div>
                            `;
                        })()}

                    <div style="text-align: center; margin-top: 40px; border-top: 1px dashed #ddd; padding-top: 20px;">
                        <img src="${escapeHTML(sanitizeUrl(qrCodeUrl))}" alt="تحميل التطبيق" style="width: 100px; height: 100px;" />
                        <p style="font-size: 0.95rem; color: #BF651F; font-weight: bold; margin-top: 10px;">امسح الرمز (QR) للوصول إلى روابطنا وتحميل التطبيقات</p>
                        <div style="display: flex; justify-content: center; gap: 10px; margin-top: 10px;">
                            <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Get it on Google Play" style="height: 35px;" />
                            <img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" alt="Download on the App Store" style="height: 35px;" />
                        </div>
                    </div>
                    <p style="text-align: center; font-size: 1.1rem; color: #333; margin-top: 30px; font-weight: bold;">شكراً لتسوقكم من كيدا شوب، نتمنى لكم يوماً سعيداً! 🌸</p>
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

    const handleViewOrder = async (order) => {
        let items = order.parsedItems || order.items || order.cart || order.order_items || order.products;
        let needsFetch = !items || (typeof items === 'string' && (items.trim() === '[]' || items.trim() === '' || items.trim() === '{}')) || (Array.isArray(items) && items.length === 0);

        if (needsFetch && order.customerNumber) {
            try {
                // محاولة جلب التفاصيل الكاملة من واجهة التتبع (التي نعلم أنها ترجع المنتجات بشكل سليم)
                const res = await fetch(`/api/orders/track?phone=${encodeURIComponent(order.customerNumber)}&orderId=${encodeURIComponent(order.id)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.length > 0) {
                        const fetchedOrder = { ...order, ...data[0], parsedItems: safeParseItems(data[0].items || data[0].cart || data[0].order_items || data[0].products) };
                        setSelectedOrderDetails(fetchedOrder);
                        const parsedItems = fetchedOrder.parsedItems;
                        setEditedItems(parsedItems);
                        const subtotal = parsedItems.reduce((sum, item) => sum + (Number(item.price || item.variant?.selling_price || 0) * (item.quantity || 1)), 0);
                        setOriginalShipping(Number(fetchedOrder.total_amount || fetchedOrder.total || 0) - subtotal);
                        setIsEditingOrder(false);
                        return;
                    }
                }
            } catch (e) {
                console.error("Failed to fetch full order details", e);
            }
        }
        
        const orderToView = { ...order, items: items, parsedItems: order.parsedItems || safeParseItems(items) };
        setSelectedOrderDetails(orderToView);
        
        // إعداد متغيرات التعديل
        const parsedItems = orderToView.parsedItems;
        setEditedItems(parsedItems);
        const subtotal = parsedItems.reduce((sum, item) => sum + (Number(item.price || item.variant?.selling_price || 0) * (item.quantity || 1)), 0);
        setOriginalShipping(Number(order.total_amount || order.total || 0) - subtotal);
        setIsEditingOrder(false);
    };

    const handlePrintOrderAction = async (order) => {
        let items = order.parsedItems || order.items || order.cart || order.order_items || order.products;
        let orderToPrint = order;
        let needsFetch = !items || (typeof items === 'string' && (items.trim() === '[]' || items.trim() === '' || items.trim() === '{}')) || (Array.isArray(items) && items.length === 0);

        if (needsFetch && order.customerNumber) {
            try {
                const res = await fetch(`/api/orders/track?phone=${encodeURIComponent(order.customerNumber)}&orderId=${encodeURIComponent(order.id)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.length > 0) {
                        orderToPrint = { ...order, ...data[0], parsedItems: safeParseItems(data[0].items || data[0].cart || data[0].order_items || data[0].products) };
                    }
                }
            } catch (e) {
                console.error("Failed to fetch full order details", e);
            }
        }
        
        handlePrintOrder(orderToPrint);
    };

    // --- دوال تعديل الطلب ---
    const handleQtyChange = (index, newQty) => {
        const qty = parseInt(newQty);
        if (isNaN(qty) || qty < 1) return;
        const newItems = [...editedItems];
        newItems[index].quantity = qty;
        setEditedItems(newItems);
    };

    const handleRemoveItem = async (index) => {
        const result = await KidaSwal.fire({
            title: 'هل أنت متأكد؟',
            text: 'هل تريد حقاً حذف هذا المنتج من الطلب؟',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، احذف',
            cancelButtonText: 'إلغاء'
        });
        if (result.isConfirmed) {
            const newItems = editedItems.filter((_, i) => i !== index);
            setEditedItems(newItems);
        }
    };

    useEffect(() => {
        const searchProductsForOrder = async () => {
            if (productSearchTerm.trim().length > 1) {
                setIsSearchingProduct(true);
                try {
                    const res = await fetch(`/api/products?search=${encodeURIComponent(productSearchTerm.trim())}`);
                    if (res.ok) {
                        const data = await res.json();
                        setSearchResults(Array.isArray(data.products) ? data.products : []);
                    }
                } catch (e) { console.error(e); } finally { setIsSearchingProduct(false); }
            } else {
                setSearchResults([]);
            }
        };
        const delayDebounceFn = setTimeout(searchProductsForOrder, 400);
        return () => clearTimeout(delayDebounceFn);
    }, [productSearchTerm]);

    const handleAddItemToOrder = (product, variant) => {
        const price = variant.sale_price > 0 && variant.sale_price < variant.selling_price ? variant.sale_price : variant.selling_price;
        const newItem = {
            product_id: product.id,
            product_name: product.name,
            product: product,
            variant_id: variant.id,
            variant: variant,
            price: price,
            quantity: 1,
            cost_price: variant.cost_price || product.cost_price || 0
        };
        setEditedItems([...editedItems, newItem]);
        setProductSearchTerm('');
        setSearchResults([]);
        toast.success('تمت إضافة المنتج للطلب مؤقتاً، اضغط حفظ لتأكيد التعديلات');
    };

    const saveOrderEdits = async () => {
        if (editedItems.length === 0) return toast.error('لا يمكن أن يكون الطلب فارغاً. احذف الطلب بدلاً من ذلك.');
        setLoading(true);
        const newSubtotal = editedItems.reduce((sum, item) => sum + (Number(item.price || item.variant?.selling_price || 0) * (item.quantity || 1)), 0);
        const newTotal = newSubtotal + Number(originalShipping);
        
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/orders/${selectedOrderDetails.id}/update-items`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ items: editedItems, newTotal: newTotal })
            });
            if (res.ok) {
                toast.success('تم تحديث محتويات الطلب بنجاح ✅');
                setIsEditingOrder(false);
                setSelectedOrderDetails(null); // إغلاق النافذة
                fetchOrders(); // تحديث الجدول
            } else {
                const err = await res.json();
                toast.error(err.error || 'فشل التحديث');
            }
        } catch (e) { toast.error('حدث خطأ بالاتصال'); } finally { setLoading(false); }
    };

    // --- دوال إنشاء طلب جديد ---
    useEffect(() => {
        const searchProductsForCreate = async () => {
            if (createSearchTerm.trim().length > 1) {
                setIsSearchingCreate(true);
                try {
                    const res = await fetch(`/api/products?search=${encodeURIComponent(createSearchTerm.trim())}`);
                    if (res.ok) {
                        const data = await res.json();
                        setCreateSearchResults(Array.isArray(data.products) ? data.products : []);
                    }
                } catch (e) { console.error(e); } finally { setIsSearchingCreate(false); }
            } else {
                setCreateSearchResults([]);
            }
        };
        const delayDebounceFn = setTimeout(searchProductsForCreate, 400);
        return () => clearTimeout(delayDebounceFn);
    }, [createSearchTerm]);

    const handleAddCreateItem = (product, variant) => {
        const price = variant.sale_price > 0 && variant.sale_price < variant.selling_price ? variant.sale_price : variant.selling_price;
        setCreateItems(prev => [...prev, {
            product_id: product.id,
            product_name: product.name,
            product: product,
            variant_id: variant.id,
            variant: variant,
            price: price,
            quantity: 1,
            cost_price: variant.cost_price || product.cost_price || 0
        }]);
        setCreateSearchTerm('');
        setCreateSearchResults([]);
        toast.success('تمت إضافة المنتج للطلب المؤقت');
    };

    const handleCreateOrderSubmit = async (e) => {
        e.preventDefault();
        if (createItems.length === 0) return toast.error('يرجى إضافة منتجات للطلب أولاً');
        setCreateSubmitting(true);
        
        let subtotal = 0;
        createItems.forEach(item => subtotal += (Number(item.price) * item.quantity));
        let shippingCost = 5000;
        try {
            const res = await fetch('/api/settings');
            const data = await res.json();
            const defaultShipping = data.shipping_cost ? parseInt(data.shipping_cost) : 5000;
            shippingCost = defaultShipping; // اعتماد السعر الافتراضي أولاً
            if (data.shipping_type === 'governorate' && data.governorate_shipping_costs) {
                const govCosts = JSON.parse(data.governorate_shipping_costs);
                if (govCosts[createData.governorate]) {
                    shippingCost = parseInt(govCosts[createData.governorate]);
                }
            }
            if (data.free_shipping_threshold && subtotal >= parseInt(data.free_shipping_threshold)) {
                shippingCost = 0;
            }
        } catch(e) {}

        const hasFreeShippingItem = createItems.some(item => isFreeShipping(item.product));
        if (hasFreeShippingItem) {
            shippingCost = 0;
        }

        const finalTotal = subtotal + shippingCost;
        const orderData = {
            total: finalTotal,
            items: createItems,
            customerNumber: createData.phone,
            governorate: createData.governorate,
            landmark: createData.landmark,
            notes: createData.notes || 'طلب أُنشئ يدوياً من قبل الإدارة',
            paymentMethod: 'cash_on_delivery',
            platform: 'admin_panel'
        };

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/orders/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(orderData)
            });
            const data = await res.json();
            if (res.ok) {
                toast.success('تم إنشاء الطلب بنجاح ✅');
                setIsCreateModalOpen(false);
                setCreateData({ phone: '', governorate: '', landmark: '', notes: '' });
                setCreateItems([]);
                fetchOrders();
            } else {
                toast.error(data.error || 'فشل إنشاء الطلب');
            }
        } catch(e) {
            toast.error('حدث خطأ بالاتصال بالخادم');
        } finally {
            setCreateSubmitting(false);
        }
    };

    if (loading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="container admin-orders-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
                <h1 style={{ margin: 0 }}>إدارة الطلبات</h1>
                <Link 
                    to="/kida-secure-panel/abandoned-carts" 
                    className="action-button"
                    style={{ 
                        backgroundColor: '#e67e22', 
                        color: '#fff', 
                        padding: '10px 20px', 
                        borderRadius: '8px', 
                        textDecoration: 'none', 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: '8px',
                        fontSize: '1rem',
                        fontWeight: 'bold',
                        boxShadow: '0 4px 10px rgba(230, 126, 34, 0.2)'
                    }} 
                    title="عرض وإدارة السلات المتروكة"
                >
                    <FontAwesomeIcon icon={faShoppingCart} />
                    <span>مراجعة السلات المتروكة</span>
                </Link>
            </div>
            
            {/* فلتر سريع (Tabs) */}
            <div className="tabs-container">
                <button 
                        className={`tab-btn ${filterStatus === '' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus(''); setCurrentPage(1); }}
                >
                    الكل <span className="tab-count">{counts.all}</span>
                </button>
                <button 
                        className={`tab-btn ${filterStatus === 'بانتظار التأكيد' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus('بانتظار التأكيد'); setCurrentPage(1); }}
                >
                    بانتظار التأكيد ⏳ <span className="tab-count">{counts.pending}</span>
                </button>
                <button 
                        className={`tab-btn ${filterStatus === 'الطلب قيد التجهيز' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus('الطلب قيد التجهيز'); setCurrentPage(1); }}
                >
                    قيد التجهيز ⚙️ <span className="tab-count">{counts.processing}</span>
                </button>
                <button 
                        className={`tab-btn ${filterStatus === 'تم تسليم لشركة التوصيل' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus('تم تسليم لشركة التوصيل'); setCurrentPage(1); }}
                >
                    تم التسليم للشحن 🚚 <span className="tab-count">{counts.shipping}</span>
                </button>
                <button 
                        className={`tab-btn ${filterStatus === 'تم استلام الطلب' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus('تم استلام الطلب'); setCurrentPage(1); }}
                >
                    المكتملة ✅ <span className="tab-count">{counts.completed}</span>
                </button>
                <button 
                        className={`tab-btn ${filterStatus === 'تم رفض الطلب' ? 'active' : ''}`}
                    onClick={() => { setFilterStatus('تم رفض الطلب'); setCurrentPage(1); }}
                >
                    المرفوضة ❌ <span className="tab-count">{counts.rejected}</span>
                </button>
            </div>

            {/* شريط البحث والفلتر */}
            <div className="admin-filter-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 20px rgba(0,0,0,0.04)', marginBottom: '25px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '15px', flexWrap: 'wrap', gap: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>
                            <FontAwesomeIcon icon={faFilter} />
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-main)' }}>البحث والتصفية</h3>
                    </div>
                    
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button 
                            onClick={() => setIsCreateModalOpen(true)}
                            className="action-button"
                            style={{ margin: 0, backgroundColor: '#27ae60', padding: '8px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                            <FontAwesomeIcon icon={faPlus} /> إنشاء طلب
                        </button>
                        <button 
                            onClick={() => setShowChart(!showChart)}
                            className="action-button"
                            style={{ margin: 0, backgroundColor: showChart ? 'var(--primary-color)' : 'var(--secondary-color)', padding: '8px 15px', borderRadius: '8px' }}
                        >
                            <FontAwesomeIcon icon={faChartPie} /> {showChart ? 'إخفاء الإحصائيات' : 'إحصائيات'}
                        </button>
      
                        <button 
                            onClick={() => { setFilterStatus(filterStatus === 'trash' ? '' : 'trash'); setCurrentPage(1); }}
                            className="action-button"
                            style={{ margin: 0, backgroundColor: filterStatus === 'trash' ? '#e74c3c' : 'var(--secondary-color)', padding: '8px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                            <FontAwesomeIcon icon={faTrashAlt} /> {filterStatus === 'trash' ? 'العودة للطلبات' : 'سلة المحذوفات 🗑️'} ({counts.trash})
                        </button>

                        {(searchTerm || filterStatus || startDate || endDate || filterGovernorate || showUnreadOnly || showCustomerCancelledOnly) && (
                            <button 
                                onClick={() => { setSearchTerm(''); setFilterStatus(''); setStartDate(''); setEndDate(''); setFilterGovernorate(''); setShowUnreadOnly(false); setShowCustomerCancelledOnly(false); setCurrentPage(1); }}
                                className="action-button delete" 
                                style={{ margin: 0, padding: '8px 15px', fontSize: '0.9rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                <FontAwesomeIcon icon={faTimes} /> مسح الفلاتر
                            </button>
                        )}
                    </div>
                </div>
      
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
                    <div className="search-input-wrapper" style={{ gridColumn: '1 / -1', maxWidth: '100%' }}>
                        <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ left: '15px', right: 'auto', color: 'var(--primary-color)' }} />
                        <input 
                            type="text" 
                            placeholder="ابحث (رقم الطلب، هاتف، محافظة)..." 
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                            className="search-input"
                            style={{ padding: '14px 15px 14px 45px', borderRadius: '12px', border: '1px solid var(--border-color)', fontSize: '1rem', width: '100%', backgroundColor: 'var(--hover-bg)', transition: 'all 0.3s ease' }}
                        />
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>حالة الطلب:</label>
                        <select 
                            value={filterStatus} 
                            onChange={(e) => { setFilterStatus(e.target.value); setCurrentPage(1); }}
                            style={{ padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', width: '100%', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="">جميع الحالات</option>
                            {orderStatuses.map(status => (
                                <option key={status} value={status}>{status}</option>
                            ))}
                        </select>
                    </div>
      
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>تاريخ الطلب (من - إلى):</label>
                        <div style={{ display: 'flex', gap: '10px', width: '100%', flexWrap: 'wrap' }}>
                            <input 
                                type="date" 
                                value={startDate}
                                onChange={(e) => { setStartDate(e.target.value); setCurrentPage(1); }}
                                style={{ flex: 1, minWidth: '100px', padding: '12px 10px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                title="من تاريخ"
                            />
                            <input 
                                type="date" 
                                value={endDate}
                                onChange={(e) => { setEndDate(e.target.value); setCurrentPage(1); }}
                                style={{ flex: 1, minWidth: '100px', padding: '12px 10px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
                                title="إلى تاريخ"
                            />
                        </div>
                    </div>
      
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>المحافظة:</label>
                        <select 
                            value={filterGovernorate} 
                            onChange={(e) => { setFilterGovernorate(e.target.value); setCurrentPage(1); }}
                            style={{ padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', width: '100%', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="">جميع المحافظات</option>
                            {[...new Set(orders.map(o => o.governorate).filter(Boolean))].sort().map(gov => (
                                <option key={gov} value={gov}>{gov}</option>
                            ))}
                        </select>
                    </div>
      
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>تصفية سريعة:</label>
                        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                            <button 
                                onClick={() => { setShowUnreadOnly(!showUnreadOnly); setCurrentPage(1); }}
                                className="action-button"
                                style={{ margin: 0, padding: '12px 5px', borderRadius: '10px', backgroundColor: showUnreadOnly ? '#3498db' : 'var(--bg-body)', color: showUnreadOnly ? 'white' : 'var(--text-main)', border: `1px solid ${showUnreadOnly ? '#3498db' : 'var(--border-color)'}`, flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', transition: 'all 0.2s', fontSize: '0.85rem' }}
                                title="الطلبات غير المقروءة"
                            >
                                <FontAwesomeIcon icon={showUnreadOnly ? faEnvelopeOpen : faEnvelope} /> 
                                غير مقروءة
                            </button>
                            <button 
                                onClick={() => { setShowCustomerCancelledOnly(!showCustomerCancelledOnly); setCurrentPage(1); }}
                                className="action-button"
                                style={{ margin: 0, padding: '12px 5px', borderRadius: '10px', backgroundColor: showCustomerCancelledOnly ? '#e74c3c' : 'var(--bg-body)', color: showCustomerCancelledOnly ? 'white' : 'var(--text-main)', border: `1px solid ${showCustomerCancelledOnly ? '#e74c3c' : 'var(--border-color)'}`, flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', transition: 'all 0.2s', fontSize: '0.85rem' }}
                                title="إلغاء الزبائن"
                            >
                                <FontAwesomeIcon icon={faTimes} /> 
                                إلغاء الزبائن
                            </button>
                        </div>
                    </div>
                </div>
                
                {selectedOrders.length > 0 && (
                    <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong style={{color: 'var(--primary-color)'}}>إجراءات جماعية ({selectedOrders.length}):</strong>
                        {filterStatus !== 'trash' && (
                            <>
                        <select
                            value={bulkStatus}
                            onChange={(e) => setBulkStatus(e.target.value)}
                            style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.9rem', backgroundColor: 'var(--bg-body)' }}
                        >
                            <option value="">تغيير الحالة...</option>
                            {orderStatuses.map(status => (
                                <option key={status} value={status}>{status}</option>
                            ))}
                        </select>
                        <button onClick={handleBulkStatusUpdate} className="action-button edit" style={{ margin: 0, padding: '8px 15px', borderRadius: '8px' }}>
                            <FontAwesomeIcon icon={faCheck} /> تطبيق
                        </button>
                            </>
                        )}
                        <button onClick={handleDeleteSelected} className="action-button delete" style={{ margin: 0, padding: '8px 15px', borderRadius: '8px' }}>
                            <FontAwesomeIcon icon={faTrashAlt} /> {filterStatus === 'trash' ? 'حذف نهائي' : 'نقل للمحذوفات'}
                        </button>
                        {selectedOrders.length === 1 && filterStatus !== 'trash' && (
                            <button onClick={() => handleViewOrder(orders.find(o => o.id === selectedOrders[0]))} className="action-button" style={{ margin: 0, padding: '8px 15px', borderRadius: '8px', backgroundColor: '#3498db' }}>
                                <FontAwesomeIcon icon={faBoxOpen} /> عرض وتعديل الطلب المحدد
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* الرسم البياني */}
            {showChart && pieData.length > 0 && (
                <div className="chart-container" style={{ marginBottom: '20px', animation: 'fadeInUp 0.3s ease', backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <h3 style={{textAlign: 'center', marginBottom: '20px'}}>توزيع حالات الطلبات</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie
                                data={pieData}
                                cx="50%"
                                cy="50%"
                                labelLine={false}
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                outerRadius={100}
                                fill="#8884d8"
                                dataKey="value"
                            >
                                {pieData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            )}

            {/* شريط ملخص النتائج */}
            <div style={{ margin: '10px 0', padding: '15px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <span style={{ fontSize: '1.1rem' }}>عدد الطلبات: <strong>{filteredOrders.length}</strong></span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 'bold', margin: 0 }}>عرض:</label>
                    <select 
                        value={itemsPerPage} 
                        onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                        style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem' }}
                    >
                        <option value={10}>10 طلبات</option>
                        <option value={25}>25 طلب</option>
                        <option value={100}>100 طلب</option>
                    </select>
                </div>
                <span style={{ fontSize: '1.1rem' }}>المجموع الكلي: <strong style={{ color: 'var(--primary-color)' }}>{totalAmount.toLocaleString()} د.ع</strong></span>
            </div>

            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>
                                <input 
                                    type="checkbox" 
                                    onChange={handleSelectAll} 
                                    checked={currentOrders.length > 0 && currentOrders.every(order => selectedOrders.includes(order.id))}
                                />
                            </th>
                            <th>رقم الطلب</th>
                            <th style={{ maxWidth: '200px' }}>معلومات الزبون</th>
                            <th>المبلغ الإجمالي</th>
                            <th>المصدر</th>
                            <th>حالة الطلب</th>
                            <th>إجراءات</th>
                            <th onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                تاريخ الطلب <FontAwesomeIcon icon={sortOrder === 'asc' ? faSortUp : faSortDown} />
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {currentOrders.map(order => (
                            <tr key={order.id} className={`${!order.isRead ? 'unread-order' : ''} row-${(order.status || '').replace(/\s+/g, '-')}`}>
                                <td>
                                    <input 
                                        type="checkbox" 
                                        checked={selectedOrders.includes(order.id)}
                                        onChange={() => handleSelectOrder(order.id)}
                                    />
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    #{order.id}
                                    {hasOrderFreeShipping(order) && (
                                        <span className="free-shipping-badge" style={{ fontSize: '0.6rem', padding: '2px 6px', margin: '0 5px', filter: 'none', boxShadow: 'none', verticalAlign: 'middle' }} title="هذا الطلب يشمل توصيل مجاني">
                                            <FontAwesomeIcon icon={faTruckFast} />
                                        </span>
                                    )}
                                    {!order.isRead && order.status === 'بانتظار التأكيد' && <span className="new-badge-blink">NEW</span>}
                                    {!order.isRead && order.status === 'تم رفض الطلب' && order.notes && order.notes.includes('تم إلغاء الطلب من قبل الزبون') && <span className="new-badge-blink" style={{backgroundColor: '#e74c3c', marginLeft: '5px'}}>إلغاء</span>}
                                    {order.notes && (
                                        <div style={{ marginTop: '8px' }}>
                                            {order.notes.includes('تم إلغاء الطلب من قبل الزبون') ? (
                                                <span style={{ backgroundColor: '#e74c3c', color: 'white', padding: '3px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', display: 'inline-block' }} title={order.notes}>إلغاء الزبون ⚠️</span>
                                            ) : (
                                                <span style={{ backgroundColor: '#f1c40f', color: '#000', padding: '3px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', display: 'inline-block' }} title={order.notes}>يوجد ملاحظة 📝</span>
                                            )}
                                        </div>
                                    )}
                                </td>
                                <td style={{ maxWidth: '200px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div style={{ direction: 'ltr', textAlign: 'right', fontWeight: 'bold', fontSize: '1rem' }}>
                                            <a href={sanitizeUrl(`https://api.whatsapp.com/send?phone=${order.customerNumber.startsWith('0') ? '964' + order.customerNumber.substring(1) : order.customerNumber}&text=${getWhatsAppMessage(order)}`)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-color)', textDecoration: 'none' }} title="إرسال فاتورة وتفاصيل الطلب عبر واتساب">
                                                {order.customerNumber} <FontAwesomeIcon icon={faWhatsapp} style={{ color: '#25D366', marginLeft: '5px' }} />
                                            </a>
                                        </div>
                                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.4' }}>
                                            <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{order.governorate}</span> - {order.landmark}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '5px' }}>
                                            <button onClick={() => handleCopyCustomerInfo(order)} className="action-btn-icon duplicate" style={{ width: '28px', height: '28px', fontSize: '0.8rem' }} data-tooltip="نسخ المعلومات">
                                                <FontAwesomeIcon icon={faCopy} />
                                            </button>
                                            <button onClick={() => handleEditCustomerInfo(order)} className="action-btn-icon edit" style={{ width: '28px', height: '28px', fontSize: '0.8rem' }} data-tooltip="تعديل المعلومات">
                                                <FontAwesomeIcon icon={faEdit} />
                                            </button>
                                        </div>
                                    </div>
                                </td>
                                <td>
                                    <strong style={{ color: 'var(--primary-color)', fontSize: '1.05rem', display: 'block' }}>{Number(order.total || order.total_amount || 0).toLocaleString()} <span style={{ fontSize: '0.8rem' }}>د.ع</span></strong>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', backgroundColor: 'var(--hover-bg)', padding: '2px 6px', borderRadius: '4px', marginTop: '4px', display: 'inline-block' }}>{getPaymentMethodLabel(order.paymentMethod)}</span>
                                </td>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: getPlatformIcon(order.platform).color }} title={getPlatformIcon(order.platform).label}>
                                        <FontAwesomeIcon icon={getPlatformIcon(order.platform).icon} style={{ fontSize: '1.5rem' }} />
                                    </div>
                                </td>
                                <td>
                                    <select 
                                        value={order.status} 
                                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                        className={`status-select status-${order.status.replace(/\s+/g, '-')}`}
                                    >
                                        {orderStatuses.map(status => (
                                            <option key={status} value={status}>{status}</option>
                                        ))}
                                    </select>
                                </td>
                                <td>
                                    {order.is_deleted ? (
                                        <>
                                            <button 
                                                onClick={() => handleRestoreOrder(order.id)} 
                                                className="action-btn-icon view" 
                                                data-tooltip="استعادة الطلب"
                                            >
                                                <FontAwesomeIcon icon={faTrashRestore} />
                                            </button>
                                        </>
                                    ) : (
                                    <div className="order-actions-container">
                                    <button 
                                        onClick={() => handleViewOrder(order)} 
                                        className="action-btn-icon" 
                                    style={{ backgroundColor: 'rgba(52, 152, 219, 0.15)', color: '#3498db', margin: 0 }}
                                        data-tooltip="عرض المحتويات"
                                    >
                                        <FontAwesomeIcon icon={faBoxOpen} />
                                    </button>
                                    <button 
                                        onClick={() => handlePrintOrderAction(order)} 
                                        className="action-btn-icon view" 
                                    style={{ margin: 0 }}
                                        data-tooltip="طباعة الفاتورة"
                                    ><FontAwesomeIcon icon={faPrint} /></button>
                                    <button 
                                        onClick={() => toggleReadStatus(order.id)} 
                                        className={`action-btn-icon ${order.isRead ? 'read' : 'unread'}`}
                                    style={{ margin: 0 }}
                                        data-tooltip={order.isRead ? "تحديد كغير مقروء" : "تحديد كمقروء"}
                                    >
                                        <FontAwesomeIcon icon={order.isRead ? faEyeSlash : faEye} />
                                    </button>
                                    <button 
                                        onClick={() => {
                                            const items = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products);
                                            if (items && items.length > 0) {
                                                const firstItem = items[0];
                                                const productId = firstItem.product?.id || firstItem.product_id || firstItem.id;
                                                if (productId) {
                                                    const reviewUrl = `https://kida-iq.app/product/${productId}?review=true`;
                                                    navigator.clipboard.writeText(reviewUrl).then(() => toast.success('تم نسخ رابط التقييم المباشر 🔗'));
                                                    return;
                                                }
                                            }
                                            toast.error('لا يمكن العثور على المنتج لنسخ الرابط');
                                        }}
                                        className="action-btn-icon" 
                                    style={{ backgroundColor: 'rgba(243, 156, 18, 0.15)', color: '#f39c12', border: '1px solid rgba(243, 156, 18, 0.3)', margin: 0 }}
                                        data-tooltip="نسخ رابط التقييم المباشر"
                                    >
                                        <FontAwesomeIcon icon={faStar} />
                                    </button>
                                    </div>
                                    )}
                                </td>
                                <td>
                                <div style={{ fontWeight: 'bold' }} dir="ltr">{getBaghdadTime(order.created_at, 'date')}</div>
                                <div style={{ fontSize: '0.85rem', color: '#666' }} dir="ltr">{getBaghdadTime(order.created_at, 'time')}</div>
                                </td>
                            </tr>
                        ))}
                        {filteredOrders.length === 0 && (
                            <tr>
                                <td colSpan="8" style={{ textAlign: 'center', padding: '20px' }}>لا توجد طلبات مطابقة للبحث.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {totalPages > 1 && (
                <div className="pagination">
                    <button onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1}>
                        &laquo; السابق
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => (
                        <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={currentPage === i + 1 ? 'active' : ''}>
                            {i + 1}
                        </button>
                    ))}
                    <button onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages}>
                        التالي &raquo;
                    </button>
                </div>
            )}

            {/* نافذة تفاصيل الطلب المنبثقة */}
            <KidaModal
                isOpen={!!selectedOrderDetails}
                onClose={() => setSelectedOrderDetails(null)}
                title={`محتويات الطلب #${selectedOrderDetails?.id}`}
                icon={faBoxOpen}
                maxWidth="800px"
            >
                        {selectedOrderDetails && (() => {
                            const itemsToDisplay = isEditingOrder ? editedItems : (selectedOrderDetails.parsedItems || safeParseItems(selectedOrderDetails.items || selectedOrderDetails.cart || selectedOrderDetails.order_items || selectedOrderDetails.products));
                            let subtotal = 0;
                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                                    {/* أزرار التعديل */}
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '-5px' }}>
                                        {!isEditingOrder ? (
                                            <button onClick={() => setIsEditingOrder(true)} className="action-button edit" style={{ fontSize: '0.95rem', padding: '8px 15px', margin: 0 }}>
                                                <FontAwesomeIcon icon={faEdit} /> تعديل محتويات الطلب
                                            </button>
                                        ) : (
                                            <div style={{ display: 'flex', gap: '10px' }}>
                                                <button onClick={saveOrderEdits} className="action-button" style={{ fontSize: '0.95rem', padding: '8px 15px', margin: 0, backgroundColor: '#27ae60' }}>
                                                    <FontAwesomeIcon icon={faSave} /> حفظ التعديلات
                                                </button>
                                                <button onClick={() => setIsEditingOrder(false)} className="action-button delete" style={{ fontSize: '0.95rem', padding: '8px 15px', margin: 0 }}>إلغاء</button>
                                            </div>
                                        )}
                                    </div>

                                    {/* 1. ملخص سريع */}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', backgroundColor: 'var(--hover-bg)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                        <div style={{ flex: 1, minWidth: '200px' }}>
                                            <h4 style={{ margin: '0 0 10px 0', color: 'var(--text-secondary)' }}>معلومات الزبون</h4>
                                            <div style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '5px', color: 'var(--text-main)' }} dir="ltr">
                                                <a href={sanitizeUrl(`https://api.whatsapp.com/send?phone=${selectedOrderDetails.customerNumber.startsWith('0') ? '964' + selectedOrderDetails.customerNumber.substring(1) : selectedOrderDetails.customerNumber}&text=${getWhatsAppMessage(selectedOrderDetails)}`)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-color)', textDecoration: 'none' }} title="إرسال فاتورة وتفاصيل الطلب عبر واتساب">
                                                    {selectedOrderDetails.customerNumber} <FontAwesomeIcon icon={faWhatsapp} style={{ color: '#25D366', marginLeft: '5px' }} />
                                                </a>
                                            </div>
                                            <div style={{ color: 'var(--text-main)' }}>{selectedOrderDetails.governorate} - {selectedOrderDetails.landmark}</div>
                                        </div>
                                        <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                                            <span style={{ padding: '6px 12px', borderRadius: '20px', backgroundColor: `${getStatusColor(selectedOrderDetails.status)}15`, color: getStatusColor(selectedOrderDetails.status), fontWeight: 'bold', fontSize: '0.9rem', border: `1px solid ${getStatusColor(selectedOrderDetails.status)}40` }}>
                                                {selectedOrderDetails.status}
                                            </span>
                                            <div style={{ fontSize: '0.9rem', color: '#888' }} dir="ltr">
                                            {getBaghdadTime(selectedOrderDetails.created_at, 'full')}
                                            </div>
                                            <div style={{ fontWeight: 'bold', fontSize: '1.3rem', color: 'var(--primary-color)' }}>
                                                {Number(selectedOrderDetails.total_amount || selectedOrderDetails.total || 0).toLocaleString()} د.ع
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. ملاحظات الزبون */}
                                    {selectedOrderDetails.notes && (
                                        <div style={{ padding: '15px', backgroundColor: '#fff9c4', borderRight: '4px solid #f1c40f', borderRadius: '8px', color: '#856404', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <FontAwesomeIcon icon={faEnvelopeOpen} style={{ fontSize: '1.2rem' }} />
                                            <div><strong>ملاحظات الزبون: </strong> {selectedOrderDetails.notes}</div>
                                        </div>
                                    )}

                                    {/* 3. المنتجات */}
                                    <div>
                                        <h4 style={{ margin: '0 0 15px 0', borderBottom: '2px dashed var(--border-color)', paddingBottom: '10px', color: 'var(--text-main)' }}>المنتجات المطلوبة ({itemsToDisplay.length})</h4>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflow: isEditingOrder ? 'visible' : 'hidden' }}>
                                            {itemsToDisplay.map((item, idx) => {
                                                const productName = item.product?.name || item.product_name || item.name || 'منتج غير معروف';
                                                
                                                let details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ')) : item.variant_details || 'الافتراضي';
                                                const price = item.price !== undefined ? item.price : (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || 0));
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
                                                             'https://placehold.co/60x60';
                                                }
                                                
                                                return (
                                                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '15px', backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                                        <div style={{ position: 'relative' }}>
                                                            <img src={sanitizeUrl(imgUrl)} alt={productName} style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '8px' }} />
                                                            <span style={{ position: 'absolute', top: '-8px', right: '-8px', backgroundColor: 'var(--text-main)', color: '#fff', width: '22px', height: '22px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold', border: '2px solid var(--bg-card)' }}>
                                                                {qty}
                                                            </span>
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                                                                <a href={`https://kida-iq.app/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '120px', fontSize: '1rem', fontWeight: 'bold', color: 'var(--primary-color)', textDecoration: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title="عرض المنتج في المتجر">{productName} 🔗</a>
                                                                {item.product && isFreeShipping(item.product) && (
                                                                    <span className="free-shipping-badge" style={{ fontSize: '0.65rem', padding: '2px 8px 2px 12px', margin: 0, filter: 'none', boxShadow: 'none', flexShrink: 0 }}>
                                                                        <FontAwesomeIcon icon={faTruckFast} /> توصيل مجاني
                                                                    </span>
                                                                )}
                                                                {productId && (
                                                                    <Link to={`/kida-secure-panel/products/edit/${productId}`} target="_blank" className="action-btn-icon edit" style={{ flexShrink: 0, width: '26px', height: '26px', fontSize: '0.8rem', padding: 0, margin: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} title="تعديل المنتج">
                                                                        <FontAwesomeIcon icon={faEdit} />
                                                                    </Link>
                                                                )}
                                                            </div>
                                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{details} {sku && <span style={{ fontSize: '0.75rem', backgroundColor: 'var(--hover-bg)', padding: '2px 6px', borderRadius: '4px', marginRight: '5px' }}>{sku}</span>}</div>
                                                            
                                                            {productId && !isEditingOrder && (
                                                                <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                                                                    <button 
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            const reviewUrl = `https://kida-iq.app/product/${productId}?review=true`;
                                                                            const text = `مرحباً، نتمنى أن يكون "${productName}" قد نال إعجابك! 😍\nيسعدنا جداً أن تشاركنا رأيك وتقييمك للمنتج بصدق عبر الرابط التالي:\n${reviewUrl}`;
                                                                            const phone = selectedOrderDetails.customerNumber.startsWith('0') ? '964' + selectedOrderDetails.customerNumber.substring(1) : selectedOrderDetails.customerNumber;
                                                                            window.open(sanitizeUrl(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`), '_blank');
                                                                        }}
                                                                        className="action-button"
                                                                        style={{ padding: '6px 12px', fontSize: '0.85rem', margin: 0, backgroundColor: '#25D366', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                                    >
                                                                        <FontAwesomeIcon icon={faWhatsapp} /> طلب تقييم (واتساب)
                                                                    </button>
                                                                    <button 
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            const reviewUrl = `https://kida-iq.app/product/${productId}?review=true`;
                                                                            navigator.clipboard.writeText(reviewUrl).then(() => toast.success('تم نسخ رابط التقييم المباشر 🔗'));
                                                                        }}
                                                                        className="action-button"
                                                                        style={{ padding: '6px 12px', fontSize: '0.85rem', margin: 0, backgroundColor: '#3498db', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                                    >
                                                                        <FontAwesomeIcon icon={faCopy} /> نسخ رابط التقييم
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div style={{ textAlign: 'left' }}>
                                                            {!isEditingOrder ? (
                                                                <>
                                                            <div style={{ fontWeight: '900', fontSize: '1.1rem', color: 'var(--text-main)' }}>
                                                                {(Number(price) * qty).toLocaleString()} د.ع
                                                            </div>
                                                            <div style={{ fontSize: '0.8rem', color: '#888' }}>
                                                                {Number(price).toLocaleString()} د.ع للقطعة
                                                            </div>
                                                                </>
                                                            ) : (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                                                        <label style={{ fontSize: '0.8rem', color: '#888' }}>الكمية</label>
                                                                        <input 
                                                                            type="number" min="1" value={qty} 
                                                                            onChange={(e) => handleQtyChange(idx, e.target.value)}
                                                                            style={{ width: '60px', padding: '5px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--primary-color)' }}
                                                                        />
                                                                    </div>
                                                                    <button onClick={() => handleRemoveItem(idx)} className="action-btn-icon delete" title="حذف المنتج من الطلب">
                                                                        <FontAwesomeIcon icon={faTimes} />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                            {itemsToDisplay.length === 0 && (
                                                <div style={{ textAlign: 'center', padding: '30px', color: '#888', backgroundColor: 'var(--hover-bg)', borderRadius: '12px' }}>
                                                    هذا الطلب لا يحتوي على منتجات مسجلة، أو أن السلة كانت فارغة وقت الطلب.
                                                </div>
                                            )}
                                        </div>
                                        
                                        {/* واجهة إضافة منتج جديد أثناء التعديل */}
                                        {isEditingOrder && (
                                            <div style={{ marginTop: '20px', padding: '20px', backgroundColor: 'var(--bg-body)', borderRadius: '12px', border: '1px dashed var(--primary-color)' }}>
                                                <h4 style={{ margin: '0 0 10px 0', fontSize: '1rem' }}><FontAwesomeIcon icon={faPlus} /> إضافة منتج للطلب</h4>
                                                <div className="search-input-wrapper" style={{ width: '100%', position: 'relative' }}>
                                                    <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ left: '15px', right: 'auto' }} />
                                                    <input 
                                                        type="text" 
                                                        placeholder="ابحث عن منتج لإضافته..." 
                                                        value={productSearchTerm}
                                                        onChange={(e) => setProductSearchTerm(e.target.value)}
                                                        style={{ width: '100%', padding: '10px 15px 10px 40px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.95rem' }}
                                                    />
                                                    
                                                    {productSearchTerm.length > 1 && (
                                                        <div style={{ position: 'absolute', top: '100%', right: 0, width: '100%', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', zIndex: 100, maxHeight: '250px', overflowY: 'auto', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', marginTop: '5px' }}>
                                                            {isSearchingProduct ? <div style={{ padding: '10px', textAlign: 'center' }}>جاري البحث...</div> : 
                                                             searchResults.length === 0 ? <div style={{ padding: '10px', textAlign: 'center' }}>لا توجد نتائج</div> : 
                                                             searchResults.map(p => (
                                                                <div key={p.id} style={{ padding: '10px', borderBottom: '1px solid #eee' }}>
                                                                    <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>{p.name}</div>
                                                                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                                                        {p.variants?.map(v => (
                                                                            <button key={v.id} onClick={() => handleAddItemToOrder(p, v)} style={{ padding: '4px 8px', fontSize: '0.8rem', backgroundColor: 'var(--hover-bg)', border: '1px solid var(--border-color)', borderRadius: '4px', cursor: 'pointer' }} onMouseOver={e=>e.currentTarget.style.borderColor='var(--primary-color)'} onMouseOut={e=>e.currentTarget.style.borderColor='var(--border-color)'}>
                                                                                {v.attributes?.map(a => a.value).join(' - ') || 'الافتراضي'} ({v.selling_price} د.ع)
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                             ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* 4. ملخص الحساب */}
                                    {itemsToDisplay.length > 0 && (
                                        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '1rem', color: 'var(--text-secondary)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <span>السعر:</span>
                                                <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{subtotal.toLocaleString()} د.ع</span>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span>أجور التوصيل / أخرى:</span>
                                                {!isEditingOrder ? (
                                                    <span style={{ fontWeight: 'bold', color: (hasOrderFreeShipping(selectedOrderDetails) || originalShipping <= 0) ? '#27ae60' : 'var(--text-main)' }} dir="ltr">
                                                        {(hasOrderFreeShipping(selectedOrderDetails) || originalShipping <= 0) ? 'مجاني 🚚' : (originalShipping > 0 ? `+${originalShipping.toLocaleString()}` : originalShipping.toLocaleString()) + ' د.ع'}
                                                    </span>
                                                ) : (
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', direction: 'ltr' }}>
                                                        <span style={{ fontSize: '0.85rem', color: '#888' }}>د.ع</span>
                                                        <input 
                                                            type="number" 
                                                            value={originalShipping} 
                                                            onChange={(e) => setOriginalShipping(e.target.value === '' ? 0 : Number(e.target.value))}
                                                            style={{ width: '80px', padding: '5px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--primary-color)', outline: 'none' }}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '15px', borderTop: '2px dashed var(--border-color)' }}>
                                                <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>الإجمالي الكلي:</span>
                                                <span style={{ fontSize: '1.5rem', fontWeight: '900', color: 'var(--primary-color)' }}>
                                                    {(subtotal + Number(originalShipping)).toLocaleString()} د.ع
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
            </KidaModal>

        {/* نافذة الفاتورة المنبثقة (Modal) */}
        <KidaModal
            isOpen={!!invoiceOrder}
            onClose={() => setInvoiceOrder(null)}
            title={`فاتورة مبيعات - طلب #${invoiceOrder?.id}`}
            icon={faPrint}
            maxWidth="700px"
        >
            {invoiceOrder && (
                <div>
                    <div style={{ textAlign: 'center', marginBottom: '25px', borderBottom: '2px solid var(--border-color)', paddingBottom: '15px' }}>
                        {logo && <img src={sanitizeUrl(logo)} alt="Logo" style={{ height: '70px', marginBottom: '10px', objectFit: 'contain' }} />}
                        <h2 style={{ margin: 0, color: 'var(--text-main)' }}>فاتورة مبيعات</h2>
                        <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>رقم الطلب: #{invoiceOrder.id}</p>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px', marginBottom: '25px', backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px' }}>
                        <div>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>التاريخ:</strong> <span dir="ltr">{getBaghdadTime(invoiceOrder.created_at || invoiceOrder.date || Date.now(), 'date')}</span></p>
                            <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>الزبون:</strong> <span dir="ltr">{invoiceOrder.customer_phone || invoiceOrder.customerNumber}</span></p>
                            <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>الحالة:</strong> <span style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}>{invoiceOrder.status || 'جديد'}</span></p>
                        </div>
                        <div>
                            <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>العنوان:</strong> {invoiceOrder.governorate}، {invoiceOrder.landmark}</p>
                            <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>طريقة الدفع:</strong> {invoiceOrder.payment_method === 'zain_cash' || invoiceOrder.paymentMethod === 'zain_cash' ? 'زين كاش' : 'الدفع عند الاستلام'}</p>
                            {invoiceOrder.notes && <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>ملاحظات:</strong> {invoiceOrder.notes}</p>}
                        </div>
                    </div>

                    <div style={{ width: '100%', overflowX: 'hidden' }}>
                    <table className="admin-product-table" style={{ width: '100%', minWidth: '100%', marginBottom: '20px', fontSize: '0.85rem' }}>
                        <thead>
                            <tr>
                                <th style={{ padding: '10px 5px' }}>المنتج والتفاصيل</th>
                                <th style={{textAlign: 'center', padding: '10px 5px', width: '60px'}}>الكمية</th>
                                <th style={{textAlign: 'center', padding: '10px 5px', width: '80px'}}>السعر</th>
                                <th style={{textAlign: 'center', padding: '10px 5px', width: '90px'}}>الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(() => {
                                let subtotal = 0;
                                const invoiceItems = invoiceOrder.parsedItems || safeParseItems(invoiceOrder.items || invoiceOrder.cart || invoiceOrder.order_items || invoiceOrder.products);
                                return invoiceItems.map((item, idx) => {
                                    const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || 'منتج غير معروف';
                                const details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value).join(' - ')) : item.variant_details || '';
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

                                    return (
                                        <tr key={idx}>
                                            <td style={{ padding: '10px 5px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                    <img src={sanitizeUrl(imgUrl)} alt={productName} style={{ width: '45px', height: '45px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                                                    <div>
                                                        <div style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{productName}</div>
                                                        {productId && <a href={`https://kida-iq.app/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.85rem', color: '#3498db', textDecoration: 'none', display: 'block', marginTop: '4px' }}>رابط المنتج 🔗</a>}
                                                        {details && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{details}</div>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{textAlign: 'center', padding: '10px 5px'}}>{qty}</td>
                                            <td style={{textAlign: 'center', padding: '10px 5px'}}>{Number(price).toLocaleString()} <span style={{fontSize:'0.7rem'}}>د.ع</span></td>
                                            <td style={{textAlign: 'center', fontWeight: 'bold', padding: '10px 5px'}}>{(Number(price) * qty).toLocaleString()} <span style={{fontSize:'0.7rem'}}>د.ع</span></td>
                                        </tr>
                                    );
                                });
                            })()}
                        </tbody>
                    </table>
                    </div>

                    {(() => {
                        let subtotal = 0;
                        let hasFreeShipping = false;
                        const invoiceItems = invoiceOrder.parsedItems || safeParseItems(invoiceOrder.items || invoiceOrder.cart || invoiceOrder.order_items || invoiceOrder.products);
                        invoiceItems.forEach(item => {
                            const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                            subtotal += Number(price) * (item.quantity || 1);
                            let settings = item.product?.settings;
                            if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch(e){} }
                            if (settings && (settings.free_shipping === true || settings.free_shipping === 'true')) hasFreeShipping = true;
                        });
                        const total = Number(invoiceOrder.total || invoiceOrder.total_amount || 0);
                        const shippingOrDiscount = total - subtotal;
                        return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end', padding: '15px', backgroundColor: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                        <span>السعر:</span>
                                    <span>{subtotal.toLocaleString()} د.ع</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                    <span>أجور التوصيل / أخرى:</span>
                                    <span dir="ltr" style={{ color: (hasFreeShipping || shippingOrDiscount <= 0) ? '#27ae60' : 'inherit', fontWeight: (hasFreeShipping || shippingOrDiscount <= 0) ? 'bold' : 'normal' }}>
                                        {(hasFreeShipping || shippingOrDiscount <= 0) ? 'مجاني 🚚' : `${shippingOrDiscount > 0 ? '+' : ''}${shippingOrDiscount.toLocaleString()} د.ع`}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', marginTop: '10px', paddingTop: '10px', borderTop: '2px dashed var(--border-color)', fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
                                    <span>الإجمالي الكلي:</span>
                                    <span style={{ color: 'var(--primary-color)' }}>{total.toLocaleString()} د.ع</span>
                                </div>
                            </div>
                        );
                    })()}

                <div style={{ marginTop: '30px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                        <button onClick={executePrint} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px' }}>
                            <FontAwesomeIcon icon={faPrint} /> طباعة الفاتورة 🖨️
                        </button>
                        <a href={sanitizeUrl(`https://api.whatsapp.com/send?phone=${invoiceOrder?.customerNumber?.startsWith('0') ? '964' + invoiceOrder.customerNumber.substring(1) : invoiceOrder?.customerNumber}&text=${getWhatsAppMessage(invoiceOrder)}`)} target="_blank" rel="noopener noreferrer" className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#25D366', textDecoration: 'none' }}>
                            <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: '1.2rem' }} /> إرسال عبر واتساب
                        </a>
                        <button onClick={() => { toast.info('💡 لتحميل الفاتورة كـ PDF: اختر "حفظ بتنسيق PDF" (Save as PDF) من نافذة الطباعة.', { autoClose: 6000, position: "top-center" }); setTimeout(executePrint, 1000); }} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#e74c3c' }}>
                            <FontAwesomeIcon icon={faDownload} /> تحميل (PDF) 📄
                        </button>
                    </div>
                    <button onClick={() => setInvoiceOrder(null)} className="action-button" style={{ width: '100%', margin: 0, padding: '12px', borderRadius: '10px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', border: '1px solid var(--border-color)', boxShadow: 'none' }}>
                        إغلاق الفاتورة ❌
                    </button>
                </div>
                </div>
            )}
        </KidaModal>

            {/* نافذة إنشاء طلب جديد */}
            <KidaModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                title="إنشاء طلب جديد"
                icon={faPlus}
                maxWidth="800px"
            >
                <form onSubmit={handleCreateOrderSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label>رقم الهاتف *</label>
                            <input type="tel" value={createData.phone} onChange={e => setCreateData({...createData, phone: e.target.value})} required placeholder="07xxxxxxxxx" style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', boxSizing: 'border-box' }} />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label>المحافظة *</label>
                            <select value={createData.governorate} onChange={e => setCreateData({...createData, governorate: e.target.value})} required style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', boxSizing: 'border-box', backgroundColor: 'var(--bg-card)' }}>
                                <option value="">اختر المحافظة...</option>
                                {governoratesList.map(gov => <option key={gov} value={gov}>{gov}</option>)}
                            </select>
                        </div>
                        <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                            <label>العنوان بالتفصيل (أقرب نقطة دالة) *</label>
                            <input type="text" value={createData.landmark} onChange={e => setCreateData({...createData, landmark: e.target.value})} required placeholder="مثال: قرب مول المنصور" style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', boxSizing: 'border-box' }} />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                            <label>ملاحظات (اختياري)</label>
                            <input type="text" value={createData.notes} onChange={e => setCreateData({...createData, notes: e.target.value})} placeholder="ملاحظات حول الطلب..." style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', boxSizing: 'border-box' }} />
                        </div>
                    </div>

                    <div style={{ padding: '20px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px dashed var(--primary-color)' }}>
                        <h4 style={{ margin: '0 0 10px 0', fontSize: '1rem' }}><FontAwesomeIcon icon={faBoxOpen} /> المنتجات المطلوبة ({createItems.length})</h4>
                        
                        {createItems.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '15px' }}>
                                {createItems.map((item, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--bg-card)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                        <img src={sanitizeUrl(item.variant?.image_url || item.product?.image_url) || 'https://placehold.co/40x40'} alt="" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px' }} />
                                        <div style={{ flex: 1, fontSize: '0.9rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                <span style={{ fontWeight: 'bold' }}>{item.product_name}</span>
                                                {item.product && isFreeShipping(item.product) && (
                                                    <span className="free-shipping-badge" style={{ fontSize: '0.6rem', padding: '2px 6px', margin: 0, filter: 'none', boxShadow: 'none' }}><FontAwesomeIcon icon={faTruckFast} /></span>
                                                )}
                                            </div>
                                            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                                                {item.variant.attributes && Object.keys(item.variant.attributes).length > 0 
                                                    ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a=>getLocalizedField(a, 'value') || a.value||a).join(' - ') : Object.values(item.variant.attributes).map(a=>getLocalizedField(a, 'value') || a.value||a).join(' - ')) 
                                                    : 'الافتراضي'}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <input 
                                                type="number" min="1" value={item.quantity} 
                                                onChange={(e) => {
                                                    const newQty = parseInt(e.target.value);
                                                    if (isNaN(newQty) || newQty < 1) return;
                                                    const newItems = [...createItems];
                                                    newItems[idx].quantity = newQty;
                                                    setCreateItems(newItems);
                                                }}
                                                style={{ width: '60px', padding: '5px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--primary-color)', outline: 'none' }}
                                            />
                                            <button type="button" onClick={() => setCreateItems(createItems.filter((_, i) => i !== idx))} className="action-btn-icon delete" style={{ margin: 0, width: '30px', height: '30px' }} title="حذف"><FontAwesomeIcon icon={faTimes} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="search-input-wrapper" style={{ width: '100%', position: 'relative' }}>
                            <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ left: '15px', right: 'auto' }} />
                            <input 
                                type="text" 
                                placeholder="ابحث عن منتج لإضافته..." 
                                value={createSearchTerm}
                                onChange={(e) => setCreateSearchTerm(e.target.value)}
                                style={{ width: '100%', padding: '10px 15px 10px 40px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.95rem', boxSizing: 'border-box' }}
                            />
                            
                            {createSearchTerm.length > 1 && (
                                <div style={{ position: 'absolute', top: '100%', right: 0, width: '100%', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', zIndex: 100, maxHeight: '250px', overflowY: 'auto', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', marginTop: '5px' }}>
                                    {isSearchingCreate ? <div style={{ padding: '10px', textAlign: 'center' }}>جاري البحث...</div> : 
                                     createSearchResults.length === 0 ? <div style={{ padding: '10px', textAlign: 'center' }}>لا توجد نتائج</div> : 
                                     createSearchResults.map(p => (
                                        <div key={p.id} style={{ padding: '10px', borderBottom: '1px solid #eee' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                                                <span style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{p.name}</span>
                                                {isFreeShipping(p) && (
                                                    <span className="free-shipping-badge" style={{ fontSize: '0.6rem', padding: '2px 6px', margin: 0, filter: 'none', boxShadow: 'none' }}><FontAwesomeIcon icon={faTruckFast} /> مجاني</span>
                                                )}
                                            </div>
                                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                                {p.variants?.map(v => (
                                                    <button type="button" key={v.id} onClick={() => handleAddCreateItem(p, v)} style={{ padding: '4px 8px', fontSize: '0.8rem', backgroundColor: 'var(--bg-body)', border: '1px solid var(--border-color)', borderRadius: '4px', cursor: 'pointer' }} onMouseOver={e=>e.currentTarget.style.borderColor='var(--primary-color)'} onMouseOut={e=>e.currentTarget.style.borderColor='var(--border-color)'}>
                                                        {v.attributes && Object.keys(v.attributes).length > 0 ? (Array.isArray(v.attributes) ? v.attributes.map(a=>getLocalizedField(a, 'value') || a.value||a).join(' - ') : Object.values(v.attributes).map(a=>getLocalizedField(a, 'value') || a.value||a).join(' - ')) : 'الافتراضي'} ({v.selling_price} د.ع)
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                     ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px', paddingTop: '15px', borderTop: '1px solid var(--border-color)' }}>
                        <button type="button" onClick={() => setIsCreateModalOpen(false)} className="action-button delete" style={{ padding: '10px 20px', fontSize: '1rem', margin: 0 }}>إلغاء</button>
                        <button type="submit" className="action-button edit" disabled={createSubmitting} style={{ padding: '10px 20px', fontSize: '1rem', margin: 0, backgroundColor: '#27ae60' }}>
                            {createSubmitting ? 'جاري الإنشاء...' : 'تأكيد إنشاء الطلب'}
                        </button>
                    </div>
                </form>
            </KidaModal>
        </div>
    );
};

export default OrdersPage;