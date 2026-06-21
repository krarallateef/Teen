// t:\KIDA\client\src\CartPage.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useCart } from './context/CartContext.jsx';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEdit, faCartPlus, faStar, faTimes, faShareNodes, faShoppingBag, faArrowLeft, faTrash, faGem } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { toast } from 'react-toastify';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';
import { FacebookLogin } from '@capacitor-community/facebook-login';
import { sanitizeUrl, generateEventId } from './helpers.js';
import { useTranslation } from 'react-i18next';

// دالة مساعدة للتحقق مما إذا كان المنتج إكسسواراً أو مكملاً للأناقة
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

const CartPage = () => {
    const { cart, removeFromCart, clearCart, getCartTotal, getSubtotal, getShippingCost, shippingSettings, addToCart, updateQuantity, updateCartVariant, coupon, applyCoupon, removeCoupon } = useCart();
    const navigate = useNavigate();
    const location = useLocation();
    const [smartRecommendations, setSmartRecommendations] = useState([]); // التوصيات الذكية
    const [couponCode, setCouponCode] = useState('');
    const [couponMessage, setCouponMessage] = useState('');
    const [addedRelatedId, setAddedRelatedId] = useState(null);
    const [showCouponInput, setShowCouponInput] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [selectedEditVariantId, setSelectedEditVariantId] = useState('');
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

    const getVariantLabel = (variant) => {
        if (!variant?.attributes || variant.attributes.length === 0) return t('cart.default_option');
        return variant.attributes.map(attr => `${getLocalizedField(attr, 'property_name') || attr.property_name}: ${getLocalizedField(attr, 'value') || attr.value}`).join(' | ');
    };

    const getVariantPrice = (variant) => {
        if (!variant) return 0;
        return variant.sale_price > 0 && variant.sale_price < variant.selling_price
            ? variant.sale_price
            : (variant.selling_price || 0);
    };

    const openVariantEditor = (item) => {
        setEditingItem(item);
        setSelectedEditVariantId(String(item.variant.id));
    };

    const closeVariantEditor = () => {
        setEditingItem(null);
        setSelectedEditVariantId('');
    };

    const handleSaveVariantEdit = () => {
        if (!editingItem || !selectedEditVariantId) return;
        const variants = Array.isArray(editingItem.product?.variants) ? editingItem.product.variants : [];
        const newVariant = variants.find(variant => String(variant.id) === String(selectedEditVariantId));
        const changed = updateCartVariant(editingItem.variant.id, newVariant);
        if (changed) closeVariantEditor();
    };

    useEffect(() => {
        const fetchRecommendations = async () => {
            if (!cart || cart.length === 0) {
                setSmartRecommendations([]);
                return;
            }

            // 1. استخراج جميع معرفات المنتجات المحددة يدوياً من المنتجات الموجودة في السلة
            let manualRelatedIds = [];
            cart.forEach(cartItem => {
                if (cartItem.product?.settings?.related_products) {
                    manualRelatedIds = [...manualRelatedIds, ...cartItem.product.settings.related_products.map(String)];
                }
            });

            // 2. إزالة التكرار
            manualRelatedIds = [...new Set(manualRelatedIds)];

            // إذا لم تكن هناك أي منتجات مرتبطة محددة، لا داعي لجلب البيانات من السيرفر إطلاقاً
            if (manualRelatedIds.length === 0) {
                setSmartRecommendations([]);
                return;
            }

            // 3. استخراج معرفات المنتجات الموجودة أصلاً في السلة لعدم اقتراحها مجدداً
            const cartProductIds = cart.map(item => String(item.product?.id || item.product_id));

            try {
                // 4. جلب المنتجات (فقط عند الحاجة) وفلترتها والتخلص من الباقي فوراً
                const response = await fetch('/api/products');
                if (response.ok) {
                    const data = await response.json();
                    const productsList = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
                    
                    const recommendations = productsList.filter(p => 
                        manualRelatedIds.includes(String(p.id)) && !cartProductIds.includes(String(p.id))
                    );
                    setSmartRecommendations(recommendations);
                }
            } catch (error) {
                console.error('Error fetching related products:', error);
            }
        };
        
        fetchRecommendations();
    }, [cart]);

    // معالجة رابط السلة المشتركة (الإضافة التلقائية)
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const itemsParam = params.get('add_items');
        
        if (itemsParam) {
            const addSharedItems = async () => {
                try {
                    const ids = itemsParam.split(',');
                    const response = await fetch('/api/products');
                    if (response.ok) {
                        const data = await response.json();
                        let productsList = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
                        
                        let addedCount = 0;
                        productsList.forEach(product => {
                            if (ids.includes(String(product.id))) {
                                if (product.variants && product.variants.length > 0) {
                                    const variantToAdd = product.variants.find(v => v.is_default) || product.variants[0];
                                    if (variantToAdd && variantToAdd.stock_quantity > 0) {
                                        addToCart(product, variantToAdd);
                                        addedCount++;
                                    }
                                }
                            }
                        });
                        
                        if (addedCount > 0) {
                            toast.success(`تم إضافة ${addedCount} منتجات من القائمة المشتركة إلى سلتك بنجاح! 🛒`);
                        } else {
                            toast.info('عذراً، المنتجات المشتركة غير متوفرة حالياً.');
                        }
                        // تنظيف الرابط بعد الإضافة حتى لا تضاف المنتجات مرة أخرى إذا قام الزبون بتحديث الصفحة
                        navigate('/cart', { replace: true });
                    }
                } catch (err) {
                    console.error('Failed to import shared items', err);
                }
            };
            addSharedItems();
        }
    }, [location.search, addToCart, navigate]);

    const handleCheckout = () => {
        navigate('/checkout');
    };

    const handleQuickAdd = (e, product) => {
        e.preventDefault(); // منع الانتقال لصفحة التفاصيل
        if (product.variants && product.variants.length > 0) {
            const localizedAddName = getLocalizedField(product, 'name') || product.name;
            if (product.variants.length === 1) {
                addToCart(product, product.variants[0]);
                toast.success(
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', direction: 'rtl' }}>
                        <img src={sanitizeUrl(product.image_url)} alt={localizedAddName} style={{ width: '45px', height: '45px', borderRadius: '8px', objectFit: 'cover' }} />
                        <div style={{ fontSize: '0.9rem' }}>
                            <strong>{localizedAddName}</strong>
                            <div>تمت الإضافة للسلة 🛒</div>
                        </div>
                    </div>
                );
                setAddedRelatedId(product.id);
                setTimeout(() => setAddedRelatedId(null), 2000);
            } else {
                // إذا كان هناك أكثر من خيار، انتقل للتفاصيل
                navigate(`/product/${product.slug || product.id}`);
            }
        }
    };

    const handleShareCart = () => {
        if (cart.length === 0) return;
        
        const itemIds = cart.map(item => item.product.id).join(',');
        const shareUrl = `${window.location.origin}/cart?add_items=${itemIds}`;
        const text = `تسوّق معي من متجر *كيدا شوب* 😍✨\nاضغط على الرابط التالي لإضافة محتويات سلتي إلى سلتك مباشرة:\n\n${shareUrl}`;
            
        if (navigator.share) {
            navigator.share({
                title: 'سلة مشتركة من كيدا شوب',
                text: text
            }).catch(console.error);
        } else {
            navigator.clipboard.writeText(text);
            toast.info('تم نسخ رابط السلة المشتركة، يمكنك الآن لصقه وإرساله لأصدقائك 📋', { position: "top-center" });
        }
    };

    const handleShareWhatsApp = () => {
        if (cart.length === 0) return;
        
        let text = `مرحباً، ألقِ نظرة على سلتي من متجر كيدا شوب 😍🛒:\n\n`;
        
        cart.forEach((item, index) => {
            const variantDetails = item.variant?.attributes ? item.variant.attributes.map(a => a.value).join(' - ') : '';
            const price = (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0);
            const localizedName = getLocalizedField(item.product, 'name') || item.product?.name || 'منتج';
            
            text += `*${index + 1}. ${localizedName}*\n`;
            if (variantDetails) text += `التفاصيل: ${variantDetails}\n`;
            text += `الكمية: ${item.quantity || 1}\n`;
            text += `السعر: ${(Number(price) * Number(item.quantity || 1)).toLocaleString()} د.ع\n\n`;
        });
        
        text += `*المجموع الكلي:* ${Number(getCartTotal() || 0).toLocaleString()} د.ع\n\n`;
        
        const itemIds = cart.map(item => item.product.id).join(',');
        const shareUrl = `${window.location.origin}/cart?add_items=${itemIds}`;
        text += `لإضافة هذه المنتجات إلى سلتك بضغطة زر، افتح الرابط التالي:\n${shareUrl}`;
        
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    };

    const handleApplyCoupon = async () => {
        if (!couponCode.trim()) return;
        setCouponMessage('');
        try {
            const res = await fetch('/api/coupons/validate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: couponCode })
            });
            const data = await res.json();
            if (res.ok) {
                applyCoupon(data);
                setCouponMessage('تم تطبيق الكوبون بنجاح! 🎉');
            } else {
                setCouponMessage(data.message || 'كوبون غير صالح');
            }
        } catch (err) { setCouponMessage('حدث خطأ أثناء التحقق'); }
    };

    // تحسين الأداء: استخدام useMemo لمنع إعادة الحساب وتحليل JSON الثقيل عند كل تحديث للصفحة
    const hasFreeShipping = useMemo(() => {
        return cart.some(item => {
            let settings = item.product?.settings;
            if (typeof settings === 'string') {
                try { settings = JSON.parse(settings); } catch(e) { return false; }
            }
            return settings && (settings.free_shipping === true || settings.free_shipping === 'true');
        });
    }, [cart]);

    const effectiveShippingCost = useMemo(() => {
        let calculatedShipping = Number(getShippingCost() || 0);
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
        if (hasCustomShipping) calculatedShipping = customShippingVal;
        return hasFreeShipping ? 0 : calculatedShipping;
    }, [cart, getShippingCost, hasFreeShipping]);

    const effectiveTotal = useMemo(() => {
        return hasFreeShipping ? Math.max(0, Number(getCartTotal() || 0) - Number(getShippingCost() || 0)) : Number(getCartTotal() || 0);
    }, [getCartTotal, getShippingCost, hasFreeShipping]);

    if (cart.length === 0) {
        return (
            <div className="container cart-page empty-cart" style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
                <div style={{ width: '100px', height: '100px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', marginBottom: '25px', boxShadow: '0 10px 25px rgba(229, 142, 79, 0.15)' }}>
                    <FontAwesomeIcon icon={faShoppingBag} />
                </div>
                <h2 style={{ fontSize: '1.8rem', color: 'var(--text-main)', marginBottom: '10px' }}>{t('cart.empty_title')}</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '30px' }}>{t('cart.empty_desc')}</p>
                <Link to="/" className="checkout-btn" style={{ textDecoration: 'none', width: 'auto', padding: '14px 40px', borderRadius: '50px' }}>
                    {t('cart.browse_products')} <FontAwesomeIcon icon={faArrowLeft} style={{ marginRight: '10px' }} />
                </Link>
            </div>
        );
    }

    return (
        <LazyMotion features={domAnimation}>
            <div className="container cart-page">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h5 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>{t('cart.title')}</h5>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button 
                        onClick={handleShareWhatsApp} 
                        className="action-btn-icon view"
                        title="إرسال السلة عبر واتساب"
                        style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(37, 211, 102, 0.1)', color: '#25D366', border: '1px solid rgba(37, 211, 102, 0.3)', fontSize: '1.3rem', margin: 0 }}
                    >
                        <FontAwesomeIcon icon={faWhatsapp} />
                    </button>
                    <button 
                        onClick={handleShareCart} 
                        className="action-btn-icon view"
                        title="مشاركة رابط السلة"
                        style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', border: '1px solid rgba(52, 152, 219, 0.3)', fontSize: '1.2rem', margin: 0 }}
                    >
                        <FontAwesomeIcon icon={faShareNodes} />
                    </button>
                    <button 
                        onClick={async () => {
                            const KidaSwal = (await import('./swalUtils.js')).default;
                            const result = await KidaSwal.fire({
                                title: 'تفريغ السلة؟',
                                text: "هل أنت متأكد من حذف جميع المنتجات من السلة بالكامل؟",
                                icon: 'warning',
                                showCancelButton: true,
                                confirmButtonText: 'نعم، أفرغ السلة',
                                cancelButtonText: 'إلغاء'
                            });
                            if (result.isConfirmed) clearCart();
                        }} 
                        className="action-btn-icon delete"
                        title="تفريغ السلة بالكامل"
                        style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(220, 20, 60, 0.1)', color: '#dc143c', border: '1px solid rgba(220, 20, 60, 0.3)', fontSize: '1.2rem', margin: 0 }}
                    >
                        <FontAwesomeIcon icon={faTrash} />
                    </button>
                </div>
            </div>
            
            <div className="cart-layout" style={{ display: 'flex', flexWrap: 'wrap', gap: '30px', alignItems: 'flex-start' }}>
                <div className="cart-items-container" style={{ flex: '1 1 60%', minWidth: '300px' }}>
                    <div className="cart-items" style={{ border: 'none', overflow: 'visible', marginBottom: 0 }}>
                            <AnimatePresence>
                                {cart.map((item, index) => (
                                    <m.div 
                                        key={`${item.variant.id}-${index}`} 
                                        layout
                                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                                        animate={{ opacity: 1, scale: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.9, x: -50 }}
                                        transition={{ duration: 0.3 }}
                                        className="cart-item"
                                        style={{ backgroundColor: 'var(--bg-card)', borderRadius: '16px', marginBottom: '15px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', padding: '20px' }}
                                    >
                    {(() => {
                        const localizedProductName = getLocalizedField(item.product, 'name') || item.product.name;
                        return (
                            <>
                            <Link to={`/product/${item.product.slug || item.product.id}`} className="cart-item-image-wrapper" style={{ display: 'block', margin: 0 }}>
                                <img 
                                    src={sanitizeUrl(item.variant?.image_url || item.product?.image_url) || 'https://placehold.co/100x100?text=No+Image'} 
                                alt={localizedProductName} 
                                    className="cart-item-image" 
                                    loading="lazy"
                                    width="80"
                                    height="80"
                                />
                        </Link>
                        <div className="cart-item-details">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <h3 style={{ margin: '0 0 8px 0', flex: 1 }}>{localizedProductName}</h3>
                                <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginTop: '-5px' }}>
                                    <button 
                                        type="button"
                                        onClick={() => openVariantEditor(item)}
                                        title="تعديل المتغير"
                                        style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontSize: '1.1rem', padding: 0, opacity: 0.7, transition: 'opacity 0.2s' }}
                                        onMouseEnter={(e) => e.currentTarget.style.opacity = 1}
                                        onMouseLeave={(e) => e.currentTarget.style.opacity = 0.7}
                                    >
                                        <FontAwesomeIcon icon={faEdit} />
                                    </button>
                                </div>
                            </div>
                                <p className="variant-info">
                                    {item.variant.attributes && item.variant.attributes.map((attr, i) => (
                                        <span key={i}>
                                            {getLocalizedField(attr, 'property_name') || attr.property_name}: <strong>{getLocalizedField(attr, 'value') || attr.value}</strong>
                                            {i < item.variant.attributes.length - 1 && <span className="separator"> | </span>}
                                        </span>
                                    ))}
                                </p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginTop: '10px' }}>
                            <div className="cart-quantity-control" style={{ margin: 0, gap: '10px', display: 'flex', alignItems: 'center', border: 'none', background: 'transparent', padding: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', borderRadius: '8px', overflow: 'hidden', backgroundColor: 'var(--hover-bg)' }}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if ((item.quantity || 1) < item.variant.stock_quantity) {
                                                updateQuantity(item.variant.id, (item.quantity || 1) + 1);
                                            } else {
                                                toast.warning(`أقصى كمية متوفرة هي ${item.variant.stock_quantity}`);
                                            }
                                        }}
                                        disabled={(item.quantity || 1) >= item.variant.stock_quantity}
                                        style={{ background: 'transparent', border: 'none', padding: '4px 12px', cursor: ((item.quantity || 1) >= item.variant.stock_quantity) ? 'not-allowed' : 'pointer', color: ((item.quantity || 1) >= item.variant.stock_quantity) ? '#ccc' : 'var(--text-main)', fontSize: '1.1rem', fontWeight: 'bold' }}
                                    >+</button>
                                    <span style={{ padding: '0 10px', fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--text-main)', minWidth: '30px', textAlign: 'center' }}>{item.quantity || 1}</span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if ((item.quantity || 1) > 1) {
                                                updateQuantity(item.variant.id, (item.quantity || 1) - 1);
                                            }
                                        }}
                                        style={{ background: 'transparent', border: 'none', padding: '4px 12px', cursor: 'pointer', color: 'var(--text-main)', fontSize: '1.1rem', fontWeight: 'bold' }}
                                    >-</button>
                                </div>
                                <button
                                    type="button"
                                    className="cart-quantity-btn trash"
                                    style={{ border: 'none', background: 'transparent', boxShadow: 'none' }}
                                    onClick={async () => {
                                        const KidaSwal = (await import('./swalUtils.js')).default;
                                        const result = await KidaSwal.fire({
                                            title: 'هل أنت متأكد؟', text: "سيتم حذف هذا المنتج من السلة", icon: 'warning',
                                            showCancelButton: true, confirmButtonText: 'نعم، احذف', cancelButtonText: 'إلغاء'
                                        });
                                        if (result.isConfirmed) removeFromCart(item.variant.id);
                                    }}
                                    title="حذف المنتج"
                                >
                                    <FontAwesomeIcon icon={faTrash} style={{ color: '#e74c3c' }} />
                                </button>
                            </div>
                                <div className="item-price" style={{ margin: 0, padding: '4px 8px', fontSize: '0.95rem' }}>
                                    {item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? (
                                    <>
                                            <span style={{textDecoration: 'line-through', color: '#9ca3af', fontSize: '0.85rem', marginLeft: '6px', fontWeight: 'normal'}}>
                                            {Number(item.variant?.selling_price || item.price || 0).toLocaleString()}
                                        </span>
                                        <span style={{color: 'var(--primary-color)', fontWeight: '900'}}>{Number(item.variant.sale_price).toLocaleString()} د.ع</span>
                                    <span style={{backgroundColor: '#fee2e2', color: '#ef4444', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '12px', marginRight: '6px', fontWeight: 'bold'}}>{t('cart.discount')}</span>
                                    </>
                                ) : (
                                    `${Number(item.variant?.selling_price || item.price || 0).toLocaleString()} د.ع`
                                )}
                                </div>
                            </div>
                        </div>
                    </>
                    );
                })()}
                                    </m.div>
                                ))}
                            </AnimatePresence>
                    </div>
                </div>
                
                <div className="cart-summary-container" style={{ flex: '1 1 30%', minWidth: '300px' }}>
                    <div className="cart-summary" style={{ boxShadow: '0 10px 40px rgba(0,0,0,0.06)', border: 'none', borderRadius: '24px', padding: '30px', backgroundColor: 'var(--bg-card)' }}>
                <h3 style={{ margin: '0 0 20px 0', fontSize: '1.4rem', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '15px' }}>{t('cart.order_summary')}</h3>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', fontSize: '1rem', color: 'var(--text-main)' }}>
                            {/* المجموع الفرعي */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>{t('cart.subtotal')}</span>
                                <span style={{ fontWeight: 'bold' }}>{Number(getSubtotal() || 0).toLocaleString()} د.ع</span>
                            </div>

                            {/* الشحن */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>{t('cart.shipping')}</span>
                                <span style={{ fontWeight: 'bold', color: effectiveShippingCost === 0 ? '#27ae60' : 'var(--text-main)' }}>
                                {effectiveShippingCost === 0 ? t('cart.free_shipping_badge') : `${effectiveShippingCost.toLocaleString()} د.ع`}
                                </span>
                            </div>

                            {/* الكوبون */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {!showCouponInput && !coupon && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>{t('cart.coupon')}</span>
                                        <button 
                                            onClick={() => setShowCouponInput(true)} 
                                            style={{ background: 'none', border: 'none', color: '#3498db', fontWeight: 'bold', cursor: 'pointer', padding: 0, fontSize: '0.95rem' }}
                                        >
                                        {t('cart.add_coupon')}
                                        </button>
                                    </div>
                                )}

                                {showCouponInput && !coupon && (
                                    <div style={{ display: 'flex', gap: '8px', animation: 'fadeInUp 0.3s ease' }}>
                                        <input 
                                            type="text" 
                                            value={couponCode} 
                                            onChange={(e) => setCouponCode(e.target.value)} 
                                            placeholder={t('cart.enter_coupon')}
                                            style={{ flex: 1, padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.9rem' }}
                                        />
                                        <button 
                                            onClick={handleApplyCoupon} 
                                            style={{ backgroundColor: 'var(--text-main)', color: '#fff', border: 'none', padding: '0 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', transition: 'background-color 0.2s' }}
                                        >
                                        {t('cart.apply')}
                                        </button>
                                        <button 
                                            onClick={() => { setShowCouponInput(false); setCouponMessage(''); }} 
                                            style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '1.2rem', padding: '0 5px' }}
                                        >
                                            <FontAwesomeIcon icon={faTimes} />
                                        </button>
                                    </div>
                                )}

                                {couponMessage && !coupon && <p style={{ color: couponMessage.includes('نجاح') ? '#27ae60' : '#e74c3c', fontSize: '0.85rem', margin: 0 }}>{couponMessage}</p>}
                                
                                {coupon && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>{t('cart.coupon')} ({coupon.code})</span>
                                            <span style={{ color: '#16a34a', fontSize: '0.85rem', fontWeight: 'bold' }}>{t('cart.you_saved')} -{((Number(getSubtotal() || 0) + effectiveShippingCost) - effectiveTotal).toLocaleString()} د.ع</span>
                                        </div>
                                        <button 
                                            onClick={() => { removeCoupon(); setCouponCode(''); setCouponMessage(''); setShowCouponInput(false); }} 
                                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', padding: '4px 8px' }}
                                        >
                                        {t('cart.remove')}
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* شريط الشحن المجاني إذا كان متاحاً */}
                            {shippingSettings && shippingSettings.threshold > 0 && !hasFreeShipping && (
                                <div style={{ marginTop: '5px', width: '100%' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '8px', color: '#555' }}>
                                    <span>{t('cart.free_shipping_title')}</span>
                                        {Number(getSubtotal() || 0) >= Number(shippingSettings.threshold || 0) ? (
                                        <span style={{ color: '#27ae60', fontWeight: 'bold' }}>{t('cart.free_shipping_qualified')}</span>
                                        ) : (
                                        <span>{t('cart.free_shipping_remaining')} <strong>{(Number(shippingSettings.threshold || 0) - Number(getSubtotal() || 0)).toLocaleString()} د.ع</strong></span>
                                        )}
                                    </div>
                                    <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--hover-bg)', borderRadius: '10px', overflow: 'hidden' }}>
                                        <div style={{ 
                                            width: `${Math.min((Number(getSubtotal() || 0) / Number(shippingSettings.threshold || 1)) * 100, 100)}%`, 
                                            height: '100%', 
                                            backgroundColor: Number(getSubtotal() || 0) >= Number(shippingSettings.threshold || 0) ? '#27ae60' : 'var(--primary-color)',
                                            transition: 'width 0.4s ease-in-out'
                                        }}></div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* المجموع الكلي بخط فاصل */}
                        <div style={{ borderTop: '2px dashed var(--border-color)', marginTop: '20px', paddingTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>{t('cart.total')}</h3>
                            <div style={{ textAlign: 'left' }}>
                                <h3 style={{ margin: 0, fontSize: '1.6rem', fontWeight: '900', color: 'var(--primary-color)' }}>{effectiveTotal.toLocaleString()} د.ع</h3>
                            </div>
                        </div>
                        
                        {Math.floor(effectiveTotal / 1000) > 0 && (
                            <div style={{ marginTop: '15px', backgroundColor: 'rgba(241, 196, 15, 0.1)', color: '#d35400', padding: '8px 15px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid rgba(241, 196, 15, 0.3)' }}>
                                <FontAwesomeIcon icon={faStar} style={{ color: '#f1c40f' }} /> 
                                {t('cart.reward_points', { points: Math.floor(effectiveTotal / 1000) })}
                            </div>
                        )}

                        <div className="cart-floating-checkout" style={{ marginTop: '25px' }}>
                            <div className="floating-total-mobile" style={{ display: 'none' }}>
                                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>{t('cart.total')}:</span>
                                <span style={{ fontSize: '1.4rem', fontWeight: '900', color: 'var(--primary-color)', lineHeight: 1 }}>{effectiveTotal.toLocaleString()} <span style={{fontSize: '0.8rem'}}>د.ع</span></span>
                            </div>
                            <button 
                                className="checkout-btn" 
                                onClick={handleCheckout} 
                                style={{ width: '100%', borderRadius: '50px', padding: '16px', fontSize: '1.1rem', margin: 0 }}
                            >
                            {t('cart.checkout')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* قسم المنتجات المقترحة */}
            {editingItem && (
                <div className="cart-variant-modal-overlay" onClick={closeVariantEditor}>
                    <div className="cart-variant-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cart-variant-modal-header">
                            <div>
                                <h3>{t('cart.edit_variant')}</h3>
                                <p>{editingItem.product.name}</p>
                            </div>
                            <button type="button" className="cart-variant-modal-close" onClick={closeVariantEditor} title="إغلاق">
                                <FontAwesomeIcon icon={faTimes} />
                            </button>
                        </div>

                        <div className="cart-variant-options">
                            {(editingItem.product.variants || []).map((variant) => {
                                const isSelected = String(selectedEditVariantId) === String(variant.id);
                                const isUnavailable = Number(variant.stock_quantity) <= 0;
                                return (
                                    <button
                                        type="button"
                                        key={variant.id}
                                        className={`cart-variant-option ${isSelected ? 'selected' : ''}`}
                                        onClick={() => !isUnavailable && setSelectedEditVariantId(String(variant.id))}
                                        disabled={isUnavailable}
                                    >
                                        <img
                                            src={sanitizeUrl(variant.image_url || editingItem.product.image_url) || 'https://placehold.co/64x64?text=No+Image'}
                                            alt={editingItem.product.name}
                                        />
                                        <span className="cart-variant-option-info">
                                            <strong>{getVariantLabel(variant)}</strong>
                                            <small>
                                                {getVariantPrice(variant).toLocaleString()} د.ع
                                                {isUnavailable ? ` - ${t('cart.unavailable')}` : ''}
                                            </small>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="cart-variant-modal-actions">
                            <button type="button" className="cart-variant-cancel" onClick={closeVariantEditor}>{t('cart.cancel')}</button>
                            <button
                                type="button"
                                className="cart-variant-save"
                                onClick={handleSaveVariantEdit}
                                disabled={String(selectedEditVariantId) === String(editingItem.variant.id)}
                            >
                                {t('cart.save_changes')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* قسم المنتجات المرتبطة الذكي (أكملي الأناقة) */}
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
                            <m.div 
                                key={smartRecommendations.map(r => r.id).join('-')}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -20 }}
                                transition={{ duration: 0.4 }}
                                className="horizontal-scroll-wrapper"
                            >
                                {smartRecommendations.map(related => {
                                    const relLocalizedName = getLocalizedField(related, 'name') || related.name;
                                    return (
                                    <Link to={`/product/${related.slug || related.id}`} key={related.id} className="product-card-link product-card boutique-mini-card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column' }}>
                                            <div className="product-image-container" style={{ position: 'relative' }}>
                                            {isAccessory(related) && <div className="badge" style={{position: 'absolute', top: '10px', right: '10px', backgroundColor: '#27ae60', zIndex: 5, fontSize: '0.7rem'}}>مكمل للأناقة ✨</div>}
                                                <img src={sanitizeUrl(related.image_url) || 'https://placehold.co/150x200'} alt={relLocalizedName} className="product-image" loading="lazy" width="150" height="200" />
                                                <button 
                                                    className={`image-cart-icon ${addedRelatedId === related.id ? 'added' : ''}`}
                                                    onClick={(e) => handleQuickAdd(e, related)}
                                                    title={related.variants && related.variants.length === 1 ? 'إضافة سريعة للسلة' : 'عرض الخيارات'}
                                                >
                                                    <FontAwesomeIcon icon={faShoppingBag} />
                                                </button>
                                            </div>
                                            <div className="product-info">
                                                <h3 className="product-title">{relLocalizedName}</h3>
                                                {related.variants && related.variants.length > 0 && (
                                                    <span style={{ fontSize: '0.85rem', color: 'var(--primary-color)', fontWeight: 'bold' }}>
                                                        {Math.min(...related.variants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price)).toLocaleString()} د.ع
                                                    </span>
                                                )}
                                            </div>
                                    </Link>
                                    );
                                })}
                            </m.div>
                        </AnimatePresence>
                    </div>
                </div>
            )}
            </div>
        </LazyMotion>
    );
};

export default CartPage;
