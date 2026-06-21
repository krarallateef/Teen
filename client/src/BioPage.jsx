import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShoppingBag, faShareNodes, faLink } from '@fortawesome/free-solid-svg-icons';
import { faGooglePlay, faApple, faWhatsapp, faInstagram, faFacebookF, faTiktok } from '@fortawesome/free-brands-svg-icons';
import { useSettingsQuery } from './hooks/useGlobalData.js';
import { sanitizeUrl } from './helpers.js';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import { Helmet } from 'react-helmet-async';

const BioPage = () => {
    const { data: settings, isLoading } = useSettingsQuery();
    const [socials, setSocials] = useState({});

    useEffect(() => {
        if (settings) {
            setSocials({
                facebook: settings.social_facebook,
                instagram: settings.social_instagram,
                whatsapp: settings.social_whatsapp,
                tiktok: settings.social_tiktok
            });
        }
    }, [settings]);

    if (isLoading) {
        return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-body)' }}><LoadingSpinner /></div>;
    }

    const storeName = settings?.page_title || 'كيدا شوب';
    const storeDescription = settings?.seo_description || 'أرقى ملابس الأطفال الرسمية، جودة تفوق التوقعات.';
    
    // تجهيز الرابط المطلق للصورة (لضمان ظهورها عند مشاركة الرابط)
    const resolveImageUrl = (img) => {
        if (!img) return null;
        return img.startsWith('http') ? img : `https://kida-iq.app${img.startsWith('/') ? '' : '/'}${img}`;
    };
    const pageImage = resolveImageUrl(settings?.store_logo);
    const pageUrl = 'https://kida-iq.app/links';

    // تجهيز الروابط المخصصة من الإعدادات (يتم قراءتها كمصفوفة JSON)
    let customLinks = [];
    try {
        if (settings?.bio_custom_links) {
            customLinks = JSON.parse(settings.bio_custom_links);
        }
    } catch (e) {
        console.error('Error parsing custom links:', e);
    }

    // دالة مشاركة رابط الصفحة بذكاء
    const handleShare = async (e) => {
        e.preventDefault();
        try {
            if (navigator.share) {
                await navigator.share({
                    title: storeName,
                    text: 'تسوّق أحدث ملابس الأطفال من ' + storeName,
                    url: window.location.href
                });
            } else {
                try {
                    await navigator.clipboard.writeText(window.location.href);
                    toast.info('تم نسخ رابط الصفحة بنجاح! 🔗', { position: "top-center" });
                } catch (clipboardErr) {
                    toast.warning('يرجى نسخ الرابط من أعلى المتصفح لمشاركته.', { position: "top-center" });
                }
            }
        } catch (err) {
            console.error('Error sharing:', err);
        }
    };

    return (
            <div className="bio-page-container">
                <Helmet>
                    <title>{storeName} | روابط المتجر</title>
                    <meta name="description" content={storeDescription} />
                    <meta property="og:type" content="website" />
                    <meta property="og:title" content={`${storeName} | روابط المتجر`} />
                    <meta property="og:description" content={storeDescription} />
                    <meta property="og:site_name" content={storeName} />
                    {pageImage && <meta property="og:image" content={pageImage} />}
                    <meta property="og:url" content={pageUrl} />
                    <meta name="twitter:card" content="summary" />
                    <meta name="twitter:title" content={`${storeName} | روابط المتجر`} />
                    <meta name="twitter:description" content={storeDescription} />
                    {pageImage && <meta name="twitter:image" content={pageImage} />}
                    <link rel="canonical" href={pageUrl} />
                </Helmet>

                {/* كرات إضاءة متحركة في الخلفية للمسة عصرية (Glow Orbs) */}
                <div style={{ position: 'absolute', top: '-10%', left: '-10%', width: '50vw', height: '50vw', background: 'var(--primary-color)', filter: 'blur(120px)', opacity: 0.35, borderRadius: '50%', animation: 'pulse 8s infinite alternate' }}></div>
                <div style={{ position: 'absolute', bottom: '-10%', right: '-10%', width: '50vw', height: '50vw', background: '#1f2937', filter: 'blur(100px)', opacity: 0.6, borderRadius: '50%', animation: 'pulse 10s infinite alternate-reverse' }}></div>

                <div 
                    className="bio-content"
                    style={{ animation: 'fadeInUp 0.6s ease-out forwards' }}
                >
                    {/* قسم الشعار والمعلومات */}
                    <div className="bio-profile">
                         <a href="https://www.kida-iq.app/" className="bio-logo-wrapper" style={{ textDecoration: 'none' }}>
                            {settings?.store_logo ? (
                                <img src={sanitizeUrl(settings.store_logo)} alt={storeName} className="bio-logo" />
                            ) : (
                                <div className="bio-logo-placeholder">{storeName.charAt(0)}</div>
                            )}
                        </a>
                        <h1 className="bio-title">{storeName}</h1>
                        <p className="bio-subtitle">{storeDescription}</p>
                    </div>

                    {/* أزرار الروابط (التطبيقات والموقع) */}
                    <div className="bio-links">
                    {/* الروابط المخصصة (Custom Links) */}
                    {customLinks.map((link, index) => (
                        <a key={index} href={sanitizeUrl(link.url)} target="_blank" rel="noopener noreferrer" className="bio-link-btn custom">
                            <FontAwesomeIcon icon={faLink} className="bio-link-icon" />
                            {link.title}
                        </a>
                    ))}

                        <Link to="/" className="bio-link-btn primary">
                            <FontAwesomeIcon icon={faShoppingBag} className="bio-link-icon" />
                            تسوق الآن من المتجر الإلكتروني
                        </Link>
                        
                        {settings?.google_play_url && (
                            <a href={sanitizeUrl(settings.google_play_url)} target="_blank" rel="noopener noreferrer" className="bio-link-btn android">
                                <FontAwesomeIcon icon={faGooglePlay} className="bio-link-icon" />
                                تحميل تطبيق الأندرويد
                            </a>
                        )}
                        
                        {settings?.app_store_url && (
                            <a href={sanitizeUrl(settings.app_store_url)} target="_blank" rel="noopener noreferrer" className="bio-link-btn ios">
                                <FontAwesomeIcon icon={faApple} className="bio-link-icon" />
                                تحميل تطبيق الآيفون
                            </a>
                        )}

                        <a href="#" onClick={handleShare} className="bio-link-btn share">
                            <FontAwesomeIcon icon={faShareNodes} className="bio-link-icon" />
                            مشاركة رابط الصفحة
                        </a>
                    </div>

                    {/* أيقونات التواصل الاجتماعي الملونة */}
                    <div className="bio-socials">
                        {socials.whatsapp && (
                            <a href={`https://wa.me/${encodeURIComponent(socials.whatsapp)}`} target="_blank" rel="noopener noreferrer" className="bio-social-icon whatsapp" aria-label="WhatsApp">
                                <FontAwesomeIcon icon={faWhatsapp} />
                            </a>
                        )}
                        {socials.instagram && (
                            <a href={sanitizeUrl(socials.instagram)} target="_blank" rel="noopener noreferrer" className="bio-social-icon instagram" aria-label="Instagram">
                                <FontAwesomeIcon icon={faInstagram} />
                            </a>
                        )}
                        {socials.facebook && (
                            <a href={sanitizeUrl(socials.facebook)} target="_blank" rel="noopener noreferrer" className="bio-social-icon facebook" aria-label="Facebook">
                                <FontAwesomeIcon icon={faFacebookF} />
                            </a>
                        )}
                        {socials.tiktok && (
                            <a href={sanitizeUrl(socials.tiktok)} target="_blank" rel="noopener noreferrer" className="bio-social-icon tiktok" aria-label="TikTok">
                                <FontAwesomeIcon icon={faTiktok} />
                            </a>
                        )}
                    </div>
                </div>
            </div>
    );
};

export default BioPage;