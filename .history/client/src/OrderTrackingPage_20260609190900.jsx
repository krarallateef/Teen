import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch, faBoxOpen, faCheckCircle, faMapMarkedAlt, faClock, faCog, faTruck, faBan, faPrint, faHeadset, faDownload, faCopy, faChevronDown, faChevronUp, faTimes, faSyncAlt, faTrash, faStar, faTruckFast } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { useProductsDict } from './context/ProductsDictContext.jsx';
import DOMPurify from 'dompurify';
import { escapeHTML, sanitizeUrl, safeParseItems, getBaghdadTime } from './helpers.js';
import KidaModal from './components/KidaModal.jsx';
import { toast } from 'react-toastify';
import { useCart } from './context/CartContext.jsx';
import { useTranslation } from 'react-i18next';

const isFreeShipping = (product) => {
    if (!product || !product.settings) return false;
    let settings = product.settings;
    if (typeof settings === 'string') {
        try { settings = JSON.parse(settings); } catch(e) { return false; }
    }
    return settings.free_shipping === true || settings.free_shipping === 'true';
};

const OrderTrackingPage = () => {
    const location = useLocation();
    const [phone, setPhone] = useState('');
    const [orderId, setOrderId] = useState('');
    const [orders, setOrders] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { productsDict } = useProductsDict(); // استخدام السياق الموحد لصور المنتجات
    const [invoiceOrder, setInvoiceOrder] = useState(null);
    const [logo, setLogo] = useState('');
    const [whatsappNumber, setWhatsappNumber] = useState('');
    const [expandedOrderId, setExpandedOrderId] = useState(null);
    const navigate = useNavigate();
    const { addToCart } = useCart();
    const { t, i18n } = useTranslation();

    const activeLang = (i18n.language || 'ar').split('-')[0];
    const getLocalizedField = (obj, field) => {
        if (!obj) return '';
        if (activeLang === 'en' && obj?.[`${field}_en`]) return obj?.[`${field}_en`];
        if (activeLang === 'ku' && obj?.[`${field}_ku`]) return obj?.[`${field}_ku`];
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

    useEffect(() => {
        if (orders && orders.length > 0 && expandedOrderId === null) {
            setExpandedOrderId(orders[0].id);
        }
    }, [orders]);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch('/api/settings');
                const data = await res.json();
                if (data.store_logo) setLogo(data.store_logo);
                if (data.social_whatsapp) setWhatsappNumber(data.social_whatsapp);
            } catch (e) {}
        };
        fetchSettings();
    }, []);

    // التقاط بيانات الطلب من رابط الـ QR Code وجلب النتيجة تلقائياً
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const urlPhone = params.get('phone');
        const urlOrderId = params.get('orderId');
        
        if (urlPhone && urlOrderId) {
            setPhone(urlPhone);
            setOrderId(urlOrderId);
            
            const autoFetchOrder = async () => {
                setLoading(true);
                try {
                    const res = await fetch(`/api/orders/track?phone=${encodeURIComponent(urlPhone)}&orderId=${encodeURIComponent(urlOrderId)}`);
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.message || t('tracking.fetch_error', 'حدث خطأ في جلب البيانات.'));
                    if (data.length === 0) setError(t('tracking.no_orders_found', 'لا توجد طلبات مسجلة بهذا الرقم حالياً.'));
                    else setOrders(data);
                } catch (err) {
                    setError(err.message);
                } finally {
                    setLoading(false);
                }
            };
            autoFetchOrder();
        }
    }, [location.search]);

    const handleTrack = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setOrders(null);

        try {
            // الاتصال بالباك اند للبحث برقم الهاتف
            const res = await fetch(`/api/orders/track?phone=${encodeURIComponent(phone)}&orderId=${encodeURIComponent(orderId)}`);
            const data = await res.json();

            if (!res.ok) throw new Error(data.message || t('tracking.fetch_error', 'حدث خطأ في جلب البيانات.'));
            
            if (data.length === 0) {
                setError(t('tracking.no_orders_found', 'لا توجد طلبات مسجلة بهذا الرقم حالياً.'));
            } else {
                setOrders(data);
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleCancelOrder = async (order) => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: t('tracking.cancel_order_title', 'إلغاء الطلب؟'),
            text: t('tracking.cancel_order_desc', 'هل أنت متأكد من رغبتك في إلغاء هذا الطلب نهائياً؟'),
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: t('tracking.yes_cancel', 'نعم، إلغاء'),
            cancelButtonText: t('tracking.undo', 'تراجع'),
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
                    toast.success(t('tracking.order_cancelled_success', 'تم إلغاء الطلب بنجاح ❌'));
                    const fetchRes = await fetch(`/api/orders/track?phone=${encodeURIComponent(phone)}&orderId=${encodeURIComponent(orderId)}`);
                    const data = await fetchRes.json();
                    if (fetchRes.ok) setOrders(data);
                } else {
                    const data = await res.json();
                    toast.error(data.message || t('tracking.cancel_failed', 'فشل إلغاء الطلب'));
                }
            } catch (e) {
                toast.error(t('tracking.connection_error', 'حدث خطأ في الاتصال'));
            }
        }
    };

    const handleReorder = async (order) => {
        const items = safeParseItems(order.items || order.cart || order.order_items || order.products);
        if (!items || items.length === 0) return;

        const toastId = toast.loading(t('tracking.checking_availability', 'جاري التحقق من توفر المنتجات...'));

        try {
            // استخراج معرفات المنتجات الفريدة الموجودة في الطلب
            const uniqueProductIds = [...new Set(items.map(item => item.product?.id || item.product_id).filter(Boolean))];
            
            // جلب المنتجات المطلوبة فقط للتحقق من المخزون بدلاً من تحميل المتجر بالكامل
            const requests = uniqueProductIds.map(id => fetch(`/api/products/${id}`).catch(() => null));
            const responses = await Promise.all(requests);
            
            const currentProducts = [];
            for (const res of responses) {
                if (res && res.ok) currentProducts.push(await res.json());
            }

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
                    toast.warning(t('tracking.partial_added_to_cart', 'تمت إضافة المتاح للسلة 🛒. بعض المنتجات نفذت كميتها أو لم تتوفر بالكامل ⚠️'));
                } else {
                    toast.success(t('tracking.added_to_cart_success', { count: addedCount, defaultValue: `تمت إضافة ${addedCount} منتج إلى السلة بنجاح 🛒` }));
                }
                navigate('/cart');
            } else if (outOfStockCount > 0) {
                toast.error(t('tracking.all_out_of_stock', 'نعتذر، جميع المنتجات في هذا الطلب قد نفذت كميتها من المخزون 😔'));
            } else {
                toast.info(t('tracking.cannot_reorder', 'عذراً، لا يمكن إعادة طلب هذه المنتجات حالياً ⚠️'));
            }

        } catch (err) {
            toast.dismiss(toastId);
            toast.error(t('tracking.stock_check_error', 'حدث خطأ أثناء التحقق من المخزون.'));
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

    // دالة ذكية لرسم شريط التقدم المرئي بناءً على حالة الطلب (مطابق لصفحة الحساب)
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
        
        const appUrl = encodeURIComponent(`https://www.kida-iq.app/links`);
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${appUrl}`;

        const printWindow = window.open('', '', 'width=800,height=600');
        
        const htmlContent = `
            <html dir="${i18n.language === 'en' ? 'ltr' : 'rtl'}">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>${t('tracking.invoice_title_en', 'Invoice_Order_')}${escapeHTML(String(order.id))}</title>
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
                    <button id="close-invoice-btn" class="no-print" style="width: 100%; padding: 15px; background-color: #e74c3c; color: white; border: none; border-radius: 8px; font-size: 1.1rem; font-weight: bold; margin-bottom: 20px; cursor: pointer; box-shadow: 0 4px 10px rgba(231,76,60,0.3);">${t('tracking.close_invoice', 'إغلاق الفاتورة والعودة ❌')}</button>
                    <div class="header">
                        ${logo ? `<img src="${escapeHTML(sanitizeUrl(logo))}" alt="Logo" style="height: 80px; margin-bottom: 10px;" />` : ''}
                        <p>${t('tracking.sales_invoice', 'فاتورة مبيعات')}</p>
                    </div>
                    <div class="info-section">
                        <div>
                            <p><strong>${t('tracking.order_no', 'رقم الطلب:')}</strong> #${escapeHTML(String(order.id))}</p>
                            <p><strong>${t('tracking.date', 'التاريخ:')}</strong> <span dir="ltr">${order.created_at ? getBaghdadTime(order.created_at, 'date') : ''}</span></p>
                            <p><strong>${t('tracking.status', 'الحالة:')}</strong> ${escapeHTML(order.status || '')}</p>
                        </div>
                        <div>
                            <p><strong>${t('tracking.customer', 'الزبون:')}</strong> ${escapeHTML(order.customer_phone || order.customerNumber || '')}</p>
                            <p><strong>${t('tracking.address', 'العنوان:')}</strong> ${escapeHTML(order.governorate || '')}، ${escapeHTML(order.landmark || '')}</p>
                            <p><strong>${t('tracking.payment_method', 'طريقة الدفع:')}</strong> ${order.payment_method === 'zain_cash' || order.paymentMethod === 'zain_cash' ? t('tracking.zain_cash', 'زين كاش') : t('tracking.cod', 'الدفع عند الاستلام')}</p>
                            ${order.notes ? `<p><strong>${t('tracking.notes', 'ملاحظات:')}</strong> ${escapeHTML(order.notes)}</p>` : ''}
                        </div>
                    </div>
                    
                    <table>
                        <thead>
                            <tr>
                                <th>${t('tracking.product', 'المنتج')}</th>
                                <th>${t('tracking.details', 'التفاصيل')}</th>
                                <th>${t('tracking.qty', 'الكمية')}</th>
                                <th>${t('tracking.price', 'السعر')}</th>
                                <th>${t('tracking.total', 'الإجمالي')}</th>
                            </tr>
                        </thead>
                        <tbody>
                        ${(() => {
                            let subtotal = 0;
                            const itemsHtml = safeParseItems(order.items || order.cart || order.order_items || order.products).map(item => {
                                const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || t('tracking.product_default', 'منتج');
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
                                                ${productId ? `<a href="https://kida-iq.app/product/${escapeHTML(productId)}" target="_blank" style="font-size: 0.85rem; color: #3498db; text-decoration: none; display: block; margin-top: 4px;">${t('tracking.product_link', 'رابط المنتج 🔗')}</a>` : ''}
                                            </div>
                                        </div>
                                    </td>
                                    <td>${escapeHTML(details)}</td>
                                    <td>${escapeHTML(String(qty))}</td>
                                    <td>${t('tracking.price_label', 'السعر: ')} ${escapeHTML(String(Number(price).toLocaleString()))} ${t('tracking.iqd', 'د.ع')}</td>
                                    <td>${escapeHTML(String((Number(price) * qty).toLocaleString()))} ${t('tracking.iqd', 'د.ع')}</td>
                                    </tr>
                                `;
                            }).join('');
                            
                            const total = getOrderTotal(order);
                            const shippingOrDiscount = total - subtotal;
                            
                            let hasFreeShipping = false;
                            const itemsToPrintForCheck = order.parsedItems || safeParseItems(order.items || order.cart || order.order_items || order.products);
                            itemsToPrintForCheck.forEach(item => {
                                let settings = item.product?.settings;
                                if (typeof settings === 'string') { try { settings = JSON.parse(settings); } catch(e) {} }
                                if (settings && (settings.free_shipping === true || settings.free_shipping === 'true')) hasFreeShipping = true;
                            });
                            
                            let shippingText = '';
                            if (shippingOrDiscount < 0) {
                                shippingText = `<span dir="ltr" style="color: #e74c3c; direction: ltr; font-weight: bold;">${escapeHTML(String(shippingOrDiscount.toLocaleString()))}</span> ${t('tracking.iqd', 'د.ع')}`;
                            } else if (shippingOrDiscount === 0 || hasFreeShipping) {
                                shippingText = `<span style="color: #27ae60; font-weight: bold;">${t('tracking.free_shipping', 'مجاني 🚚')}</span>`;
                            } else {
                                shippingText = `<span dir="ltr">+${escapeHTML(String(shippingOrDiscount.toLocaleString()))}</span> ${t('tracking.iqd', 'د.ع')}`;
                            }
                            
                            return itemsHtml + `
                                </tbody>
                                </table>
                                <div class="total-section" style="margin-top: 20px; text-align: ${i18n.language === 'en' ? 'right' : 'left'};">
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">${t('tracking.subtotal', 'المجموع الفرعي:')} ${escapeHTML(String(subtotal.toLocaleString()))} ${t('tracking.iqd', 'د.ع')}</p>
                                    <p style="margin: 5px 0; font-size: 1rem; color: #555;">${t('tracking.shipping_fees', 'أجور التوصيل / خصومات:')} ${shippingText}</p>
                                    <p style="margin: 10px 0 0 0; padding-top: 10px; border-top: 2px dashed #ddd; font-size: 1.3rem; font-weight: bold;">${t('tracking.grand_total', 'المجموع الكلي:')} ${escapeHTML(String(total.toLocaleString()))} ${t('tracking.iqd', 'د.ع')}</p>
                                </div>
                            `;
                        })()}

                    <div style="text-align: center; margin-top: 40px; border-top: 1px dashed #ddd; padding-top: 20px;">
                        <img src="${escapeHTML(sanitizeUrl(qrCodeUrl))}" alt="تحميل التطبيق" style="width: 100px; height: 100px;" />
                        <p style="font-size: 0.95rem; color: #BF651F; font-weight: bold; margin-top: 10px;">${t('tracking.qr_scan_desc', 'امسح الرمز (QR) للوصول إلى روابطنا وتحميل التطبيقات')}</p>
                        <div style="display: flex; justify-content: center; gap: 10px; margin-top: 10px;">
                            <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Get it on Google Play" style="height: 35px;" />
                            <img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" alt="Download on the App Store" style="height: 35px;" />
                        </div>
                    </div>
                    <p style="text-align: center; font-size: 1.1rem; color: #333; margin-top: 30px; font-weight: bold;">${t('tracking.thank_you_message', 'شكراً لتسوقكم من كيدا شوب، نتمنى لكم يوماً سعيداً! 🌸')}</p>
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

    const handleDeleteAccount = async () => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: t('tracking.delete_account_title', 'مسح الحساب نهائياً؟'),
            text: t('tracking.delete_account_desc', 'هل أنت متأكد من رغبتك في مسح حسابك وجميع بياناتك نهائياً؟ لا يمكن التراجع عن هذا الإجراء.'),
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: t('tracking.yes_delete_account', 'نعم، مسح البيانات 🗑️'),
            cancelButtonText: t('tracking.undo', 'تراجع'),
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
                    toast.success(t('tracking.account_deleted_success', 'تم مسح الحساب والبيانات بنجاح ✅'));
                    localStorage.removeItem('customer_phone');
                    localStorage.removeItem('customer_latest_order');
                    window.location.href = '/';
                } else {
                    toast.error(t('tracking.account_delete_error', 'حدث خطأ أثناء محاولة مسح الحساب.'));
                }
            } catch (error) {
                toast.error(t('tracking.connection_error', 'فشل الاتصال بالخادم.'));
            }
        }
    };

    const handleShareWhatsApp = () => {
        if (!invoiceOrder) return;
        const total = getOrderTotal(invoiceOrder).toLocaleString();
        const trackingUrl = `https://kida-iq.app/track-order?phone=${invoiceOrder.customer_phone || invoiceOrder.customerNumber || ''}&orderId=${invoiceOrder.id}`;
        let itemsText = '';
        safeParseItems(invoiceOrder.items || invoiceOrder.cart || invoiceOrder.order_items || invoiceOrder.products).forEach((item) => {
            const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || t('tracking.product_default', 'منتج');
            const qty = item.quantity || 1;
            itemsText += `\n- ${productName} x${qty}`;
        });
        const message = encodeURIComponent(`مرحباً، أشارك معك تفاصيل فاتورتي من كيدا شوب 🛍️\n\n📦 رقم الطلب: #${invoiceOrder.id}\n💰 الإجمالي: ${total} د.ع\n🛒 المنتجات:${itemsText}\n\n🔗 لمتابعة الطلب وتحميل الفاتورة:\n${trackingUrl}`);
        const messageText = encodeURIComponent(t('tracking.share_whatsapp_text', {
            orderId: invoiceOrder.id,
            total: total,
            itemsText: itemsText,
            trackingUrl: trackingUrl,
            defaultValue: `مرحباً، أشارك معك تفاصيل فاتورتي من كيدا شوب 🛍️\n\n📦 رقم الطلب: #${invoiceOrder.id}\n💰 الإجمالي: ${total} د.ع\n🛒 المنتجات:${itemsText}\n\n🔗 لمتابعة الطلب وتحميل الفاتورة:\n${trackingUrl}`
        }));
        window.open(`https://api.whatsapp.com/send?text=${messageText}`, '_blank');
    };

    return (
        <div className="container" style={{ padding: '40px 15px', maxWidth: '800px', minHeight: '60vh', direction: i18n.language === 'en' ? 'ltr' : 'rtl', textAlign: i18n.language === 'en' ? 'left' : 'right' }}>
            <div style={{ textAlign: 'center', marginBottom: '35px', animation: 'fadeInUp 0.4s ease' }}>
                <div style={{ width: '70px', height: '70px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 15px', fontSize: '2rem', boxShadow: '0 4px 15px rgba(229, 142, 79, 0.2)' }}>
                    <FontAwesomeIcon icon={faMapMarkedAlt} />
                </div>
                <h1 style={{ margin: 0, color: 'var(--text-main)', fontSize: '2rem', fontWeight: '800' }}>{t('tracking.page_title', 'تتبع حالة الطلب')}</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '10px', fontSize: '1.05rem' }}>{t('tracking.page_desc', 'أدخل رقم هاتفك ورقم الطلب لمعرفة مسار طلبك بدقة.')}</p>
            </div>
            
            <div className="settings-card" style={{ padding: '30px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)', marginBottom: '40px', border: '1px solid var(--border-color)', animation: 'fadeInUp 0.5s ease' }}>
                <form onSubmit={handleTrack} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div className="form-group" style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '0' }}>
                        <div style={{ flex: 1, minWidth: '200px' }}>
                            <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>{t('tracking.phone_label', 'رقم الهاتف:')}</label>
                            <input 
                                type="tel" 
                                value={phone} 
                                onChange={(e) => setPhone(e.target.value)} 
                                placeholder={t('tracking.phone_placeholder', 'مثال: 07700000000')} 
                                required 
                                style={{ padding: '15px', borderRadius: '12px', fontSize: '1.05rem' }}
                            />
                        </div>
                        <div style={{ flex: 1, minWidth: '200px' }}>
                            <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>{t('tracking.order_no_label', 'رقم الطلب:')}</label>
                            <input 
                                type="number" 
                                value={orderId} 
                                onChange={(e) => setOrderId(e.target.value)} 
                                placeholder={t('tracking.order_placeholder', 'مثال: 105')} 
                                required 
                                style={{ padding: '15px', borderRadius: '12px', fontSize: '1.05rem' }}
                            />
                        </div>
                    </div>
                    <button type="submit" className="submit-button" disabled={loading} style={{ padding: '16px', fontSize: '1.15rem', borderRadius: '12px', marginTop: '5px', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                        {loading ? t('tracking.searching', 'جاري البحث...') : <><FontAwesomeIcon icon={faSearch} /> {t('tracking.search_order', 'ابحث عن الطلب')}</>}
                    </button>
                </form>
            </div>

            {error && (
                <div style={{ padding: '15px', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '12px', textAlign: 'center', border: '1px solid #ef4444', animation: 'fadeInUp 0.3s ease' }}>
                    <strong>{error}</strong>
                </div>
            )}

            {orders && (
                <>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px', animation: 'fadeInUp 0.5s ease' }}>
                    <button onClick={handleDeleteAccount} className="action-button delete" title={t('tracking.delete_account_btn_title', 'مسح الحساب والبيانات نهائياً')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 15px', borderRadius: '50px', fontSize: '0.9rem' }}>
                        <FontAwesomeIcon icon={faTrash} /> {t('tracking.delete_account_btn', 'مسح حسابي نهائياً')}
                    </button>
                </div>
                <div className="orders-results" style={{ animation: 'fadeInUp 0.6s ease', marginBottom: '20px' }}>
                    {orders.map(order => {
                        return (
                            <div key={order.id} className="order-card boutique-order-card" style={{ padding: '0', borderRadius: '20px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', marginBottom: '20px', overflow: 'hidden' }}>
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
                                        <span className="order-id" style={{ fontSize: '1.1rem', color: 'var(--text-main)', fontWeight: 'bold' }}>{t('tracking.order_hash', 'طلب #')}{order.id}</span>
                                        <span style={{ backgroundColor: getStatusStyles(order.status).bg, color: getStatusStyles(order.status).color, padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 'bold', border: `1px solid ${getStatusStyles(order.status).color}40`, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: getStatusStyles(order.status).color, display: 'inline-block' }}></span>
                                            {order.status || t('tracking.new_status', 'جديد')}
                                        </span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#888' }}>
                                            <FontAwesomeIcon icon={faClock} style={{ color: '#aaa' }} />
                                        <span dir="ltr">{getBaghdadTime(order.created_at, 'date')}</span>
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
                                <div style={{ 
                                    maxHeight: expandedOrderId === order.id ? '2000px' : '0', 
                                    opacity: expandedOrderId === order.id ? 1 : 0, 
                                    overflow: 'hidden', 
                                    transition: 'all 0.4s ease-in-out' 
                                }}>
                                    <div style={{ padding: '0 20px 20px 20px', borderTop: '1px dashed var(--border-color)', marginTop: '5px', paddingTop: '20px' }}>
                                        <div className="order-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '15px', marginBottom: '15px', flexWrap: 'wrap', gap: '15px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{t('tracking.order_no_label', 'رقم الطلب:')}</span>
                                                    <strong style={{ fontSize: '1.3rem', color: 'var(--primary-color)', letterSpacing: '1px' }}>#{order.id}</strong>
                                                    <button 
                                                        onClick={() => { navigator.clipboard.writeText(order.id.toString()); toast.success(t('tracking.order_no_copied', 'تم نسخ رقم الطلب بنجاح 📋')); }} 
                                                        style={{ background: 'var(--hover-bg)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', cursor: 'pointer', padding: '6px 10px', fontSize: '0.9rem', borderRadius: '6px', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                        title={t('tracking.copy_order_no', 'نسخ رقم الطلب')}
                                                        onMouseOver={e => {e.currentTarget.style.color='var(--primary-color)'; e.currentTarget.style.borderColor='var(--primary-color)';}} 
                                                        onMouseOut={e => {e.currentTarget.style.color='var(--text-secondary)'; e.currentTarget.style.borderColor='var(--border-color)';}}
                                                    >
                                                        <FontAwesomeIcon icon={faCopy} />
                                                    </button>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#888' }}>
                                                    <FontAwesomeIcon icon={faClock} style={{ color: '#aaa' }} />
                                                <span dir="ltr">{getBaghdadTime(order.created_at, 'full')}</span>
                                                </div>
                                            </div>
                                        </div>

                                {/* شريط التقدم المرئي */}
                                {renderOrderProgress(order.status)}

                                    {/* المنتجات */}
                                <div className="order-items-preview" style={{ margin: '20px -10px', backgroundColor: 'var(--hover-bg)', padding: '20px 15px', borderRadius: '16px' }}>
                                        <h4 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <div style={{ width: '35px', height: '35px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-color)', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' }}>
                                                <FontAwesomeIcon icon={faBoxOpen} />
                                            </div>
                                            {t('tracking.order_items', 'محتويات الطلب:')}
                                        </h4>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {safeParseItems(order.items || order.cart || order.order_items || order.products).map((item, idx) => {
                                                const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || t('tracking.product_default', 'منتج');
                                                const price = item.variant?.selling_price || item.price || 0;
                                                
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
                                                
                                                let details = (item.variant?.attributes && Object.keys(item.variant.attributes).length > 0) ? (Array.isArray(item.variant.attributes) ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ') : Object.values(item.variant.attributes).map(a => getLocalizedField(a, 'value') || a.value || a).join(' - ')) : item.variant_details;
                                                if (typeof details !== 'string') {
                                                    try { details = JSON.stringify(details); } catch(e) { details = ''; }
                                                }
                                                if (!details || details === '""' || details === '[]' || details === '{}') details = '';

                                                return (
                                                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--bg-card)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)', transition: 'transform 0.2s' }}>
                                                        <img src={sanitizeUrl(imgUrl)} alt={productName} style={{ width: '55px', height: '55px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0 }} />
                                                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px', flexWrap: 'wrap' }}>
                                                                <a href={`/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '120px', fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--primary-color)', textDecoration: 'none', lineHeight: '1.4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={productName}>{productName}</a>
                                                                {isFreeShipping(item.product) && (
                                                                    <span className="free-shipping-badge" style={{ fontSize: '0.65rem', padding: '2px 8px 2px 12px', margin: 0, filter: 'none', boxShadow: 'none', flexShrink: 0 }}>
                                                                        <FontAwesomeIcon icon={faTruckFast} /> {t('tracking.free_delivery', 'توصيل مجاني')}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {details}
                                                            </div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                <span style={{ backgroundColor: 'var(--hover-bg)', padding: '2px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-main)', border: '1px solid var(--border-color)' }}>{t('tracking.quantity_label', 'الكمية: ')}{item.quantity || 1}</span>
                                                                <span style={{ fontWeight: 'bold', fontSize: '0.95rem', color: 'var(--primary-color)' }}>{(Number(price) * (item.quantity || 1)).toLocaleString()} {t('tracking.iqd', 'د.ع')}</span>
                                                            </div>
                                                        </div>
                                                        {productId && (order.status.includes('استلام') || order.status.includes('مكتمل')) && (
                                                            <div style={{ marginTop: '10px' }}>
                                                                <a 
                                                                    href={`/product/${productId}?review=true`}
                                                                    className="action-button"
                                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#f39c12', padding: '6px 12px', fontSize: '0.85rem', textDecoration: 'none' }}
                                                                >
                                                                    <FontAwesomeIcon icon={faStar} /> {t('tracking.rate_product', 'قيّم المنتج')}
                                                                </a>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                </div>
                                
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '20px', borderTop: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '15px' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <span style={{ fontSize: '0.85rem', color: '#666' }}>{t('tracking.total_amount', 'المجموع الكلي')}</span>
                                        <span className="order-total" style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>{getOrderTotal(order).toLocaleString()} {t('tracking.iqd', 'د.ع')}</span>
                                    </div>
                                    
                                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'nowrap' }}>
                                        {(() => {
                                            const s = (order.status || '').trim();
                                            if (s.includes('استلام') || s.includes('مكتمل') || s.includes('رفض') || s.includes('ملغي')) {
                                                return (
                                                    <button 
                                                        onClick={() => handleReorder(order)} 
                                                        title={t('tracking.reorder', 'إعادة الطلب')}
                                                        style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, border: '1px solid var(--primary-color)', backgroundColor: 'var(--primary-color)', color: 'white', fontWeight: 'bold', fontSize: '0.95rem', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 15px rgba(229, 142, 79, 0.3)', whiteSpace: 'nowrap' }}
                                                        onMouseOver={e => {e.currentTarget.style.transform='translateY(-2px)';}}
                                                        onMouseOut={e => {e.currentTarget.style.transform='none';}}
                                                    >
                                                        <FontAwesomeIcon icon={faSyncAlt} /> {t('tracking.reorder', 'إعادة الطلب')}
                                                    </button>
                                                );
                                            } else if (s.includes('تأكيد') || s.includes('جديد')) {
                                                return (
                                                    <button 
                                                        onClick={() => handleCancelOrder(order)} 
                                                        title={t('tracking.cancel_order', 'إلغاء الطلب')}
                                                        style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, border: '1px solid var(--border-color)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontWeight: 'bold', fontSize: '0.95rem', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                                                        onMouseOver={e => {e.currentTarget.style.backgroundColor='#fdedec'; e.currentTarget.style.color='#e74c3c'; e.currentTarget.style.borderColor='#e74c3c';}}
                                                        onMouseOut={e => {e.currentTarget.style.backgroundColor='transparent'; e.currentTarget.style.color='var(--text-secondary)'; e.currentTarget.style.borderColor='var(--border-color)';}}
                                                    >
                                                        <FontAwesomeIcon icon={faTimes} /> {t('tracking.cancel_order', 'إلغاء الطلب')}
                                                    </button>
                                                );
                                            }
                                            return null;
                                        })()}
                                        <a href={sanitizeUrl(`https://wa.me/${encodeURIComponent(whatsappNumber)}?text=${encodeURIComponent(t('tracking.whatsapp_inquiry', 'مرحباً، أود الاستفسار عن طلبي رقم #') + order.id)}`)} target="_blank" rel="noopener noreferrer" style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, backgroundColor: '#25D366', color: 'white', textDecoration: 'none', border: 'none', boxShadow: '0 4px 15px rgba(37, 211, 102, 0.2)', fontSize: '0.95rem', fontWeight: 'bold', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform='translateY(-2px)'} onMouseOut={e => e.currentTarget.style.transform='none'}>
                                            <FontAwesomeIcon icon={faHeadset} /> {t('tracking.tech_support', 'دعم فني')}
                                        </a>
                                        <button 
                                            onClick={() => handlePrintOrder(order)} 
                                            title={t('tracking.invoice_btn', 'الفاتورة')}
                                            style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.95rem', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}
                                            onMouseOver={e => {e.currentTarget.style.borderColor='var(--primary-color)'; e.currentTarget.style.color='var(--primary-color)'; e.currentTarget.style.transform='translateY(-2px)';}}
                                            onMouseOut={e => {e.currentTarget.style.borderColor='var(--border-color)'; e.currentTarget.style.color='var(--text-main)'; e.currentTarget.style.transform='none';}}
                                        >
                                            <FontAwesomeIcon icon={faPrint} /> {t('tracking.invoice_btn', 'الفاتورة')}
                                        </button>
                                    </div>
                                </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                </>
            )}
            
            {/* نافذة الفاتورة المنبثقة */}
            <KidaModal
                isOpen={!!invoiceOrder}
                onClose={() => setInvoiceOrder(null)}
                title={`${t('tracking.sales_invoice', 'فاتورة مبيعات')} - ${t('tracking.order_hash', 'طلب #')}${invoiceOrder?.id}`}
                icon={faPrint}
                maxWidth="700px"
            >
                {invoiceOrder && (
                    <div>
                        {/* رأس الفاتورة */}
                        <div style={{ textAlign: 'center', marginBottom: '25px', borderBottom: '2px solid var(--border-color)', paddingBottom: '15px' }}>
                            {logo && <img src={sanitizeUrl(logo)} alt="Logo" style={{ height: '70px', marginBottom: '10px', objectFit: 'contain' }} />}
                            <h2 style={{ margin: 0, color: 'var(--text-main)' }}>{t('tracking.sales_invoice', 'فاتورة مبيعات')}</h2>
                            <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>{t('tracking.order_no_label', 'رقم الطلب:')} #{invoiceOrder.id}</p>
                        </div>

                        {/* تفاصيل الزبون والطلب */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px', marginBottom: '25px', backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px' }}>
                            <div>
                        <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.date', 'التاريخ:')}</strong> <span dir="ltr">{getBaghdadTime(invoiceOrder.created_at || invoiceOrder.date || Date.now(), 'date')}</span></p>
                                <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.customer', 'الزبون:')}</strong> <span dir="ltr">{invoiceOrder.customer_phone || invoiceOrder.customerNumber}</span></p>
                                <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.status', 'الحالة:')}</strong> <span style={{ color: getStatusStyles(invoiceOrder?.status).color, fontWeight: 'bold' }}>{invoiceOrder.status || t('tracking.new_status', 'جديد')}</span></p>
                            </div>
                            <div>
                                <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.address', 'العنوان:')}</strong> {invoiceOrder.governorate}، {invoiceOrder.landmark}</p>
                                <p style={{ margin: '0 0 8px 0' }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.payment_method', 'طريقة الدفع:')}</strong> {invoiceOrder.payment_method === 'zain_cash' || invoiceOrder.paymentMethod === 'zain_cash' ? t('tracking.zain_cash', 'زين كاش') : t('tracking.cod', 'الدفع عند الاستلام')}</p>
                                {invoiceOrder.notes && <p style={{ margin: 0 }}><strong style={{color: 'var(--text-secondary)'}}>{t('tracking.notes', 'ملاحظات:')}</strong> {invoiceOrder.notes}</p>}
                            </div>
                        </div>

                        {/* المنتجات */}
                        <div style={{ width: '100%', overflowX: 'hidden' }}>
                        <table className="admin-product-table" style={{ width: '100%', minWidth: '100%', marginBottom: '20px', fontSize: '0.85rem' }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: '10px 5px' }}>{t('tracking.product_and_details', 'المنتج والتفاصيل')}</th>
                                    <th style={{textAlign: 'center', padding: '10px 5px', width: '60px'}}>{t('tracking.qty', 'الكمية')}</th>
                                    <th style={{textAlign: 'center', padding: '10px 5px', width: '80px'}}>{t('tracking.price', 'السعر')}</th>
                                    <th style={{textAlign: 'center', padding: '10px 5px', width: '90px'}}>{t('tracking.total', 'الإجمالي')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(() => {
                                    let subtotal = 0;
                                    return safeParseItems(invoiceOrder.items || invoiceOrder.cart || invoiceOrder.order_items || invoiceOrder.products).map((item, idx) => {
                                        const productName = getLocalizedField(item.product, 'name') || item.product?.name || item.product_name || item.name || t('tracking.product_default', 'منتج غير معروف');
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

                                        return (
                                            <tr key={idx}>
                                                <td style={{ padding: '10px 5px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                        <img src={sanitizeUrl(imgUrl)} alt={productName} style={{ width: '45px', height: '45px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                                                        <div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{productName}</span>
                                                            {isFreeShipping(item.product) && (
                                                                <span className="free-shipping-badge" style={{ fontSize: '0.6rem', padding: '2px 6px', margin: 0, filter: 'none', boxShadow: 'none' }}><FontAwesomeIcon icon={faTruckFast} /> {t('tracking.free', 'مجاني')}</span>
                                                            )}
                                                        </div>
                                                            {productId && <a href={`https://kida-iq.app/product/${productId}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.85rem', color: '#3498db', textDecoration: 'none', display: 'block', marginTop: '4px' }}>{t('tracking.product_link', 'رابط المنتج 🔗')}</a>}
                                                            {details && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{details}</div>}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td style={{textAlign: 'center', padding: '10px 5px'}}>{qty}</td>
                                                <td style={{textAlign: 'center', padding: '10px 5px'}}>{Number(price).toLocaleString()} <span style={{fontSize:'0.7rem'}}>{t('tracking.iqd', 'د.ع')}</span></td>
                                                <td style={{textAlign: 'center', fontWeight: 'bold', padding: '10px 5px'}}>{(Number(price) * qty).toLocaleString()} <span style={{fontSize:'0.7rem'}}>{t('tracking.iqd', 'د.ع')}</span></td>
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
                            safeParseItems(invoiceOrder.items || invoiceOrder.cart || invoiceOrder.order_items || invoiceOrder.products).forEach(item => {
                                const price = item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
                                subtotal += Number(price) * (item.quantity || 1);
                            });
                            const total = getOrderTotal(invoiceOrder);
                            const shippingOrDiscount = total - subtotal;
                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end', padding: '15px', backgroundColor: 'var(--bg-body)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                        <span>{t('tracking.subtotal', 'المجموع الفرعي:')}</span>
                                        <span>{subtotal.toLocaleString()} {t('tracking.iqd', 'د.ع')}</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', color: 'var(--text-secondary)' }}>
                                        <span>{t('tracking.shipping_fees', 'أجور التوصيل / خصومات:')}</span>
                                        <span dir="ltr" style={{ color: shippingOrDiscount < 0 ? '#e74c3c' : (shippingOrDiscount === 0 ? '#27ae60' : 'inherit'), fontWeight: shippingOrDiscount <= 0 ? 'bold' : 'normal' }}>
                                            {shippingOrDiscount < 0 ? shippingOrDiscount.toLocaleString() : (shippingOrDiscount === 0 ? t('tracking.free_shipping', 'مجاني 🚚') : `+${shippingOrDiscount.toLocaleString()}`)} {shippingOrDiscount !== 0 && t('tracking.iqd', 'د.ع')}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '250px', marginTop: '10px', paddingTop: '10px', borderTop: '2px dashed var(--border-color)', fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
                                        <span>{t('tracking.grand_total', 'الإجمالي الكلي:')}</span>
                                        <span style={{ color: 'var(--primary-color)' }}>{total.toLocaleString()} {t('tracking.iqd', 'د.ع')}</span>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* أزرار الإجراءات */}
                        <div style={{ marginTop: '30px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                                <button onClick={executePrint} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px' }}>
                                    <FontAwesomeIcon icon={faPrint} /> {t('tracking.print_invoice_btn', 'طباعة الفاتورة 🖨️')}
                                </button>
                                <button onClick={handleShareWhatsApp} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#25D366' }}>
                                    <FontAwesomeIcon icon={faWhatsapp} style={{ fontSize: '1.2rem' }} /> {t('tracking.share_whatsapp_btn', 'مشاركة عبر واتساب')}
                                </button>
                                <button onClick={() => { toast.info(t('tracking.pdf_tip', '💡 لتحميل الفاتورة كـ PDF: اختر "حفظ بتنسيق PDF" (Save as PDF) من نافذة الطباعة.'), { autoClose: 6000, position: "top-center" }); setTimeout(executePrint, 1000); }} className="submit-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '1.05rem', margin: 0, padding: '12px', borderRadius: '10px', backgroundColor: '#e74c3c' }}>
                                    <FontAwesomeIcon icon={faDownload} /> {t('tracking.download_pdf_btn', 'تحميل (PDF) 📄')}
                                </button>
                            </div>
                            <button onClick={() => setInvoiceOrder(null)} className="action-button" style={{ width: '100%', margin: 0, padding: '12px', borderRadius: '10px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', border: '1px solid var(--border-color)', boxShadow: 'none' }}>
                                {t('tracking.close_invoice_btn', 'إغلاق الفاتورة ❌')}
                            </button>
                        </div>
                    </div>
                )}
            </KidaModal>
        </div>
    );
};

export default OrderTrackingPage;