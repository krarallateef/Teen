import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFacebookF, faInstagram, faWhatsapp, faCcVisa, faCcMastercard, faTiktok, faThreads } from '@fortawesome/free-brands-svg-icons';
import { faMapMarkerAlt, faPhone, faEnvelope, faAngleLeft, faAngleRight, faMoneyBillWave } from '@fortawesome/free-solid-svg-icons';
import './App.css'; // This line is already present
import { useSettingsQuery } from './hooks/useGlobalData.js';
import { useTranslation } from 'react-i18next';

// دالة لتوليد معرف فريد للحدث (لإلغاء التكرار مع CAPI)
const generateEventId = () => 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11);

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '#';
    // السماح فقط بالروابط التي تبدأ ببروتوكولات آمنة أو المسارات النسبية للصور
    return /^(https?:\/\/|mailto:|tel:|\/)/i.test(url) ? url : '#';
};

const Footer = () => {
    const [settings, setSettings] = useState(null);
    const [socials, setSocials] = useState({});
    const location = useLocation();
    const { t, i18n } = useTranslation();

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

    const { data: settingsData, isSuccess: isSettingsSuccess } = useSettingsQuery();

    useEffect(() => {
        if (isSettingsSuccess && settingsData) {
            let footerConfig = {};
            if (settingsData.footer_config) {
                try {
                    footerConfig = JSON.parse(settingsData.footer_config);
                } catch (e) { console.error("Error parsing footer config", e); }
            }
            
            setSettings(footerConfig);
            setSocials({
                facebook: settingsData.social_facebook,
                instagram: settingsData.social_instagram,
                whatsapp: settingsData.social_whatsapp,
                tiktok: settingsData.social_tiktok,
                threads: settingsData.social_threads
            });
        }
    }, [isSettingsSuccess, settingsData]);

    const trackContact = () => {
    };

    if (!settings) return null;

    return (
        <footer className="main-footer-professional">
            <div className="footer-wave">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 320" preserveAspectRatio="none">
                        <path fill="#A3A78F" fillOpacity="1" d="M0,256L80,229.3C160,203,320,149,480,149.3C640,149,800,203,960,213.3C1120,224,1280,192,1360,176L1440,160L1440,320L1360,320C1280,320,1120,320,960,320C800,320,640,320,480,320C320,320,160,320,80,320L0,320Z"></path>
                </svg>
            </div>
            <div className="container">
                <div className="footer-grid">
                    {/* العمود 1: عن المتجر */}
                    <div className="footer-col">
                        <h3>{t('footer.about')}</h3>
                        <p className="footer-about-text" style={{ fontSize: '0.95rem', color: '#4b5563', marginBottom: '15px', lineHeight: '1.6' }}>
                            {getLocalizedField(settings, 'about_text')}
                        </p>
                    </div>

                    {/* قسم الـ QR Code الجديد */}
                    <div className="footer-col">
                        <h3>{t('footer.quick_links')}</h3>
                        <a href="https://www.kida-iq.app/links" target="_blank" rel="noopener noreferrer" className="qr-code-container">
                            <img 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent('https://www.kida-iq.app/links')}`} 
                                alt="QR Code لروابط المتجر" 
                                loading="lazy"
                            />
                            <span className="qr-code-text">{t('footer.scan_code')}</span>
                            <span className="qr-code-sub">{t('footer.download_app_desc')}</span>
                        </a>
                    </div>

                    {/* العمود 2: روابط سريعة */}
                    <div className="footer-col hide-on-mobile">
                        <h3>{t('footer.important_links')}</h3>
                        <ul className="footer-links">
                            {settings.quick_links && settings.quick_links.length > 0 ? (
                                settings.quick_links.map((link, idx) => (
                                    <li key={idx}>
                                        <Link to={link.url}><FontAwesomeIcon icon={activeLang === 'en' ? faAngleRight : faAngleLeft} /> {getLocalizedField(link, 'label')}</Link>
                                    </li>
                                ))
                            ) : (
                                <>
                                    <li><Link to="/privacy-policy"><FontAwesomeIcon icon={activeLang === 'en' ? faAngleRight : faAngleLeft} /> {t('footer.privacy_policy')}</Link></li>
                                    <li><Link to="/shipping-policy"><FontAwesomeIcon icon={activeLang === 'en' ? faAngleRight : faAngleLeft} /> {t('footer.shipping_policy')}</Link></li>
                                    <li><Link to="/account"><FontAwesomeIcon icon={activeLang === 'en' ? faAngleRight : faAngleLeft} /> {t('footer.my_account')}</Link></li>
                                </>
                            )}
                        </ul>
                    </div>

                    {/* العمود 4: تحميل التطبيق (تم نقله للمنتصف) */}
                    {(settingsData?.google_play_url || settingsData?.app_store_url) && (
                        <div className="footer-col app-download-col" style={{ textAlign: 'center' }}>
                            <h3 style={{ display: 'inline-block' }}>{t('footer.download_app')}</h3>
                            <p style={{ fontSize: '0.95rem', color: '#4b5563', marginBottom: '15px', lineHeight: '1.6' }}>
                                {t('footer.app_desc')}
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
                                {settingsData?.google_play_url && (
                                    <a href={sanitizeUrl(settingsData.google_play_url)} target="_blank" rel="noopener noreferrer" className="app-badge-link" aria-label="تحميل من جوجل بلاي">
                                        <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Get it on Google Play" />
                                    </a>
                                )}
                                {settingsData?.app_store_url && (
                                    <a href={sanitizeUrl(settingsData.app_store_url)} target="_blank" rel="noopener noreferrer" className="app-badge-link" aria-label="تحميل من آب ستور">
                                        <img src="https://upload.wikimedia.org/wikipedia/commons/3/3c/Download_on_the_App_Store_Badge.svg" alt="Download on the App Store" />
                                    </a>
                                )}
                            </div>
                        </div>
                    )}

                    {/* العمود 5: تواصل معنا */}
                    <div className="footer-col">
                        <h3>{t('footer.contact_us')}</h3>
                        <ul className="contact-list">
                            {settings.contact_address && <li><FontAwesomeIcon icon={faMapMarkerAlt} /> <span>{getLocalizedField(settings, 'contact_address')}</span></li>}
                            {settings.contact_phone && <li><FontAwesomeIcon icon={faPhone} /> <span dir="ltr">{settings.contact_phone}</span></li>}
                            {settings.contact_email && <li><FontAwesomeIcon icon={faEnvelope} /> <span>{settings.contact_email}</span></li>}
                        </ul>
                        
                        {/* أيقونات التواصل الاجتماعي للحاسوب */}
                        <div className="footer-socials">
                            {socials.whatsapp && <a href={`https://wa.me/${encodeURIComponent(socials.whatsapp)}`} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="تواصل معنا عبر واتساب" className="whatsapp"><FontAwesomeIcon icon={faWhatsapp} /></a>}
                            {socials.instagram && <a href={sanitizeUrl(socials.instagram)} target="_blank" rel="noopener noreferrer" title="Instagram" aria-label="صفحتنا على انستغرام" className="instagram"><FontAwesomeIcon icon={faInstagram} /></a>}
                            {socials.facebook && <a href={sanitizeUrl(socials.facebook)} target="_blank" rel="noopener noreferrer" title="Facebook" aria-label="صفحتنا على فيسبوك" className="facebook"><FontAwesomeIcon icon={faFacebookF} /></a>}
                            {socials.tiktok && <a href={sanitizeUrl(socials.tiktok)} target="_blank" rel="noopener noreferrer" title="TikTok" aria-label="صفحتنا على تيك توك" className="tiktok"><FontAwesomeIcon icon={faTiktok} /></a>}
                            {socials.threads && <a href={sanitizeUrl(socials.threads)} target="_blank" rel="noopener noreferrer" title="Threads" aria-label="صفحتنا على ثريدز" className="threads"><FontAwesomeIcon icon={faThreads} /></a>}
                        </div>
                        
                        {/* أزرار السوشيال ميديا المخصصة للموبايل */}
                        <div className="footer-mobile-socials">
                            {socials.whatsapp && <a href={`https://wa.me/${encodeURIComponent(socials.whatsapp)}`} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="تواصل معنا عبر واتساب" className="whatsapp"><FontAwesomeIcon icon={faWhatsapp} /></a>}
                            {socials.instagram && <a href={sanitizeUrl(socials.instagram)} target="_blank" rel="noopener noreferrer" title="Instagram" aria-label="صفحتنا على انستغرام" className="instagram"><FontAwesomeIcon icon={faInstagram} /></a>}
                            {socials.facebook && <a href={sanitizeUrl(socials.facebook)} target="_blank" rel="noopener noreferrer" title="Facebook" aria-label="صفحتنا على فيسبوك" className="facebook"><FontAwesomeIcon icon={faFacebookF} /></a>}
                            {socials.tiktok && <a href={sanitizeUrl(socials.tiktok)} target="_blank" rel="noopener noreferrer" title="TikTok" aria-label="صفحتنا على تيك توك" className="tiktok"><FontAwesomeIcon icon={faTiktok} /></a>}
                            {socials.threads && <a href={sanitizeUrl(socials.threads)} target="_blank" rel="noopener noreferrer" title="Threads" aria-label="صفحتنا على ثريدز" className="threads"><FontAwesomeIcon icon={faThreads} /></a>}
                        </div>
                        
                        {/* وسائل الدفع المتاحة */}
                        {settings.show_payment_icons !== false && (
                            <div className="payment-methods-footer" style={{ marginTop: '35px', paddingTop: '25px', borderTop: '1px dashed rgba(0,0,0,0.1)' }}>
                                <h3 style={{ marginBottom: '15px' }}>{t('footer.payment_methods')}</h3>
                                <img 
                                    className="payment-icons"
                                    src={settings.payment_image ? sanitizeUrl(settings.payment_image) : "/uploads/products/1773831171803-el3my356.jpg"} 
                                    alt="طرق الدفع الآمنة" 
                                    style={{ maxHeight: '45px', maxWidth: '100%', objectFit: 'contain', borderRadius: '6px', display: 'inline-block' }} 
                                    loading="lazy"
                                />
                            </div>
                        )}
                    </div>
                </div>
                
                <div className="footer-bottom">
                    <p style={{ margin: 0, width: '100%', textAlign: 'center' }}>&copy; {new Date().getFullYear()} {getLocalizedField(settings, 'copyright_text') || t('footer.rights_reserved')}</p>
                </div>

                {/* أيقونة واتساب العائمة لجميع الصفحات (عدا صفحة المنتج لأن لها رسالة مخصصة) */}
                {!location.pathname.startsWith('/product/') && socials.whatsapp && (
                    <a 
                        href={`https://wa.me/${encodeURIComponent(socials.whatsapp)}?text=${encodeURIComponent('مرحباً، أود الاستفسار من متجر كيدا.')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                    aria-label="زر الدعم الفني العائم عبر واتساب"
                        className="floating-whatsapp-btn"
                        onClick={trackContact} // ✅ تتبع حدث التواصل
                        title="تواصل معنا عبر واتساب"
                    >
                        <FontAwesomeIcon icon={faWhatsapp} />
                    </a>
                )}
            </div>
        </footer>
    );
};

export default Footer;