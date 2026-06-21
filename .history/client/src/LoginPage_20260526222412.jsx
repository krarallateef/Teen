// t:\KIDAPro\client\src\LoginPage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLock, faArrowRight, faFingerprint, faEnvelope, faShieldAlt, faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { startAuthentication } from '@simplewebauthn/browser';
import { LazyMotion, m, AnimatePresence } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);

const LoginPage = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const [isBiometricSupported, setIsBiometricSupported] = useState(false);

    // دالة لاستخراج مسار إعادة التوجيه بشكل آمن (لمنع هجمات Open Redirect)
    const getSafeRedirectPath = () => {
        const params = new URLSearchParams(location.search);
        const path = params.get('redirect');
        // السماح فقط بالمسارات المحلية، ومنع التوجيه العكسي لصفحات الدخول لتجنب الـ Loop
        if (path && path.startsWith('/') && !path.startsWith('//') && !path.toLowerCase().includes('/login')) {
            return path;
        }
        return '/kida-secure-panel';
    };

    // خاصية التحويل التلقائي: تمنع المدير المسجل من رؤية صفحة الدخول مجدداً
    useEffect(() => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        if (token) {
            navigate(getSafeRedirectPath());
        }
    }, [navigate, location.search]);

    // التحقق من دعم المتصفح للبصمة
    useEffect(() => {
        const checkBiometricSupport = async () => {
            if (window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) {
                setIsBiometricSupported(true);
            }
        };
        checkBiometricSupport();
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const res = await fetch('/api/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
                credentials: 'include'
            });
            const data = await res.json();
            
            if (res.ok) {
                // 🛡️ خدعة أمنية: وضع نص وهمي للويب لأن التوكن الفعلي أصبح في HttpOnly Cookie
                const tokenToStore = Capacitor.isNativePlatform() ? data.token : 'SECURE_HTTP_ONLY_COOKIE_ACTIVE';
                if (rememberMe) {
                    localStorage.setItem('admin_token', tokenToStore);
                } else {
                    sessionStorage.setItem('admin_token', tokenToStore);
                }
            // توجيه المدير إلى الصفحة التي كان فيها قبل انتهاء الجلسة
            navigate(getSafeRedirectPath());
            } else {
                setError(data.message || 'فشل تسجيل الدخول');
            }
        } catch (err) {
            setError('حدث خطأ في الاتصال بالخادم');
        } finally {
            setLoading(false);
        }
    };

    const handleBiometricLogin = async () => {
        setLoading(true);
        setError('');
        try {
            // 1. طلب تحدي المصادقة من الخادم
            const res = await fetch('/api/admin/webauthn/login-request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
                credentials: 'include'
            });

            if (!res.ok) {
                 const data = await res.json();
                 throw new Error(data.message || 'فشل طلب الدخول بالبصمة.');
            }

            const options = await res.json();

            // 2. توقيع التحدي باستخدام البصمة
            const assertion = await startAuthentication(options);

            // 3. إرسال التوقيع للخادم للتحقق
            const verifyRes = await fetch('/api/admin/webauthn/login-verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ assertion, challenge: options.challenge }),
                credentials: 'include'
            });

            const data = await verifyRes.json();

            if (verifyRes.ok) {
                const tokenToStore = Capacitor.isNativePlatform() ? data.token : 'SECURE_HTTP_ONLY_COOKIE_ACTIVE';
                localStorage.setItem('admin_token', tokenToStore); // الدخول بالبصمة يتطلب "تذكرني" دائماً
            navigate(getSafeRedirectPath());
            } else {
                setError(data.message || 'فشل التحقق من البصمة.');
            }
        } catch (err) {
            setError(err.name === 'NotAllowedError' ? 'تم إلغاء عملية الدخول.' : (err.message || 'حدث خطأ أثناء محاولة الدخول بالبصمة.'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '85vh', padding: '20px' }}>
            <LazyMotion features={loadFramerFeatures}>
                {/* تأثير حركي للخلفية */}
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: -1, pointerEvents: 'none', overflow: 'hidden' }}>
                    <m.div 
                        animate={{ x: [0, 100, -100, 0], y: [0, -100, 100, 0], scale: [1, 1.5, 0.8, 1] }}
                        transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
                        style={{ position: 'absolute', top: '-10%', right: '-5%', width: '50vw', height: '50vw', background: 'radial-gradient(circle, rgba(229, 142, 79, 0.15) 0%, transparent 70%)', borderRadius: '50%', filter: 'blur(60px)' }}
                    />
                    <m.div 
                        animate={{ x: [0, -100, 100, 0], y: [0, 100, -100, 0], scale: [1, 1.5, 0.8, 1] }}
                        transition={{ repeat: Infinity, duration: 25, ease: "linear" }}
                        style={{ position: 'absolute', bottom: '-15%', left: '-10%', width: '60vw', height: '60vw', background: 'radial-gradient(circle, rgba(52, 152, 219, 0.12) 0%, transparent 70%)', borderRadius: '50%', filter: 'blur(60px)' }}
                    />
                </div>
                <m.div 
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="settings-card boutique-order-card" 
                    style={{ width: '100%', maxWidth: '420px', textAlign: 'center', padding: '40px 30px', margin: '0', border: 'none' }}
                >
                    <div style={{ width: '80px', height: '80px', backgroundColor: 'rgba(229, 142, 79, 0.1)', color: 'var(--primary-color)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: '2.5rem', boxShadow: '0 10px 25px rgba(229, 142, 79, 0.15)' }}>
                        <FontAwesomeIcon icon={faShieldAlt} />
                    </div>
                    <h2 style={{ marginBottom: '10px', color: 'var(--text-main)', fontSize: '1.6rem', fontWeight: '800' }}>
                        تسجيل دخول الإدارة
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '30px', fontSize: '0.95rem' }}>مرحباً بك مجدداً! يرجى إدخال بياناتك للمتابعة.</p>
                
                    <AnimatePresence mode="wait">
                        {error && (
                            <m.div 
                                key={error}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: [-10, 10, -10, 10, 0] }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ duration: 0.4 }}
                                className="error-message" 
                                style={{ marginBottom: '20px', padding: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', color: '#dc2626' }}
                            >
                                {error}
                            </m.div>
                        )}
                    </AnimatePresence>
                
                    <form onSubmit={handleLogin}>
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                                <FontAwesomeIcon icon={faEnvelope} className="search-icon" style={{ left: '15px', right: 'auto', color: '#999' }} />
                                <input 
                                    type="email" 
                                    id="email"
                                    name="email"
                                    autoComplete="email"
                                    value={email} 
                                    onChange={(e) => setEmail(e.target.value)} 
                                    placeholder="البريد الإلكتروني"
                                    style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', borderRadius: '12px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)' }}
                                    required
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                                <FontAwesomeIcon icon={faLock} className="search-icon" style={{ left: '15px', right: 'auto', color: '#999' }} />
                                <input 
                                    type={showPassword ? "text" : "password"} 
                                    id="password"
                                    name="password"
                                    autoComplete="current-password"
                                    value={password} 
                                    onChange={(e) => setPassword(e.target.value)} 
                                    placeholder="كلمة المرور"
                                    style={{ paddingLeft: '45px', paddingRight: '45px', textAlign: 'left', direction: 'ltr', borderRadius: '12px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)' }}
                                    required
                                />
                                <button 
                                    type="button" 
                                    onClick={() => setShowPassword(!showPassword)}
                                    style={{ position: 'absolute', right: '15px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', padding: 0, fontSize: '1.1rem' }}
                                    title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                >
                                    <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
                                </button>
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>
                                <input 
                                    type="checkbox" 
                                    checked={rememberMe} 
                                    onChange={(e) => setRememberMe(e.target.checked)} 
                                    style={{ transform: 'scale(1.2)' }}
                                />
                                تذكرني
                            </label>
                            <Link to="/forgot-password" style={{ fontSize: '0.95rem', color: 'var(--primary-color)', fontWeight: 'bold', textDecoration: 'none' }}>نسيت كلمة المرور؟</Link>
                        </div>
                        <button type="submit" className="checkout-btn" disabled={loading} style={{ width: '100%', padding: '14px', borderRadius: '50px', fontSize: '1.1rem' }}>
                            {loading ? 'جاري التحقق...' : 'تسجيل الدخول'}
                        </button>
                    </form>

                    {isBiometricSupported && (
                        <div style={{ marginTop: '25px', paddingTop: '20px', borderTop: '1px dashed var(--border-color)' }}>
                            <button onClick={handleBiometricLogin} className="checkout-btn" disabled={loading} style={{ width: '100%', padding: '14px', borderRadius: '50px', fontSize: '1.1rem', background: 'linear-gradient(135deg, #2c3e50, #34495e)', boxShadow: '0 6px 20px rgba(44, 62, 80, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                                <FontAwesomeIcon icon={faFingerprint} style={{ fontSize: '1.3rem' }} />
                                {loading ? 'جاري التحقق...' : 'الدخول بالبصمة'}
                            </button>
                            <p style={{fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '10px', padding: '0 10px'}}>
                                استخدم بصمتك للدخول السريع دون الحاجة للبريد وكلمة المرور.
                            </p>
                        </div>
                    )}
                    
                    <div style={{ marginTop: '30px' }}>
                        <button 
                            onClick={() => navigate('/')} 
                            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '8px', transition: 'color 0.2s' }}
                            onMouseEnter={(e) => e.currentTarget.style.color = 'var(--primary-color)'}
                            onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}
                        >
                            العودة للمتجر <FontAwesomeIcon icon={faArrowRight} />
                        </button>
                    </div>
                </m.div>
            </LazyMotion>
        </div>
    );
};

export default LoginPage;
