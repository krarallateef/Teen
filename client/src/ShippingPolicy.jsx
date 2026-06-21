import React from 'react';
import { useTranslation } from 'react-i18next';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTruckFast, faMapMarkedAlt, faClock, faMoneyCheckAlt, faSearchLocation } from '@fortawesome/free-solid-svg-icons';
import { Helmet } from 'react-helmet-async';

const ShippingPolicy = () => {
    const { t, i18n } = useTranslation();
    const textAlign = i18n.language === 'en' ? 'left' : 'right';
    const direction = i18n.language === 'en' ? 'ltr' : 'rtl';

    return (
        <div className="container" style={{ textAlign, direction, padding: '40px 20px', maxWidth: '800px' }}>
            <Helmet>
                <title>{t('shipping.title')} | {t('store_name', 'متجر كيدا شوب')}</title>
                <meta name="description" content={t('shipping.desc')} />
            </Helmet>

            <div style={{ textAlign: 'center', marginBottom: '40px', animation: 'fadeInUp 0.4s ease-out' }}>
                <FontAwesomeIcon icon={faTruckFast} style={{ fontSize: '3rem', color: 'var(--primary-color)', marginBottom: '15px' }} />
                <h1 style={{ margin: 0, color: 'var(--text-main)' }}>{t('shipping.title')}</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '10px', fontSize: '1.1rem' }}>{t('shipping.desc')}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.5s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faMapMarkedAlt} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>{t('shipping.areas_title')}</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>{t('shipping.areas_desc')}</p>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.6s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(243, 156, 18, 0.1)', color: '#f39c12', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faClock} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>{t('shipping.duration_title')}</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>{t('shipping.duration_desc')}</p>
                        <ul style={{ margin: '10px 0 0 0', paddingRight: '20px', color: 'var(--text-secondary)', lineHeight: '1.8' }}>
                            <li><strong>{t('shipping.baghdad')}</strong> {t('shipping.baghdad_time')}</li>
                            <li><strong>{t('shipping.other_govs')}</strong> {t('shipping.other_time')}</li>
                        </ul>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.7s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faMoneyCheckAlt} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>{t('shipping.cost_title')}</h3>
                        <p style={{ margin: '0 0 15px 0', color: 'var(--text-secondary)', lineHeight: '1.8' }}>{t('shipping.cost_desc')}</p>
                        <div style={{ backgroundColor: '#eafaf1', border: '1px solid #a3e4d7', color: '#27ae60', padding: '12px 15px', borderRadius: '8px', fontSize: '0.95rem' }}>
                            <strong>🎁 {t('shipping.special_offer')}</strong> {t('shipping.special_offer_desc')}
                        </div>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.8s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(155, 89, 182, 0.1)', color: '#9b59b6', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faSearchLocation} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>{t('shipping.track_title')}</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>{t('shipping.track_desc')}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ShippingPolicy;