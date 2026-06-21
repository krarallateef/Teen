import React, { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart, faCartPlus, faCheckCircle, faTruckFast, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { useSettingsQuery } from '../hooks/useGlobalData.js';
import { useTranslation } from 'react-i18next';
import { sanitizeUrl } from '../helpers.js';

// دالة للتحقق مما إذا كان المنتج يحتوي على علامة "جديد" من إعدادات لوحة التحكم
const isProductNew = (product) => {
    if (!product || !product.settings) return false;
    let settings = product.settings;
    if (typeof settings === 'string') {
        try { settings = JSON.parse(settings); } catch(e) { return false; }
    }
    return settings.is_new === true || settings.is_new === 'true';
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

const ProductCard = React.memo(({
    product,
    isInWishlist,
    toggleWishlist,
    showNotification,
    isAdded,
    handleQuickAdd,
    activeImage,
    handleColorClick,
    isPriority = false, // إضافة خاصية الأولوية (الافتراضي: لا)
    onQuickView
}) => {
    const { data: settings } = useSettingsQuery();
    const { t, i18n } = useTranslation();
    // 🛡️ حالة لتتبع عملية الإضافة لمنع النقر المزدوج السريع وعرض تأثير التحميل
    const [isAdding, setIsAdding] = useState(false);
    const activeLang = (i18n.language || 'ar').split('-')[0];
    const getLocalizedField = (obj, field) => {
        if (!obj) return '';
        if (activeLang === 'en' && obj[`${field}_en`]) return obj[`${field}_en`];
        if (activeLang === 'ku' && obj[`${field}_ku`]) return obj[`${field}_ku`];
        return obj[field] || '';
    };
    const showGlobalStock = settings?.show_global_stock !== 'false';

    // 🛡️ دعم النقر المطول (Long Press) للموبايل لفتح النظرة السريعة
    const timerRef = useRef(null);
    const [isLongPress, setIsLongPress] = useState(false);
    const [isSwiping, setIsSwiping] = useState(false);
    const cardTouchStartX = useRef(null);
    const cardTouchEndX = useRef(null);

    // استخراج جميع صور المنتج لدعم السحب (Swipe)
    const cardImages = useMemo(() => {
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
                    // معالجة ذكية في حال كانت الصور مفصولة بفواصل وليست JSON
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

    const [localImageIndex, setLocalImageIndex] = useState(0);

    useEffect(() => {
        if (activeImage && cardImages.includes(activeImage)) {
            setLocalImageIndex(cardImages.indexOf(activeImage));
        }
    }, [activeImage, cardImages]);

    const handleTouchStart = useCallback((e) => {
        setIsLongPress(false);
        setIsSwiping(false);
        cardTouchEndX.current = null;
        cardTouchStartX.current = e.targetTouches[0].clientX;

        timerRef.current = setTimeout(() => {
            setIsLongPress(true);
            if (navigator.vibrate) navigator.vibrate(50); // اهتزاز خفيف (Haptic) للتنبيه
            if (onQuickView) onQuickView();
        }, 500); // 500 مللي ثانية تعتبر نقرة مطولة
    }, [onQuickView]);

    const handleTouchMove = useCallback((e) => {
        cardTouchEndX.current = e.targetTouches[0].clientX;
        if (cardTouchStartX.current && Math.abs(cardTouchStartX.current - cardTouchEndX.current) > 10) {
            if (timerRef.current) clearTimeout(timerRef.current); // إلغاء النقر المطول إذا كان هناك سحب
            setIsSwiping(true);
        }
    }, []);

    const handleTouchEnd = useCallback((e) => {
        if (timerRef.current) clearTimeout(timerRef.current);
        
        if (isSwiping && cardTouchStartX.current && cardTouchEndX.current && cardImages.length > 1) {
            const distance = cardTouchStartX.current - cardTouchEndX.current;
            if (distance > 40) {
                setLocalImageIndex(prev => (prev + 1) % cardImages.length); // سحب لليسار
            } else if (distance < -40) {
                setLocalImageIndex(prev => (prev - 1 + cardImages.length) % cardImages.length); // سحب لليمين
            }
        }
        
        setTimeout(() => setIsSwiping(false), 10);
        cardTouchStartX.current = null;
        cardTouchEndX.current = null;
    }, [isSwiping, cardImages.length]);

    // 🛡️ تحسين الأداء: استخدام useMemo لمنع إعادة الحسابات المعقدة مع كل ريندر
    const { minPrice, hasDiscount, maxDiscountPercent, totalStock, availableColors } = useMemo(() => {
        let _minPrice = 0, _hasDiscount = false, _maxDiscountPercent = 0, _totalStock = 0, _colors = [];
        if (Array.isArray(product.variants) && product.variants.length > 0) {
            _minPrice = Math.min(...product.variants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price));
            _hasDiscount = product.variants.some(v => v.sale_price > 0 && v.sale_price < v.selling_price);
            
            if (_hasDiscount) {
                product.variants.forEach(v => {
                    if (v.sale_price > 0 && v.sale_price < v.selling_price) {
                        const discount = Math.round(((v.selling_price - v.sale_price) / v.selling_price) * 100);
                        if (discount > _maxDiscountPercent) _maxDiscountPercent = discount;
                    }
                });
            }
            _totalStock = product.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0);

            // استخراج الألوان بكفاءة عالية بدون استخدام JSON.stringify المكلف
            const colorSet = new Set();
            product.variants.forEach(v => {
                if (Array.isArray(v.attributes)) {
                    v.attributes.forEach(a => {
                        if (a.property_type === 'color' && !colorSet.has(a.value)) {
                            colorSet.add(a.value);
                            _colors.push({ val: a.value, disp: a.display_value });
                        }
                    });
                }
            });
        }
        return { minPrice: _minPrice, hasDiscount: _hasDiscount, maxDiscountPercent: _maxDiscountPercent, totalStock: _totalStock, availableColors: _colors.slice(0, 5) };
    }, [product.variants]);

    return (
      <Link 
          to={`/product/${product.slug || product.id}`} 
          key={product.id} 
          className="product-card-link product-card" 
          style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', WebkitTouchCallout: 'none' }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchMove}
          onContextMenu={(e) => { if(isLongPress) e.preventDefault(); }}
          onClick={(e) => { if (isLongPress || isSwiping) e.preventDefault(); }}
      >
          <button
            className={`wishlist-btn ${isInWishlist(product.id) ? 'active' : ''}`}
    aria-label={isInWishlist(product.id) ? t('store.remove_from_wishlist', 'إزالة من المفضلة') : t('store.add_to_wishlist', 'إضافة للمفضلة')}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWishlist(product.id);
          showNotification(isInWishlist(product.id) ? t('store.removed_from_wishlist', 'تم الحذف من المفضلة 💔') : t('store.added_to_wishlist', 'تمت الإضافة للمفضلة ❤️'), product);
            }}
          >
            <FontAwesomeIcon icon={faHeart} />
          </button>

          {product.collections && product.collections.length > 0 && (
              <div className="product-badges">
                  {product.collections.map((col, idx) => <span key={idx} className="badge">{col}</span>)}
              </div>
          )}

          <div className="product-image-container" style={{ position: 'relative' }}>
            {hasDiscount ? (
                <div className="sale-ribbon" style={{ 
                    background: '#fff5f5', 
                    color: '#e74c3c', 
                    border: '1px dashed #ffb3b3',
                    boxShadow: '0 4px 15px rgba(220, 20, 60, 0.1)',
                    borderRadius: '12px',
                    padding: '4px 10px',
                    gap: '4px'
                }}>
                    🔥 -{maxDiscountPercent}%
                </div>
            ) : isProductNew(product) && (
            <div className="new-badge">{t('store.new', 'جديد ✨')}</div>
            )}
            <img
              src={sanitizeUrl(cardImages[localImageIndex] || activeImage || product.image_url)}
              alt={getLocalizedField(product, 'name') || product.name}
              className="product-image"
              loading={isPriority ? "eager" : "lazy"}
            fetchPriority={isPriority ? "high" : "auto"}
            decoding="async"
              width="150"
              height="200"
            />
            
            {/* نقاط التنقل للصور (Dots) تظهر عند وجود أكثر من صورة */}
            {cardImages.length > 1 && (
                <div style={{ position: 'absolute', bottom: '15px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '5px', zIndex: 12 }}>
                    {cardImages.slice(0, 6).map((img, idx) => {
                        // تظليل آخر نقطة إذا كانت هناك صور إضافية مخفية
                        const isActive = localImageIndex === idx || (idx === 5 && localImageIndex >= 5);
                        return (
                        <span 
                            key={idx} 
                            style={{ width: isActive ? '12px' : '6px', height: '6px', borderRadius: '10px', backgroundColor: isActive ? 'var(--primary-color)' : 'rgba(255,255,255,0.8)', transition: 'all 0.3s ease', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                        />
                    )})}
                </div>
            )}
            
        <button 
            className="quick-view-btn"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (onQuickView) onQuickView(); }}
        >
            {t('store.quick_view', 'نظرة سريعة')}
        </button>
            <button
              className={`image-cart-icon ${isAdded ? 'added' : ''} ${isAdding ? 'loading' : ''}`}
      aria-label={Array.isArray(product.variants) && product.variants.length === 1 ? t('store.quick_add_cart', 'إضافة سريعة للسلة') : t('store.view_options', 'عرض خيارات المنتج')}
              disabled={isAdding || isAdded}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (isAdding || isAdded) return;
                setIsAdding(true);
                handleQuickAdd(e, product);
                // إيقاف حالة التحميل بعد نصف ثانية ليتناسب مع وقت إظهار الـ Toast
                setTimeout(() => setIsAdding(false), 500);
              }}
          title={Array.isArray(product.variants) && product.variants.length === 1 ? t('store.add_to_cart', 'إضافة للسلة') : t('store.view_options', 'عرض الخيارات')}
            >
              {isAdding ? <FontAwesomeIcon icon={faSpinner} spin /> : (isAdded ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCartPlus} />)}
            </button>
          </div>

          <div className="product-info">
          {/* دوائر الألوان والكمية المتوفرة */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '6px' }}>
            <div className="color-swatches" style={{ marginBottom: 0, justifyContent: 'flex-start', minHeight: 'auto', padding: 0 }}>
            {availableColors.map((color, idx) => (
                <span
                  key={idx}
                  className="color-swatch"
                  style={{ backgroundColor: color.disp, width: '24px', height: '24px' }}
                  onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleColorClick(e, product, color.val);
                  }}
                  title={color.val}
                ></span>
              ))}
          </div>
            
            {showGlobalStock && product?.settings?.hide_stock !== true && product?.settings?.hide_stock !== 'true' && (
                totalStock > 0 ? (
                    <span style={{ fontSize: '0.75rem', color: '#27ae60', backgroundColor: '#eafaf1', padding: '4px 8px', borderRadius: '10px', fontWeight: 'bold', border: '1px solid rgba(39, 174, 96, 0.2)', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                    <FontAwesomeIcon icon={faCheckCircle} style={{ fontSize: '0.7rem' }} /> {totalStock} {t('store.in_stock', 'متوفر')}
                    </span>
                ) : (
                    <span style={{ fontSize: '0.75rem', color: '#e74c3c', backgroundColor: '#fdedec', padding: '4px 8px', borderRadius: '10px', fontWeight: 'bold', border: '1px solid rgba(231, 76, 60, 0.2)', whiteSpace: 'nowrap' }}>
                    {t('store.out_of_stock', 'نفذت الكمية')}
                    </span>
                )
            )}
          </div>

      <h3 className="product-title" style={{ margin: '4px 0' }}>{getLocalizedField(product, 'name') || product.name}</h3>

          {isFreeShipping(product) && (
              <span className="free-shipping-badge" style={{ marginBottom: '6px' }}>
              <FontAwesomeIcon icon={faTruckFast} /> {t('cart.free_delivery', 'توصيل مجاني')}
              </span>
          )}

          {Array.isArray(product.variants) && product.variants.length > 0 && (
              <p className="product-price" style={{ marginTop: 'auto', marginBottom: '2px', paddingTop: '4px' }}>
                  {hasDiscount && (
                      <span style={{fontSize: '0.9rem', textDecoration: 'line-through', color: '#7f8c8d', marginLeft: '6px', fontWeight: '600'}}>
                          {Math.min(...product.variants.map(v => v.selling_price)).toLocaleString()}
                      </span>
                  )}
              {minPrice.toLocaleString()} {t('cart.iqd', 'د.ع')}
              </p>
          )}
          </div>
      </Link>
    );
});

export default ProductCard;
