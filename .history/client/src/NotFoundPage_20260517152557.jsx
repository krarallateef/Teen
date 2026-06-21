import React from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHome, faShoppingBag, faCompass } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { Helmet } from 'react-helmet-async';
import { LazyMotion, m } from 'framer-motion';

const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);

const NotFoundPage = () => {
    const { t, i18n } = useTranslation();
    const direction = i18n.language === 'en' ? 'ltr' : 'rtl';

    return (
        <LazyMotion features={loadFramerFeatures}>
            <m.div 
                className="container" 
                style={{ direction, padding: '80px 20px', textAlign: 'center', minHeight: '65vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
            >
                <Helmet>
                    <title>404 - {t('not_found.title', 'الصفحة غير موجودة')} | {t('store_name', 'متجر كيدا شوب')}</title>
                    <meta name="robots" content="noindex, nofollow" />
                </Helmet>

                <div style={{ position: 'relative', marginBottom: '30px' }}>
                    <h1 style={{ fontSize: 'clamp(6rem, 15vw, 10rem)', margin: 0, color: 'var(--primary-color)', opacity: 0.08, fontWeight: '900', lineHeight: 1 }}>404</h1>
                    <m.div 
                        style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: 'clamp(3rem, 8vw, 4.5rem)', color: 'var(--primary-color)' }}
                        animate={{ rotate: [0, -10, 10, -10, 0] }}
                        transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
                    >
                        <FontAwesomeIcon icon={faCompass} />
                    </m.div>
                </div>

                <h2 style={{ color: 'var(--text-main)', fontSize: 'clamp(1.5rem, 4vw, 2rem)', marginBottom: '15px' }}>
                    {t('not_found.heading', 'عذراً، لقد فقدت الطريق!')}
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '40px', maxWidth: '500px', lineHeight: '1.6' }}>
                    {t('not_found.desc', 'الصفحة التي تبحث عنها غير موجودة، ربما تم تغيير رابطها أو إزالتها. لا تقلق، يمكنك العودة واكتشاف أحدث منتجاتنا.')}
                </p>

                <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Link to="/" className="submit-button" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', margin: 0, padding: '12px 25px', borderRadius: '12px', fontWeight: 'bold' }}>
                        <FontAwesomeIcon icon={faHome} /> {t('not_found.go_home', 'العودة للرئيسية')}
                    </Link>
                    <Link to="/" className="action-button" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', margin: 0, padding: '12px 25px', borderRadius: '12px', fontWeight: 'bold', backgroundColor: 'var(--bg-card)', color: 'var(--primary-color)', border: '2px solid var(--primary-color)' }}>
                        <FontAwesomeIcon icon={faShoppingBag} /> {t('not_found.continue_shopping', 'تصفح المنتجات')}
                    </Link>
                </div>
            </m.div>
        </LazyMotion>
    );
};

export default NotFoundPage;
