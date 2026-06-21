import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEnvelope, faArrowRight } from '@fortawesome/free-solid-svg-icons';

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
            <div className="settings-card" style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
                <h2 style={{ marginBottom: '20px', color: 'var(--primary-color)' }}>نسيت كلمة المرور؟ 🔒</h2>
                <p style={{ marginBottom: '20px', color: '#666' }}>أدخل بريدك الإلكتروني المسجل لاستلام رابط إعادة التعيين.</p>

                {message && <div className="success-message" style={{ marginBottom: '15px' }}>{message}</div>}
                {error && <div className="error-message" style={{ marginBottom: '15px' }}>{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                            <FontAwesomeIcon icon={faEnvelope} className="search-icon" style={{ left: '15px', right: 'auto' }} />
                            <input 
                                type="email" 
                                value={email} 
                                onChange={(e) => setEmail(e.target.value)} 
                                placeholder="البريد الإلكتروني"
                                style={{ paddingLeft: '40px', paddingRight: '15px', textAlign: 'left' }}
                                required
                            />
                        </div>
                    </div>
                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري الإرسال...' : 'إرسال الرابط'}
                    </button>
                </form>

                <div style={{ marginTop: '20px' }}>
                    <Link to="/login" style={{ color: '#666', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                        <FontAwesomeIcon icon={faArrowRight} /> العودة لتسجيل الدخول
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default ForgotPasswordPage;