import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faSave, faImage, faTimes } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import { compressImage, sanitizeUrl } from './helpers.js';

const FooterSettingsPage = () => {
    const [loading, setLoading] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [config, setConfig] = useState({
        about_text: '',
        show_categories: true,
        show_payment_icons: true,
        payment_image: '',
        contact_address: '',
        contact_phone: '',
        contact_email: '',
        copyright_text: '',
        quick_links: [
            { label: 'سياسة الخصوصية', url: '/privacy-policy' },
            { label: 'سياسة الشحن', url: '/shipping-policy' }
        ]
    });

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch('/api/settings');
                const data = await res.json();
                if (data.footer_config) {
                    setConfig(JSON.parse(data.footer_config));
                }
            } catch (err) { console.error(err); }
        };
        fetchSettings();
    }, []);

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ key: 'footer_config', value: JSON.stringify(config) })
            });
            alert('تم حفظ إعدادات الفوتر بنجاح ✅');
        } catch (err) {
            alert('فشل الحفظ ❌');
        } finally {
            setLoading(false);
        }
    };

    const handleLinkChange = (index, field, value) => {
        if (['__proto__', 'constructor', 'prototype'].includes(field)) return;
        const newLinks = [...config.quick_links];
        newLinks[index] = { ...newLinks[index], [field]: value };
        setConfig({ ...config, quick_links: newLinks });
    };

    const addLink = () => {
        setConfig({ ...config, quick_links: [...config.quick_links, { label: '', url: '' }] });
    };

    const removeLink = (index) => {
        const newLinks = config.quick_links.filter((_, i) => i !== index);
        setConfig({ ...config, quick_links: newLinks });
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingImage(true);
        const webpFile = await compressImage(file);
        const uploadData = new FormData();
        uploadData.append('images', webpFile);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: uploadData
            });
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                setConfig({ ...config, payment_image: data.urls[0] });
            }
        } catch (error) {
            alert('فشل رفع الصورة');
        } finally {
            setUploadingImage(false);
        }
    };

    return (
        <div className="container settings-page">
            <h1>إعدادات الفوتر (تذييل الصفحة) 🦶</h1>
            <div className="settings-card">
                <form onSubmit={handleSave}>
                    <div className="settings-section">
                        <h3>معلومات عن المتجر</h3>
                        <div className="form-group">
                            <label>نص "عن المتجر":</label>
                            <textarea 
                                value={config.about_text} 
                                onChange={(e) => setConfig({...config, about_text: e.target.value})}
                                placeholder="اكتب نبذة مختصرة عن متجرك تظهر في أسفل الموقع..."
                                style={{minHeight: '100px'}}
                            />
                        </div>
                    </div>

                    <div className="settings-section">
                        <h3>الروابط السريعة</h3>
                        <p style={{fontSize: '0.9rem', color: '#666', marginBottom: '10px'}}>أضف روابط لصفحات مهمة مثل السياسات أو صفحات خارجية.</p>
                        {config.quick_links.map((link, index) => (
                            <div key={index} className="form-row-group" style={{alignItems: 'flex-end', marginBottom: '10px'}}>
                                <div className="form-group" style={{flex: 1}}>
                                    <label>اسم الرابط</label>
                                    <input type="text" value={link.label} onChange={(e) => handleLinkChange(index, 'label', e.target.value)} placeholder="مثال: سياسة الخصوصية" />
                                </div>
                                <div className="form-group" style={{flex: 1}}>
                                    <label>الرابط (URL)</label>
                                    <input type="text" value={link.url} onChange={(e) => handleLinkChange(index, 'url', e.target.value)} dir="ltr" placeholder="/privacy-policy" />
                                </div>
                                <button type="button" onClick={() => removeLink(index)} className="action-button delete" style={{marginBottom: '15px'}}>
                                    <FontAwesomeIcon icon={faTrash} />
                                </button>
                            </div>
                        ))}
                        <button type="button" onClick={addLink} className="add-variant-button">
                            <FontAwesomeIcon icon={faPlus} /> إضافة رابط جديد
                        </button>
                    </div>

                    <div className="settings-section">
                        <h3>معلومات التواصل (تظهر في الفوتر)</h3>
                        <div className="form-group">
                            <label>العنوان:</label>
                            <input type="text" value={config.contact_address} onChange={(e) => setConfig({...config, contact_address: e.target.value})} placeholder="مثال: بغداد، المنصور" />
                        </div>
                        <div className="form-group">
                            <label>رقم الهاتف:</label>
                            <input type="text" value={config.contact_phone} onChange={(e) => setConfig({...config, contact_phone: e.target.value})} placeholder="07xxxxxxxxx" />
                        </div>
                        <div className="form-group">
                            <label>البريد الإلكتروني:</label>
                            <input type="text" value={config.contact_email} onChange={(e) => setConfig({...config, contact_email: e.target.value})} placeholder="info@kida-iq.app" />
                        </div>
                    </div>

                    <div className="settings-section">
                        <h3>إعدادات أخرى</h3>
                        <div className="form-group checkbox-group">
                            <label>
                                <input type="checkbox" checked={config.show_categories} onChange={(e) => setConfig({...config, show_categories: e.target.checked})} />
                                عرض عمود "الأقسام" تلقائياً
                            </label>
                        </div>
                        <div className="form-group checkbox-group">
                            <label>
                                <input type="checkbox" checked={config.show_payment_icons !== false} onChange={(e) => setConfig({...config, show_payment_icons: e.target.checked})} />
                                عرض أيقونات طرق الدفع (فيزا، ماستركارد، زين كاش) أسفل الفوتر
                            </label>
                        </div>
                        
                        {config.show_payment_icons !== false && (
                            <div className="form-group" style={{ padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                                <label style={{ display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>صورة وسائل الدفع المخصصة:</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                    <input 
                                        type="file" 
                                        accept="image/*" 
                                        onChange={handleImageUpload} 
                                        style={{ display: 'none' }}
                                        id="paymentImageUpload"
                                    />
                                    <button 
                                        type="button" 
                                        className="action-button view"
                                        onClick={() => document.getElementById('paymentImageUpload').click()}
                                        style={{ margin: 0, backgroundColor: '#fff', color: 'var(--text-main)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '8px' }}
                                        disabled={uploadingImage}
                                    >
                                        <FontAwesomeIcon icon={faImage} /> {uploadingImage ? 'جاري الرفع...' : 'تغيير الصورة'}
                                    </button>
                                    {config.payment_image && (
                                        <button type="button" onClick={() => setConfig({...config, payment_image: ''})} className="action-button delete" style={{ margin: 0 }}>
                                            <FontAwesomeIcon icon={faTimes} /> إزالة
                                        </button>
                                    )}
                                </div>
                                {(config.payment_image || !config.payment_image) && (
                                    <div style={{ marginTop: '15px' }}>
                                        <img 
                                            src={config.payment_image ? sanitizeUrl(config.payment_image) : '/uploads/products/1773831171803-el3my356.jpg'} 
                                            alt="Payment Methods Preview" 
                                            style={{ height: '40px', objectFit: 'contain', backgroundColor: '#fff', padding: '5px', borderRadius: '4px', border: '1px solid var(--border-color)' }} 
                                        />
                                        {!config.payment_image && <p style={{ fontSize: '0.8rem', color: '#888', marginTop: '5px', marginBottom: 0 }}>الصورة الافتراضية تظهر حالياً</p>}
                                    </div>
                                )}
                            </div>
                        )}
                        <div className="form-group">
                            <label>نص حقوق النشر:</label>
                            <input type="text" value={config.copyright_text} onChange={(e) => setConfig({...config, copyright_text: e.target.value})} placeholder="جميع الحقوق محفوظة..." />
                        </div>
                    </div>

                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default FooterSettingsPage;