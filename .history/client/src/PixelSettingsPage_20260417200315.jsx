// t:\KIDAPro\client\src\PixelSettingsPage.jsx
import { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFacebook, faTiktok } from '@fortawesome/free-brands-svg-icons';
import './App.css';

const PixelSettingsPage = () => {
    const [fbPixelId, setFbPixelId] = useState('');
    const [tiktokPixelId, setTiktokPixelId] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await fetch('/api/settings');
            const data = await res.json();
            if (data.facebook_pixel_id) setFbPixelId(data.facebook_pixel_id);
            if (data.tiktok_pixel_id) setTiktokPixelId(data.tiktok_pixel_id);
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: 'facebook_pixel_id', value: fbPixelId })
            });

            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: 'tiktok_pixel_id', value: tiktokPixelId })
            });

            alert('تم حفظ إعدادات البيكسل بنجاح ✅');
            window.location.reload(); // إعادة تحميل الصفحة لتفعيل الأكواد الجديدة
        } catch (error) {
            alert('فشل الحفظ ❌');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container settings-page">
            <h1>إعدادات التتبع (Pixel) 📊</h1>
            <div className="settings-card">
                <form onSubmit={handleSave}>
                    <div className="settings-section">
                        <h3><FontAwesomeIcon icon={faFacebook} /> Facebook Pixel</h3>
                        <div className="form-group">
                            <label>Facebook Pixel ID:</label>
                            <input 
                                type="text" 
                                value={fbPixelId} 
                                onChange={(e) => setFbPixelId(e.target.value)} 
                                placeholder="مثال: 123456789012345"
                            />
                            <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                                أدخل معرف بيكسل فيسبوك الخاص بك لتفعيل تتبع الزوار والأحداث.
                            </p>
                        </div>
                    </div>

                    <hr style={{ margin: '20px 0', border: '0', borderTop: '1px solid var(--border-color)' }} />

                    <div className="settings-section">
                        <h3><FontAwesomeIcon icon={faTiktok} /> TikTok Pixel</h3>
                        <div className="form-group">
                            <label>TikTok Pixel ID:</label>
                            <input 
                                type="text" 
                                value={tiktokPixelId} 
                                onChange={(e) => setTiktokPixelId(e.target.value)} 
                                placeholder="مثال: C1234567890ABCDEF"
                            />
                            <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                                أدخل معرف بيكسل تيك توك الخاص بك لتفعيل تتبع الحملات الإعلانية.
                            </p>
                        </div>
                    </div>

                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default PixelSettingsPage;
