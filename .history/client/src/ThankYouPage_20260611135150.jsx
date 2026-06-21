import React, { useEffect, useRef } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheckCircle, faBoxOpen, faHome, faCopy, faTruckFast, faGift, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { Capacitor } from '@capacitor/core';
import { InAppReview } from '@capacitor-community/in-app-review';
import { FacebookLogin } from '@capacitor-community/facebook-login';
import './App.css';
import { hashData } from './helpers.js';
import { useTranslation } from 'react-i18next';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

// دالة مساعدة لقراءة الكوكيز للحصول على معرّفات التتبع
const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return '';
};

const ThankYouPage = () => {
    const location = useLocation();
    const orderId = location.state?.orderId || '---';
    const total = location.state?.total || null;
    const items = location.state?.items || [];
    const shipping = location.state?.shipping || 0;
    const eventId = location.state?.eventId || null;
    const customerPhone = location.state?.customerPhone || null;
    const customerCity = location.state?.customerCity || null;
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
    
    const hasTracked = useRef(false);

    useEffect(() => {
        // التمرير لأعلى الصفحة عند التحميل
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // التحقق من أن الحدث لم يتم إرساله مسبقاً في هذه الجلسة (لمنع التكرار عند الـ Refresh)
        const trackKey = `kida_tracked_order_${orderId}`;
        const isAlreadyTracked = sessionStorage.getItem(trackKey);

        // ✅ إرسال حدث Purchase للـ DataLayer ليلتقطه Zaraz 
        if (orderId !== '---' && total && items.length > 0 && eventId && !hasTracked.current && !isAlreadyTracked) {
            hasTracked.current = true;
            sessionStorage.setItem(trackKey, 'true');
            
            const contentIds = items.map(item => `${item.product?.id || item.product_id || item.id}_${item.variant?.id || item.variant_id}`);
            
            // 📱 تنسيق رقم الهاتف ليطابق معايير فيسبوك (يجب أن يحتوي على كود الدولة 964)
            let formattedPhone = customerPhone;
            if (formattedPhone && formattedPhone.startsWith('0')) {
                formattedPhone = '964' + formattedPhone.substring(1);
            }
            
            const trackEvents = async () => {
                const hashedPhone = await hashData(formattedPhone);
                
                // ✅ التتبع المباشر لـ Zaraz لحدث الشراء لضمان وصول البيانات فوراً
                if (typeof window.zaraz !== 'undefined') {
                    window.zaraz.track('Purchase', {
                        value: Number(total),
                        currency: 'IQD',
                        content_type: 'product',
                        content_ids: contentIds,
                        contents: items.map(item => {
                            const price = (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : item.variant?.selling_price;
                            return {
                                id: `${item.product?.id || item.product_id || item.id}_${item.variant?.id || item.variant_id}`,
                                quantity: Number(item.quantity || 1),
                                item_price: Number(price)
                            };
                        }),
                        transaction_id: String(orderId),
                        event_id: eventId, // ضروري جداً للتطابق مع السيرفر
                        phone: hashedPhone, // إرسال رقم الهاتف المشفر
                        city: customerCity, // إرسال المحافظة (مدينة الزبون)
                        country: 'iq', // العراق
                        fbc: getCookie('_fbc'),
                        fbp: getCookie('_fbp')
                    });
                }

                // الاستمرار في إرسال بيانات التجارة الإلكترونية لـ GA4 بشكل منفصل عبر GTM
                window.dataLayer = window.dataLayer || [];
                window.dataLayer.push({ ecommerce: null }); // مسح البيانات القديمة
                window.dataLayer.push({
                    event: 'Purchase', // استخدام حدث Meta القياسي
                    ecommerce: {
                        transaction_id: String(orderId),
                        value: Number(total),
                        currency: 'IQD',
                        shipping: Number(shipping),
                        items: items.map(item => {
                            const price = (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : item.variant?.selling_price;
                            return {
                                item_id: `${item.product?.id || item.product_id || item.id}_${item.variant?.id || item.variant_id}`,
                                item_name: item.product?.name,
                                price: price,
                                quantity: item.quantity
                            };
                        })
                    },
                    event_id: eventId, // ✅ إضافة event_id لضمان عمل Deduplication لو استخدمت GTM
                    phone: hashedPhone, // إرسال رقم الهاتف المشفر إلى GTM أيضاً
                    city: customerCity,
                    country: 'iq',
                    fbc: getCookie('_fbc'),
                    fbp: getCookie('_fbp')
                });
            };
            trackEvents();

            // طلب تقييم التطبيق من المتاجر بعد إتمام الطلب بنجاح (In-App Review)
            if (Capacitor.isNativePlatform()) {
                // ✅ التتبع لـ Facebook SDK الأصلي
                FacebookLogin.logEvent({ 
                    eventName: 'Purchase',
                    valueToSum: Number(total),
                    parameters: {
                        currency: 'IQD',
                        content_type: 'product',
                        content_ids: contentIds,
                        num_items: items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
                    }
                }).catch(e => console.error(e));

                setTimeout(async () => {
                    try {
                        await InAppReview.requestReview();
                    } catch (e) {
                        console.error('In-App Review Error:', e);
                    }
                }, 3500); // تأخير 3.5 ثوانٍ لضمان استيعاب الزبون لنجاح الطلب وفرحته
            }
        }
    }, [orderId, total, items, shipping, eventId]);

    const copyOrderId = () => {
        if(orderId !== '---') {
            navigator.clipboard.writeText(orderId.toString());
            toast.success(t('thankyou.order_copied', 'تم نسخ رقم الطلب بنجاح 📋'));
        }
    };

    // دالة مشاركة المتجر مع الأصدقاء
    const handleShare = async () => {
        const shareText = t('thankyou.share_text', 'تسوقّت للتو من متجر كيدا شوب! 🎉 تشكيلة أزياء أطفال تجنن، تصفحوا المتجر من هنا:');
        const shareUrl = 'https://www.kida-iq.app';
        
        if (navigator.share) {
            try {
                await navigator.share({ title: t('thankyou.store_name', 'متجر كيدا شوب'), text: shareText, url: shareUrl });
            } catch (e) {
                console.error('Error sharing:', e);
            }
        } else {
            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`, '_blank');
        }
    };

    return (
        <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '75vh', padding: '40px 20px', direction: i18n.language === 'en' ? 'ltr' : 'rtl' }}>
            <div style={{
                backgroundColor: 'var(--bg-card)',
                borderRadius: '24px',
                boxShadow: '0 20px 50px rgba(0,0,0,0.08)',
                maxWidth: '600px',
                width: '100%',
                padding: '50px 30px',
                textAlign: 'center',
                position: 'relative',
                overflow: 'hidden',
                animation: 'fadeInUp 0.6s ease-out'
            }}>
                {/* خلفية زخرفية ناعمة */}
                <div style={{ position: 'absolute', top: '-50px', left: '-50px', width: '150px', height: '150px', backgroundColor: 'rgba(39, 174, 96, 0.08)', borderRadius: '50%', zIndex: 0 }}></div>
                <div style={{ position: 'absolute', bottom: '-50px', right: '-50px', width: '200px', height: '200px', backgroundColor: 'rgba(229, 142, 79, 0.05)', borderRadius: '50%', zIndex: 0 }}></div>

                <div style={{ position: 'relative', zIndex: 1 }}>
                    <div style={{ 
                        width: '100px', 
                        height: '100px', 
                        backgroundColor: '#eafaf1', 
                        borderRadius: '50%', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        margin: '0 auto 25px',
                        boxShadow: '0 10px 25px rgba(39, 174, 96, 0.2)',
                        animation: 'bounceIn 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
                    }}>
                        <FontAwesomeIcon icon={faCheckCircle} style={{ fontSize: '4rem', color: '#27ae60' }} />
                    </div>

                <h1 style={{ margin: '0 0 15px 0', color: 'var(--text-main)', fontSize: '2.2rem' }}>{t('thankyou.title', 'شكراً لتسوقك معنا! 🎉')}</h1>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '35px', lineHeight: '1.6' }}>
                    {t('thankyou.desc', 'تم استلام طلبك بنجاح، فريقنا يقوم الآن بتجهيزه بكل حُب ليرسل إليك بأقرب وقت ممكن.')}
                    </p>
                    
                    <div style={{ 
                        backgroundColor: 'var(--hover-bg)', 
                        border: '1px dashed var(--border-color)', 
                        borderRadius: '16px', 
                        padding: '25px', 
                        marginBottom: '35px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '15px'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '15px' }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', fontWeight: 'bold' }}>{t('thankyou.order_no', 'رقم الطلب')}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <strong style={{ color: 'var(--primary-color)', fontSize: '1.5rem', letterSpacing: '1px' }}>#{orderId}</strong>
                            <button onClick={copyOrderId} style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', padding: '5px', fontSize: '1.1rem', transition: 'color 0.2s' }} title={t('thankyou.copy_order_no', 'نسخ رقم الطلب')} onMouseOver={e => e.currentTarget.style.color='var(--primary-color)'} onMouseOut={e => e.currentTarget.style.color='#888'}>
                                    <FontAwesomeIcon icon={faCopy} />
                                </button>
                            </div>
                        </div>
                        
                        {total && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '5px' }}>
                            <span style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', fontWeight: 'bold' }}>{t('thankyou.total_amount', 'المبلغ الإجمالي')}</span>
                            <strong style={{ color: 'var(--text-main)', fontSize: '1.3rem' }}>{Number(total).toLocaleString()} {t('thankyou.iqd', 'د.ع')}</strong>
                            </div>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '10px', color: '#d35400', backgroundColor: 'rgba(243, 156, 18, 0.1)', padding: '12px', borderRadius: '10px', fontSize: '1rem', fontWeight: 'bold' }}>
                        <FontAwesomeIcon icon={faTruckFast} /> {t('thankyou.preparing_shipping', 'جاري التجهيز للشحن')}
                        </div>

                        {items && items.length > 0 && (
                            <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: '15px', marginTop: '5px' }}>
                            <h4 style={{ margin: '0 0 15px 0', color: 'var(--text-secondary)', fontSize: '1.05rem', textAlign: i18n.language === 'en' ? 'left' : 'right' }}>{t('thankyou.order_items', 'محتويات الطلب:')}</h4>
                                {items.map((item, idx) => {
                                    const price = (item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : item.variant?.selling_price;
                                    const variantDetails = item.variant?.attributes ? item.variant.attributes.map(a => getLocalizedField(a, 'value') || a.value).join(' - ') : '';
                                    return (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '15px', textAlign: i18n.language === 'en' ? 'left' : 'right' }}>
                                            <img 
                                                src={sanitizeUrl(item.variant?.image_url || item.product?.image_url) || 'https://placehold.co/50x50'} 
                                            alt={getLocalizedField(item.product, 'name') || item.product?.name} 
                                                style={{ width: '65px', height: '65px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0 }} 
                                            />
                                            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                                            <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--text-main)', lineHeight: '1.4', marginBottom: '4px' }}>{getLocalizedField(item.product, 'name') || item.product?.name}</div>
                                                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                                                    {variantDetails}
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span style={{ backgroundColor: 'var(--hover-bg)', padding: '2px 10px', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-main)', border: '1px solid var(--border-color)' }}>{t('thankyou.quantity', 'الكمية:')} {item.quantity || 1}</span>
                                                <span style={{ fontWeight: 'bold', fontSize: '1.05rem', color: 'var(--text-main)' }}>{(Number(price) * item.quantity).toLocaleString()} {t('thankyou.iqd', 'د.ع')}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    
                    {/* 🎁 قسم الهدية (كود الخصم للطلب القادم) */}
                    <div style={{
                        backgroundColor: 'rgba(241, 196, 15, 0.1)',
                        border: '1px dashed #f1c40f',
                        borderRadius: '16px',
                        padding: '20px',
                        marginBottom: '30px',
                        animation: 'fadeInUp 0.8s ease-out'
                    }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#d35400', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                        <FontAwesomeIcon icon={faGift} /> {t('thankyou.gift_title', 'هدية بسيطة لك!')}
                        </h4>
                        <p style={{ margin: '0 0 15px 0', color: '#856404', fontSize: '0.95rem' }}>
                        {t('thankyou.gift_desc', 'تقديراً لثقتك بنا، استخدم الكود التالي في طلبك القادم للحصول على خصم خاص:')}
                        </p>
                        <div style={{ display: 'inline-flex', alignItems: 'center', backgroundColor: '#fff', border: '2px solid #f1c40f', borderRadius: '8px', padding: '6px 15px', gap: '10px' }}>
                            <strong style={{ fontSize: '1.3rem', color: '#d35400', letterSpacing: '2px' }}>KIDA10</strong>
                        <button onClick={() => { navigator.clipboard.writeText('KIDA10'); toast.success(t('thankyou.coupon_copied', 'تم نسخ كود الخصم! 🎁')); }} style={{ background: 'none', border: 'none', color: '#f1c40f', cursor: 'pointer', fontSize: '1.1rem' }} title={t('thankyou.copy_code', 'نسخ الكود')}>
                                <FontAwesomeIcon icon={faCopy} />
                            </button>
                        </div>
                    </div>
                    
                    <p style={{ color: '#888', fontSize: '0.95rem', marginBottom: '30px' }}>يرجى الاحتفاظ برقم الطلب لتتمكن من متابعة حالته لاحقاً من خلال حسابك.</p>
                    
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', justifyContent: 'center' }}>
                        <Link to="/" style={{ flex: 1, minWidth: '200px', padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-card)', border: '2px solid var(--primary-color)', color: 'var(--primary-color)', textDecoration: 'none', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'all 0.3s' }} onMouseOver={e => {e.currentTarget.style.backgroundColor='var(--primary-color)'; e.currentTarget.style.color='white';}} onMouseOut={e => {e.currentTarget.style.backgroundColor='var(--bg-card)'; e.currentTarget.style.color='var(--primary-color)';}}>
                            <FontAwesomeIcon icon={faHome} /> العودة للرئيسية
                        </Link>
                        <Link to="/account" style={{ flex: 1, minWidth: '200px', padding: '16px', borderRadius: '12px', background: 'linear-gradient(135deg, var(--primary-color), #ff6b6b)', color: 'white', border: 'none', textDecoration: 'none', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', boxShadow: '0 4px 15px rgba(229,142,79,0.3)', transition: 'transform 0.3s, box-shadow 0.3s' }} onMouseOver={e => {e.currentTarget.style.transform='translateY(-3px)'; e.currentTarget.style.boxShadow='0 8px 25px rgba(229,142,79,0.4)';}} onMouseOut={e => {e.currentTarget.style.transform='none'; e.currentTarget.style.boxShadow='0 4px 15px rgba(229,142,79,0.3)';}}>
                            <FontAwesomeIcon icon={faBoxOpen} /> تتبع طلبي
                        </Link>
                        <button onClick={handleShare} style={{ flex: 1, minWidth: '200px', padding: '16px', borderRadius: '12px', background: 'linear-gradient(135deg, #8e44ad, #9b59b6)', color: 'white', border: 'none', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', boxShadow: '0 4px 15px rgba(142,68,173,0.3)', transition: 'transform 0.3s, box-shadow 0.3s' }} onMouseOver={e => {e.currentTarget.style.transform='translateY(-3px)'; e.currentTarget.style.boxShadow='0 8px 25px rgba(142,68,173,0.4)';}} onMouseOut={e => {e.currentTarget.style.transform='none'; e.currentTarget.style.boxShadow='0 4px 15px rgba(142,68,173,0.3)';}}>
                            <FontAwesomeIcon icon={faShareNodes} /> شارك المتجر مع أصدقائك
                        </button>
                    </div>
                </div>
            </div>
            
            {/* أنيميشن للقفز (BounceIn) يتم حقنها برمجياً */}
            <style dangerouslySetInnerHTML={{__html: `
                @keyframes bounceIn {
                    0% { transform: scale(0.3); opacity: 0; }
                    50% { transform: scale(1.05); opacity: 1; }
                    70% { transform: scale(0.9); }
                    100% { transform: scale(1); }
                }
            `}} />
        </div>
    );
};

export default ThankYouPage;