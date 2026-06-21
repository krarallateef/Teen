import React from 'react';
import { useTranslation } from 'react-i18next';
import { Helmet } from 'react-helmet-async';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShieldAlt, faInfoCircle, faUserSecret, faLock, faHeadset, faHandshake } from '@fortawesome/free-solid-svg-icons';

const PrivacyPolicy = () => {
    const { t, i18n } = useTranslation();
    
    // تحديد اتجاه النص بناءً على اللغة
    const textAlign = i18n.language === 'en' ? 'left' : 'right';
    const direction = i18n.language === 'en' ? 'ltr' : 'rtl';

    return (
        <div className="container" style={{ direction, textAlign, padding: '40px 20px', maxWidth: '800px', lineHeight: '1.8' }}>
            <Helmet>
                <title>{t('privacy.title')} | {t('store_name', 'متجر كيدا شوب')}</title>
            </Helmet>
            
            <div style={{ textAlign: 'center', marginBottom: '40px' }}>
                <div style={{ width: '80px', height: '80px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', margin: '0 auto 20px', boxShadow: '0 10px 20px rgba(52, 152, 219, 0.1)' }}>
                    <FontAwesomeIcon icon={faShieldAlt} />
                </div>
                <h1 style={{ color: 'var(--text-main)', marginBottom: '10px' }}>{t('privacy.title')}</h1>
                <p style={{ color: 'var(--text-secondary)' }}>{t('privacy.last_updated')}</p>
            </div>

            <div className="settings-card" style={{ padding: '40px 30px', borderRadius: '24px', backgroundColor: 'var(--bg-card)', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid var(--border-color)' }}>
                <p style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '35px', textAlign, paddingBottom: '20px', borderBottom: '1px dashed var(--border-color)' }}>
                    {t('privacy.intro')}
                </p>

                <div style={{ marginBottom: '30px', textAlign }}>
                    <h3 style={{ color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                        <FontAwesomeIcon icon={faInfoCircle} /> {t('privacy.info_collection')}
                    </h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>{t('privacy.info_collection_desc')}</p>
                </div>

                <div style={{ marginBottom: '30px', textAlign }}>
                    <h3 style={{ color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                        <FontAwesomeIcon icon={faUserSecret} /> {t('privacy.how_we_use')}
                    </h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>{t('privacy.how_we_use_desc')}</p>
                </div>

                <div style={{ marginBottom: '30px', textAlign }}>
                    <h3 style={{ color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                        <FontAwesomeIcon icon={faHandshake} /> {t('privacy.info_sharing')}
                    </h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>{t('privacy.info_sharing_desc')}</p>
                </div>

                <div style={{ marginBottom: '30px', textAlign }}>
                    <h3 style={{ color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                        <FontAwesomeIcon icon={faLock} /> {t('privacy.security')}
                    </h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>{t('privacy.security_desc')}</p>
                </div>

                <div style={{ textAlign }}>
                    <h3 style={{ color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}>
                        <FontAwesomeIcon icon={faHeadset} /> {t('privacy.contact')}
                    </h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>{t('privacy.contact_desc')}</p>
                </div>
            </div>
        </div>
    );
};

export default PrivacyPolicy;
