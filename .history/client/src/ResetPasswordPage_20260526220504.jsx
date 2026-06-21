import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash, faLock } from '@fortawesome/free-solid-svg-icons';

const ResetPasswordPage = () => {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get('token');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            setError('كلمات المرور غير متطابقة.');
            return;
        }

        setLoading(true);
        setError('');
        setMessage('');

        try {
            const res = await fetch('/api/admin/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword: password })
            });
            const data = await res.json();

            if (res.ok) {
                setMessage(data.message);
                setTimeout(() => navigate('/login'), 3000);
            } else {
                setError(data.message || 'فشل إعادة التعيين.');
            }
        } catch (err) {
            setError('فشل الاتصال بالخادم.');
        } finally {
            setLoading(false);
        }
    };

    if (!token) return <div className="container error">رابط غير صالح أو مفقود.</div>;

    return (
        <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
            <div className="settings-card" style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
                <h2 style={{ marginBottom: '20px', color: 'var(--primary-color)' }}>تعيين كلمة مرور جديدة 🔑</h2>

                {message && <div className="success-message" style={{ marginBottom: '15px' }}>{message}</div>}
                {error && <div className="error-message" style={{ marginBottom: '15px' }}>{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="form-group" style={{ marginBottom: '20px' }}>
                        <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                            <FontAwesomeIcon icon={faLock} className="search-icon" style={{ left: '15px', right: 'auto', color: '#999' }} />
                            <input 
                                type={showPassword ? "text" : "password"} 
                                value={password} 
                                onChange={(e) => setPassword(e.target.value)} 
                                placeholder="كلمة المرور الجديدة"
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
                    <div className="form-group" style={{ marginBottom: '20px' }}>
                        <div className="search-input-wrapper" style={{ maxWidth: '100%' }}>
                            <FontAwesomeIcon icon={faLock} className="search-icon" style={{ left: '15px', right: 'auto', color: '#999' }} />
                            <input 
                                type={showConfirmPassword ? "text" : "password"} 
                                value={confirmPassword} 
                                onChange={(e) => setConfirmPassword(e.target.value)} 
                                placeholder="تأكيد كلمة المرور"
                                style={{ paddingLeft: '45px', paddingRight: '45px', textAlign: 'left', direction: 'ltr', borderRadius: '12px', fontSize: '1.05rem', backgroundColor: 'var(--hover-bg)' }}
                                required
                            />
                            <button 
                                type="button" 
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                style={{ position: 'absolute', right: '15px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', padding: 0, fontSize: '1.1rem' }}
                                title={showConfirmPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                            >
                                <FontAwesomeIcon icon={showConfirmPassword ? faEyeSlash : faEye} />
                            </button>
                        </div>
                    </div>
                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري التحديث...' : 'تغيير كلمة المرور'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default ResetPasswordPage;