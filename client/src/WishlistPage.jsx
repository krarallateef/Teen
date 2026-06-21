// t:\KIDAPro\client\src\WishlistPage.jsx
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart, faCartPlus, faTrash, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import { useCart } from './context/CartContext.jsx';
import { useWishlist } from './context/WishlistContext.jsx';
import { toast } from 'react-toastify';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';

// دالة لتوليد معرف فريد للحدث (لإلغاء التكرار مع CAPI)
const generateEventId = () => 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11);

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    let cleanUrl = url.replace('https://kidapro-backend.krar-allateef.workers.dev', '');
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(cleanUrl) ? cleanUrl : '#';
};

const WishlistPage = () => {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const { addToCart } = useCart();
    const { wishlist, toggleWishlist, isInWishlist, clearWishlist } = useWishlist();
    const navigate = useNavigate();
    const [activeImage, setActiveImage] = useState({}); // لتخزين الصورة النشطة لكل منتج
    const [addedProductId, setAddedProductId] = useState(null);

    useEffect(() => {
        let isFetched = false; // لمنع إعادة الجلب عند حذف منتج من المفضلة
        const fetchWishlistProducts = async () => {
            if (isFetched || !wishlist || wishlist.length === 0) {
                setLoading(false);
                return;
            }
            try {
                // جلب منتجات المفضلة عبر طلب مجمع (Batch Request) لتقليل الضغط على السيرفر
                const response = await fetch('/api/products/batch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ids: wishlist })
                });
                
                if (response.ok) {
                    const validProducts = await response.json();
                    setProducts(validProducts);
                }
                isFetched = true;
            } catch (error) {
                console.error('Error fetching products:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchWishlistProducts();
    }, [wishlist]);

    const showNotification = (message, product = null) => {
        if (product) {
            toast.success(
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', direction: 'rtl' }}>
                    <img src={sanitizeUrl(activeImage[product.id] || product.image_url)} alt={product.name} style={{ width: '45px', height: '45px', borderRadius: '8px', objectFit: 'cover' }} />
                    <div style={{ fontSize: '0.9rem' }}>
                        <strong>{product.name}</strong>
                        <div>{message}</div>
                    </div>
                </div>
            );
        } else {
            toast.success(message);
        }
    };

    const handleQuickAdd = (e, product) => {
        e.preventDefault();
        if (product.variants && product.variants.length > 0) {
            if (product.variants.length === 1) {
                addToCart(product, product.variants[0]);
                showNotification('تمت الإضافة للسلة 🛒', product);
                setAddedProductId(product.id);
                setTimeout(() => setAddedProductId(null), 2000);
            } else {
                navigate(`/product/${product.slug || product.id}`);
            }
        }
    };

    const handleColorClick = (e, product, colorValue) => {
        e.preventDefault();
        e.stopPropagation();
        const variantWithImage = product.variants.find(v => 
            v.attributes.some(a => a.value === colorValue) && v.image_url
        );
        const imageToShow = variantWithImage ? variantWithImage.image_url : product.image_url;
        setActiveImage(prev => ({ ...prev, [product.id]: imageToShow }));
    };

    const handleRemoveFromWishlist = (e, productId, product) => {
        e.preventDefault();
        showNotification('تم الحذف من المفضلة 💔', product);
        toggleWishlist(productId);
    };

    const handleClearAll = async () => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: 'تفريغ المفضلة؟',
            text: "هل أنت متأكد من حذف جميع المنتجات من قائمة المفضلة؟",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، فرغ القائمة',
            cancelButtonText: 'تراجع'
        });

        if (result.isConfirmed) {
            clearWishlist();
            toast.error('تم تفريغ قائمة المفضلة 🗑️');
        }
    };

    const handleShare = () => {
        if (wishlistProducts.length === 0) return;
        
        const itemIds = wishlistProducts.map(p => p.id).join(',');
        const shareUrl = `${window.location.origin}/cart?add_items=${itemIds}`;
        const text = `تسوّق معي من متجر كيدا شوب 😍✨\nاضغط على الرابط التالي لإضافة منتجاتي المفضلة إلى سلتك مباشرة:\n\n${shareUrl}`;
            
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

    const handleAddAllToCart = () => {
        let addedCount = 0;
        wishlistProducts.forEach(product => {
            if (product.variants && product.variants.length > 0) {
                // نختار المتغير الافتراضي إن وجد، وإلا نختار الأول
                const variantToAdd = product.variants.find(v => v.is_default) || product.variants[0];
                if (variantToAdd && variantToAdd.stock_quantity > 0) {
                    addToCart(product, variantToAdd);
                    addedCount++;
                }
            }
        });
        if (addedCount > 0) {
            toast.success(`تمت إضافة ${addedCount} منتج إلى السلة بنجاح 🛒`);
        } else {
            toast.info('لم يتم إضافة أي منتج (قد تكون الكميات نافذة) ⚠️');
        }
    };

    // تصفية المنتجات لعرض الموجودة في المفضلة فقط
    const wishlistProducts = products.filter(p => wishlist.includes(p.id));

    if (loading) return <div className="container">جاري تحميل المفضلة...</div>;

    if (wishlistProducts.length === 0) {
        return (
            <div className="container empty-cart">
                <h2>قائمة المفضلة فارغة 💔</h2>
                <p>لم تقم بإضافة أي منتجات للمفضلة بعد.</p>
                <Link to="/" className="back-button">تصفح المنتجات</Link>
            </div>
        );
    }

    return (
        <LazyMotion features={domAnimation}>
            <div className="container">
                <div className="wishlist-header-card" style={{ backgroundColor: 'var(--bg-card)', padding: '20px 25px', borderRadius: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '15px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <div style={{ width: '55px', height: '55px', borderRadius: '50%', backgroundColor: 'rgba(220, 20, 60, 0.1)', color: '#DC143C', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '1.6rem' }}>
                        <FontAwesomeIcon icon={faHeart} />
                    </div>
                    <div>
                        <h1 style={{ margin: '0 0 5px 0', fontSize: '1.4rem', color: 'var(--text-main)' }}>قائمة المفضلة</h1>
                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>تتضمن <strong>{wishlistProducts.length}</strong> منتجات رائعة</span>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button className="action-btn-icon view" onClick={handleAddAllToCart} title="إضافة الكل للسلة" style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', border: '1px solid rgba(39, 174, 96, 0.3)' }}>
                        <FontAwesomeIcon icon={faCartPlus} />
                    </button>
                    <button className="action-btn-icon view" onClick={handleShare} title="مشاركة القائمة مع الأصدقاء" style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', border: '1px solid rgba(52, 152, 219, 0.3)' }}>
                        <FontAwesomeIcon icon={faShareNodes} />
                    </button>
                    <button className="action-btn-icon delete" onClick={handleClearAll} title="تفريغ القائمة" style={{ width: '42px', height: '42px', borderRadius: '50%', border: '1px solid rgba(220, 20, 60, 0.3)' }}>
                        <FontAwesomeIcon icon={faTrash} />
                    </button>
                </div>
            </div>
                <div className="product-list">
                <AnimatePresence>
                    {wishlistProducts.map(product => (
                        <m.div 
                            key={product.id}
                            layout // هذا هو السر في جعل البطاقات الأخرى تتحرك بسلاسة
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.5, x: -50 }}
                            transition={{ type: "spring", stiffness: 300, damping: 25 }}
                            style={{ minWidth: 0, width: '100%' }}
                        >
                            <Link to={`/product/${product.slug || product.id}`} className="product-card-link product-card" style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column' }}>
                            <button 
                                className="wishlist-btn active"
                                onClick={(e) => handleRemoveFromWishlist(e, product.id, product)}
                                title="حذف من المفضلة"
                            >
                                <FontAwesomeIcon icon={faTrash} style={{ fontSize: '1.1rem' }} />
                            </button>

                            {product.collections && product.collections.length > 0 && (
                                <div className="product-badges">
                                    {product.collections.map((col, idx) => <span key={idx} className="badge">{col}</span>)}
                                </div>
                            )}
                            
                            <div className="product-image-container" style={{ position: 'relative' }}>
                                {product.variants && product.variants.some(v => v.sale_price > 0 && v.sale_price < v.selling_price) && <div className="sale-ribbon">تخفيض</div>}
                                <img 
                                    src={sanitizeUrl(activeImage[product.id] || product.image_url)} 
                                    alt={product.name} 
                                    className="product-image" 
                                    loading="lazy"
                                    width="150"
                                    height="200"
                                />
                                <button className="quick-view-btn">نظرة سريعة</button>
                                <button 
                                    className={`image-cart-icon ${addedProductId === product.id ? 'added' : ''}`}
                                    onClick={(e) => handleQuickAdd(e, product)}
                                    title={product.variants && product.variants.length === 1 ? 'إضافة للسلة' : 'عرض الخيارات'}
                                >
                                    <FontAwesomeIcon icon={faCartPlus} />
                                </button>
                            </div>

                            <div className="product-info">
                                <div className="color-swatches">
                                    {Array.isArray(product.variants) && [...new Set(product.variants.flatMap(v => (Array.isArray(v.attributes) ? v.attributes : []).filter(a => a.property_type === 'color').map(a => JSON.stringify({val: a.value, disp: a.display_value}))))]
                                        .map(str => JSON.parse(str))
                                        .slice(0, 5)
                                        .map((color, idx) => (
                                            <span 
                                                key={idx} 
                                                className="color-swatch" 
                                                style={{ backgroundColor: color.disp }}
                                                onClick={(e) => handleColorClick(e, product, color.val)}
                                                title={color.val}
                                            ></span>
                                        ))}
                                </div>

                                <h3 className="product-title">{product.name}</h3>

                                {product.variants && product.variants.length > 0 && (
                                    <p className="product-price">
                                        {Math.min(...product.variants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price))} د.ع
                                    </p>
                                )}
                            </div>
                            </Link>
                        </m.div>
                    ))}
                </AnimatePresence>
                </div>
            </div>
        </LazyMotion>
    );
};

export default WishlistPage;
