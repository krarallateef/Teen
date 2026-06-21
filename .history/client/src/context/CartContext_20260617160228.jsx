// t:\KIDAPro\client\src\context\CartContext.jsx
import { createContext, useState, useContext, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { useSettingsQuery } from '../hooks/useGlobalData.js';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { Capacitor } from '@capacitor/core';
import { FacebookLogin } from '@capacitor-community/facebook-login';
import { getMetaPixelData } from '../helpers.js';
import { generateEventId } from '../utils/cryptoUtils.js';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

export const CartProvider = ({ children }) => {
    // استرجاع السلة من التخزين المحلي عند البدء
    const [cart, setCart] = useState(() => {
        try {
            const localData = localStorage.getItem('cart');
            return localData ? JSON.parse(localData) : [];
        } catch (error) {
            console.warn('تعذر الوصول للتخزين المحلي:', error);
            return [];
        }
    });

    const { data: settingsData, isSuccess: isSettingsSuccess } = useSettingsQuery();

    const [shippingSettings, setShippingSettings] = useState({ cost: 5000, threshold: 50000, type: 'fixed' });
    const [governorateCosts, setGovernorateCosts] = useState({});
    const [coupon, setCoupon] = useState(null);

    // 🛡️ مرجع لتتبع آخر منتج تمت إضافته ووقت إضافته لمنع النقرات المزدوجة السريعة
    const lastAddedItem = useRef({ id: null, time: 0 });

    // حفظ السلة في التخزين المحلي عند أي تغيير
    useEffect(() => {
        try {
            localStorage.setItem('cart', JSON.stringify(cart));
        } catch (error) {
            console.warn('تعذر الحفظ في التخزين المحلي:', error);
        }
    }, [cart]);

    // جلب إعدادات الشحن من الخادم عند تحميل التطبيق
    useEffect(() => {
        if (isSettingsSuccess && settingsData) {
            const data = settingsData;
            setShippingSettings({
                cost: (data.shipping_cost !== undefined && data.shipping_cost !== null && data.shipping_cost !== '' && !isNaN(parseInt(data.shipping_cost))) ? parseInt(data.shipping_cost) : 5000,
                threshold: (data.free_shipping_threshold !== undefined && data.free_shipping_threshold !== null && data.free_shipping_threshold !== '' && !isNaN(parseInt(data.free_shipping_threshold))) ? parseInt(data.free_shipping_threshold) : null,
                type: data.shipping_type || 'fixed'
            });
            if (data.governorate_shipping_costs) {
                try { setGovernorateCosts(JSON.parse(data.governorate_shipping_costs)); } catch(e) {}
            }
        }
    }, [isSettingsSuccess, settingsData]);

    // دالة إضافة منتج للسلة
    const addToCart = (product, variant, quantity = 1) => {
        const now = Date.now();
        const variantIdToCheck = variant.id || variant.sku;

        // 🛡️ الحماية المركزية: منع النقر المزدوج المتتالي لنفس المنتج خلال 500 مللي ثانية
        if (lastAddedItem.current.id === variantIdToCheck && (now - lastAddedItem.current.time) < 500) {
            console.warn('تم منع النقر المزدوج السريع لإضافة المنتج للسلة');
            return false; // الخروج مبكراً دون إضافة المنتج أو إرسال أحداث التتبع
        }
        lastAddedItem.current = { id: variantIdToCheck, time: now };

        // تفاعل لمسي (اهتزاز) عند الإضافة للسلة في الموبايل
        if (window.Capacitor?.isNativePlatform()) {
            Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
        }
        
        const eventId = generateEventId();
        const price = Number((variant.sale_price > 0 && variant.sale_price < variant.selling_price) ? variant.sale_price : variant.selling_price);
        const combinedId = `${product.id}_${variant.id}`;
        const itemData = {
            item_id: combinedId,
            item_name: product.name,
            item_category: Array.isArray(product.category) ? product.category[0] : product.category,
            price: price,
            quantity: Number(quantity)
        };

        if (Capacitor.isNativePlatform()) {
            FirebaseAnalytics.logEvent({
                name: 'add_to_cart',
                params: {
                    currency: 'IQD',
                    value: Number(price * quantity),
                    items: JSON.stringify([itemData])
                }
            }).catch(e => console.error(e));

            FacebookLogin.logEvent({ eventName: 'AddToCart' }).catch(e => console.error(e));
        } else if (window.gtag) {
            window.gtag('event', 'add_to_cart', {
                currency: 'IQD',
                value: Number(price * quantity),
                items: [itemData]
            });
        }

        // تتبع الحدث لـ GTM (DataLayer)
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ ecommerce: null }); // مسح أي بيانات سابقة
        window.dataLayer.push({
            event: 'AddToCart',
            ecommerce: {
                currency: 'IQD',
                value: Number(price * quantity),
                items: [itemData]
            },
            event_id: eventId
        });

        // تتبع حدث "إضافة للسلة" في بيكسل تيك توك
        if (window.ttq) {
            window.ttq.track('AddToCart', {
                content_name: product.name,
                content_id: combinedId,
                content_type: 'product',
                value: Number(price * quantity),
                currency: 'IQD'
            });
        }

        // تتبع حدث "إضافة للسلة" عبر Zaraz (ليتم إرساله لفيسبوك وغيره)
        if (typeof window.zaraz !== 'undefined') {
            window.zaraz.track('AddToCart', {
                value: Number(price * quantity),
                currency: 'IQD',
                content_ids: [combinedId],
                content_type: 'product',
                content_name: product.name,
                contents: [
                    {
                        id: combinedId,
                        quantity: Number(quantity),
                        item_price: Number(price)
                    }
                ],
                event_id: eventId
            });
        }

        // ✅ إرسال حدث AddToCart إلى الخادم (CAPI) لضمان عدم فقدان البيانات وتجاوز حظر الإعلانات
        const metaData = getMetaPixelData();
        fetch('/api/integrations/meta-capi/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                eventName: 'AddToCart',
                eventId: eventId,
                eventUrl: window.location.href,
                customData: {
                    currency: 'IQD',
                    value: Number(price * quantity),
                    content_type: 'product',
                    content_ids: [combinedId],
                    num_items: Number(quantity)
                },
                userData: {
                    fbc: metaData.fbc,
                    fbp: metaData.fbp
                }
            })
        }).catch(err => console.error('CAPI AddToCart Error:', err));

        setCart(prevCart => {
            // التحقق مما إذا كان المنتج بنفس المواصفات (المتغير) موجوداً مسبقاً
            const existingItem = prevCart.find(item => item.variant.id === variant.id);
            
            if (existingItem) {
                // إذا وجد، لا تقم بزيادة الكمية (الحد الأقصى قطعة واحدة للزبون)
                setTimeout(() => toast.info('المنتج موجود بالفعل في السلة (مسموح بقطعة واحدة فقط)', { autoClose: 2000 }), 100);
                return prevCart;
            }
            // إذا لم يوجد، أضفه كعنصر جديد (بكمية 1 فقط)
            return [...prevCart, { product, variant, quantity: 1 }];
        });
    };

    // دالة تحديث كمية المنتج
    const updateQuantity = (variantId, quantity) => {
        // السماح بإفراغ الحقل مؤقتاً لتحسين تجربة المستخدم
        if (quantity === '') {
            setCart(prevCart => prevCart.map(item => 
                item.variant.id === variantId ? { ...item, quantity: '' } : item
            ));
            return;
        }

        const parsedQuantity = parseInt(quantity);
        // منع القيم السالبة، الصفر، أو النصوص العشوائية
        if (isNaN(parsedQuantity) || parsedQuantity < 1) return;

        const item = cart.find(i => i.variant.id === variantId);
        if (item && item.quantity !== parsedQuantity) {
            if (Capacitor.isNativePlatform()) {
                Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
            }
        }
        setCart(prevCart => prevCart.map(item => 
            item.variant.id === variantId ? { ...item, quantity: parsedQuantity } : item
        ));
    };

    const updateCartVariant = (currentVariantId, newVariant) => {
        if (!newVariant) return false;

        const currentItem = cart.find(item => String(item.variant.id) === String(currentVariantId));
        if (!currentItem) return false;

        if (Number(newVariant.stock_quantity) <= 0) {
            toast.error('هذا المتغير غير متوفر حالياً', { autoClose: 2000 });
            return false;
        }

        const alreadyInCart = cart.some(item =>
            String(item.variant.id) === String(newVariant.id) &&
            String(item.variant.id) !== String(currentVariantId)
        );

        if (alreadyInCart) {
            toast.info('هذا المتغير موجود بالفعل في السلة', { autoClose: 2000 });
            return false;
        }

        setCart(prevCart => prevCart.map(item =>
            String(item.variant.id) === String(currentVariantId)
                ? { ...item, variant: newVariant, quantity: 1 }
                : item
        ));
        toast.success('تم تعديل المتغير بنجاح', { autoClose: 1800 });
        return true;
    };

    // دالة حذف منتج من السلة
    const removeFromCart = (variantId, showNotification = true) => {
        const item = cart.find(i => i.variant.id === variantId);
        if (item) {
            const price = (item.variant.sale_price > 0 && item.variant.sale_price < item.variant.selling_price) ? item.variant.sale_price : item.variant.selling_price;
            const combinedId = `${item.product.id}_${item.variant.id}`;
            const itemData = {
                item_id: combinedId,
                item_name: item.product.name,
                price: price,
                quantity: item.quantity
            };

            // تتبع الإزالة لـ GTM (DataLayer)
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ ecommerce: null });
            window.dataLayer.push({
                event: 'remove_from_cart',
                ecommerce: {
                    currency: 'IQD',
                    value: price * item.quantity,
                    items: [itemData]
                }
            });

            // تتبع حدث "إزالة من السلة" في جوجل أناليتكس (GA4)
            if (window.gtag) {
                window.gtag('event', 'remove_from_cart', {
                    currency: 'IQD',
                    value: price * item.quantity,
                    items: [itemData]
                });
            }

            if (showNotification) {
                toast.error(`تم حذف ${item.product.name} من السلة 🗑️`, {
                    autoClose: 2000
                });
            }
        }
        setCart(prevCart => prevCart.filter(item => item.variant.id !== variantId));
    };

    // دالة تفريغ السلة
    const clearCart = () => setCart([]);

    // حساب عدد العناصر في السلة (للعرض في الأيقونة)
    const getCartCount = () => {
        return cart.reduce((count, item) => count + item.quantity, 0);
    };

    // حساب المجموع الفرعي (قبل الشحن والخصم)
    const getSubtotal = () => {
        return cart.reduce((total, item) => {
            const price = (item.variant.sale_price > 0 && item.variant.sale_price < item.variant.selling_price) ? item.variant.sale_price : item.variant.selling_price;
            return total + (price * item.quantity);
        }, 0);
    };

    // حساب تكلفة الشحن بناءً على المحافظة أو الإعدادات العامة
    const getShippingCost = (governorate = null) => {
        const subtotal = getSubtotal();
        
        // إذا تجاوز المجموع حد الشحن المجاني
        if (shippingSettings.threshold && subtotal >= shippingSettings.threshold) return 0;

        // إذا كان الشحن حسب المحافظة
        if (shippingSettings.type === 'governorate' && governorate && governorateCosts[governorate]) {
            return parseInt(governorateCosts[governorate]);
        }

        return shippingSettings.cost;
    };

    // حساب الإجمالي النهائي (المجموع + الشحن - الخصم)
    const getCartTotal = (governorate = null) => {
        let total = getSubtotal() + getShippingCost(governorate);
        
        if (coupon) {
            if (coupon.discount_type === 'percentage') {
                total -= (total * (coupon.discount_value / 100));
            } else {
                total -= coupon.discount_value;
            }
        }
        
        return Math.max(0, total);
    };

    const applyCoupon = (couponData) => setCoupon(couponData);
    const removeCoupon = () => setCoupon(null);

    return (
        <CartContext.Provider value={{ 
            cart, addToCart, updateQuantity, updateCartVariant, removeFromCart, clearCart, 
            getCartCount, getCartTotal, getSubtotal, getShippingCost, 
            shippingSettings, coupon, applyCoupon, removeCoupon 
        }}>
            {children}
        </CartContext.Provider>
    );
};
