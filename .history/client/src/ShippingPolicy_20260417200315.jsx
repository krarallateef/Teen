import React from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTruckFast, faMapMarkedAlt, faClock, faMoneyCheckAlt, faSearchLocation } from '@fortawesome/free-solid-svg-icons';
import { Helmet } from 'react-helmet-async';

const ShippingPolicy = () => {
    return (
        <div className="container" style={{textAlign: 'right', direction: 'rtl', padding: '40px 20px', maxWidth: '800px'}}>
            <Helmet>
                <title>سياسة الشحن والتوصيل | متجر كيدا شوب</title>
                <meta name="description" content="سياسة الشحن والتوصيل في متجر كيدا شوب. تعرف على مناطق التوصيل، مدة الشحن، وتكلفة التوصيل." />
            </Helmet>

            <div style={{ textAlign: 'center', marginBottom: '40px', animation: 'fadeInUp 0.4s ease-out' }}>
                <FontAwesomeIcon icon={faTruckFast} style={{ fontSize: '3rem', color: 'var(--primary-color)', marginBottom: '15px' }} />
                <h1 style={{ margin: 0, color: 'var(--text-main)' }}>سياسة الشحن والتوصيل</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '10px', fontSize: '1.1rem' }}>نحرص على تجهيز وتوصيل طلباتكم بأسرع وقت وأعلى جودة.</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.5s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faMapMarkedAlt} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>مناطق التوصيل</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>نقوم بالتوصيل إلى جميع محافظات العراق من الشمال إلى الجنوب (بغداد، البصرة، أربيل، وغيرها) لتصلك منتجاتنا أينما كنت.</p>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.6s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(243, 156, 18, 0.1)', color: '#f39c12', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faClock} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>مدة التوصيل</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>تستغرق عملية التوصيل عادةً:</p>
                        <ul style={{ margin: '10px 0 0 0', paddingRight: '20px', color: 'var(--text-secondary)', lineHeight: '1.8' }}>
                            <li><strong>محافظة بغداد:</strong> 24 - 48 ساعة.</li>
                            <li><strong>باقي المحافظات:</strong> 2 - 5 أيام عمل.</li>
                        </ul>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.7s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faMoneyCheckAlt} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>تكلفة الشحن</h3>
                        <p style={{ margin: '0 0 15px 0', color: 'var(--text-secondary)', lineHeight: '1.8' }}>تختلف تكلفة الشحن حسب المحافظة ويتم حسابها تلقائياً أثناء إتمام الطلب.</p>
                        <div style={{ backgroundColor: '#eafaf1', border: '1px solid #a3e4d7', color: '#27ae60', padding: '12px 15px', borderRadius: '8px', fontSize: '0.95rem' }}>
                            <strong>🎁 عرض خاص:</strong> احصل على شحن مجاني عند وصول مشترياتك لحد الشحن المجاني الموضح في سلة المشتريات!
                        </div>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', animation: 'fadeInUp 0.8s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(155, 89, 182, 0.1)', color: '#9b59b6', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faSearchLocation} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>تتبع الطلب</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>يمكنك تتبع حالة طلبك بسهولة من خلال صفحة "حسابي" في المتجر أو من خلال صفحة "تتبع الطلب"، أو عن طريق التواصل مع فريق الدعم الفني عبر واتساب.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ShippingPolicy;