import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEnvelope, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { LazyMotion, m, AnimatePresence } from 'framer-motion';
const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);

const ForgotPasswordPage = () => {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage('');
        setError('');

        try {
            const res = await fetch('/api/admin/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });
            const data = await res.json();

            if (res.ok) {
                setMessage(data.message);
            } else {
                setError(data.message || 'حدث خطأ ما.');
            }
        } catch (err) {
            setError('فشل الاتصال بالخادم.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
            <LazyMotion features={loadFramerFeatures}>
                <m.div 
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="settings-card boutique-order-card" 
                    style={{ width: '100%', maxWidth: '400px', textAlign: 'center', padding: '40px 30px', margin: '0', border: 'none' }}
                >
                <h2 style={{ marginBottom: '20px', color: 'var(--primary-color)' }}>نسيت كلمة المرور؟ 🔒</h2>
                <p style={{ marginBottom: '20px', color: '#666' }}>أدخل بريدك الإلكتروني المسجل لاستلام رابط إعادة التعيين.</p>

                <AnimatePresence mode="wait">
                    {message && <m.div key="msg" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="success-message" style={{ marginBottom: '15px', padding: '10px', backgroundColor: '#eafaf1', border: '1px solid #a9dfbf', borderRadius: '12px', color: '#27ae60' }}>{message}</m.div>}
                    {error && (
                        <m.div 
                            key={error} 
                            initial={{ opacity: 0, x: -10 }} 
                            animate={{ opacity: 1, x: [-10, 10, -10, 10, 0] }} 
                            exit={{ opacity: 0, scale: 0.95 }} 
                            transition={{ duration: 0.4 }} 
                            className="error-message" 
                            style={{ marginBottom: '15px', padding: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', color: '#dc2626' }}
                        >{error}</m.div>
                    )}
                </AnimatePresence>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                            <FontAwesomeIcon icon={faEnvelope} className="search-icon" style={{ left: '15px', right: 'auto' }} />
                            <input 
                                type="email" 
                                value={email} 
                                onChange={(e) => setEmail(e.target.value)} 
                                placeholder="البريد الإلكتروني"
                                style={{ paddingLeft: '45px', textAlign: 'left', direction: 'ltr', borderRadius: '12px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)' }}
                                required
                                autoFocus
                            />
                        </div>
                    </div>
                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري الإرسال...' : 'إرسال الرابط'}
                    </button>
                </form>

                <div style={{ marginTop: '20px' }}>
                    <button onClick={() => window.history.back()} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '8px', transition: 'color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.color = 'var(--primary-color)'} onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}>
                        <FontAwesomeIcon icon={faArrowRight} /> العودة لتسجيل الدخول
                    </button>
                </div>
                </m.div>
            </LazyMotion>
        </div>
    );
};

export default ForgotPasswordPage;