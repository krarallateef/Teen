import React from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserShield, faDatabase, faLock, faCookieBite, faShieldCat } from '@fortawesome/free-solid-svg-icons';
import { Helmet } from 'react-helmet-async';

const PrivacyPolicy = () => {
    return (
        <div className="container" style={{textAlign: 'right', direction: 'rtl', padding: '40px 20px', maxWidth: '800px'}}>
            <Helmet>
                <title>سياسة الخصوصية | متجر كيدا شوب</title>
                <meta name="description" content="سياسة الخصوصية لمتجر كيدا شوب. تعرف على كيفية جمعنا واستخدامنا وحمايتنا لمعلوماتك الشخصية." />
            </Helmet>

            <div style={{ textAlign: 'center', marginBottom: '40px', animation: 'fadeInUp 0.4s ease-out' }}>
                <FontAwesomeIcon icon={faShieldCat} style={{ fontSize: '3rem', color: 'var(--primary-color)', marginBottom: '15px' }} />
                <h1 style={{ margin: 0, color: 'var(--text-main)' }}>سياسة الخصوصية</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '10px', lineHeight: '1.6', fontSize: '1.1rem' }}>نحن نولي اهتماماً كبيراً لخصوصية زوارنا وعملائنا. توضح هذه السياسة كيفية جمع واستخدام وحماية معلوماتك الشخصية بأعلى معايير الأمان.</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', transition: 'transform 0.3s', animation: 'fadeInUp 0.5s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faDatabase} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>1. جمع المعلومات</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>نقوم بجمع المعلومات التي تقدمها لنا طواعية عند التسجيل أو إتمام عملية الشراء، مثل: (الاسم، العنوان، رقم الهاتف، والبريد الإلكتروني). هذه المعلومات ضرورية لمعالجة وإيصال طلباتك بنجاح.</p>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', transition: 'transform 0.3s', animation: 'fadeInUp 0.6s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faUserShield} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>2. استخدام المعلومات</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>نستخدم معلوماتك لعدة أغراض أساسية، منها: معالجة طلباتك وتوصيلها، تحسين تجربتك في الموقع، وتقديم دعم فني متميز. كما قد نرسل لك تحديثات حول حالة الطلب أو عروض ترويجية حصرية (في حال موافقتك على ذلك).</p>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', transition: 'transform 0.3s', animation: 'fadeInUp 0.7s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(231, 76, 60, 0.1)', color: '#e74c3c', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faLock} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>3. حماية المعلومات</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>نطبق إجراءات أمنية صارمة وتقنيات متقدمة للحفاظ على سلامة معلوماتك الشخصية. نحن نلتزم بالسرية التامة ولا نقوم ببيع أو تأجير أو مشاركة معلوماتك مع أي طرف ثالث لأغراض تسويقية.</p>
                    </div>
                </div>

                <div className="settings-card" style={{ padding: '25px', display: 'flex', gap: '20px', alignItems: 'flex-start', transition: 'transform 0.3s', animation: 'fadeInUp 0.8s ease-out' }}>
                    <div style={{ width: '55px', height: '55px', backgroundColor: 'rgba(243, 156, 18, 0.1)', color: '#f39c12', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faCookieBite} />
                    </div>
                    <div>
                        <h3 style={{ marginTop: 0, color: 'var(--text-main)', marginBottom: '10px', fontSize: '1.2rem' }}>4. ملفات تعريف الارتباط (Cookies)</h3>
                        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: '1.8' }}>يستخدم موقعنا ملفات تعريف الارتباط لتحسين تجربة التصفح الخاصة بك، مثل تذكر محتويات سلة التسوق الخاصة بك وتفضيلاتك الشخصية لتقديم تجربة تسوق سلسة وسريعة في الزيارات القادمة.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PrivacyPolicy;
