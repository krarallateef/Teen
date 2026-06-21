// t:\KIDAPro\client\src\AnnouncementPage.jsx
import React, { useState, useEffect } from 'react';
import './App.css';

const AnnouncementPage = () => {
    const [text, setText] = useState('');
    const [direction, setDirection] = useState('static');
    const [bgColor, setBgColor] = useState('#E58E4F');
    const [textColor, setTextColor] = useState('#FFFFFF');
    const [height, setHeight] = useState('40');
    const [speed, setSpeed] = useState('15'); // السرعة الافتراضية بالثواني
    const [freeShippingSuccessText, setFreeShippingSuccessText] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await fetch(`/api/settings?t=${Date.now()}`);
            const data = await res.json();
            if (data.announcement_text) setText(data.announcement_text);
            if (data.announcement_direction) setDirection(data.announcement_direction);
            if (data.announcement_bg_color) setBgColor(data.announcement_bg_color);
            if (data.announcement_text_color) setTextColor(data.announcement_text_color);
            if (data.announcement_height) setHeight(data.announcement_height);
            if (data.announcement_speed) setSpeed(data.announcement_speed);
            if (data.free_shipping_success_text) setFreeShippingSuccessText(data.free_shipping_success_text);
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const settings = {
                announcement_text: text,
                announcement_direction: direction,
                announcement_bg_color: bgColor,
                announcement_text_color: textColor,
                announcement_height: height,
                announcement_speed: speed,
                free_shipping_success_text: freeShippingSuccessText
            };

            // إرسال جميع الإعدادات دفعة واحدة لضمان الحفظ
            const promises = Object.entries(settings).map(([key, value]) => 
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key, value })
                })
            );

            await Promise.all(promises);

            alert('تم حفظ إعدادات الشريط بنجاح ✅');
            // تأخير بسيط قبل إعادة التحميل لضمان تحديث قاعدة البيانات
            setTimeout(() => {
                window.location.reload();
            }, 500);
            
        } catch (error) {
            alert('فشل الحفظ ❌');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container announcement-settings-page">
            <h1>إدارة شريط الإعلانات 📢</h1>
            
            <div className="settings-card">
                <div className="announcement-preview-container">
                    <h3>معاينة حية</h3>
                    <div 
                        className="announcement-bar-preview"
                        style={{ 
                            backgroundColor: bgColor, 
                            color: textColor,
                            height: `${height}px`,
                            borderRadius: '8px',
                            marginBottom: '20px',
                            border: '1px solid #ddd',
                            // استخدام نفس فئات الشريط الحقيقي
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}
                    >
                        <div className={`announcement-content ${direction}`} style={{ animationDuration: `${speed}s` }}>
                            <p style={{ margin: 0 }}>{text || 'نص الإعلان سيظهر هنا...'}</p>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleSave} className="announcement-form">
                    <div className="form-group">
                        <label>نص الإعلان</label>
                        <input 
                            type="text" 
                            value={text} 
                            onChange={(e) => setText(e.target.value)} 
                            placeholder="اكتب نص الإعلان هنا..."
                        />
                    </div>

                    <div className="form-group">
                        <label>نص استحقاق الشحن المجاني</label>
                        <input 
                            type="text" 
                            value={freeShippingSuccessText} 
                            onChange={(e) => setFreeShippingSuccessText(e.target.value)} 
                            placeholder="🎉 مبروك! طلبك مؤهل للشحن المجاني!"
                        />
                        <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                            يظهر هذا النص بدلاً من الإعلان عندما يتجاوز الزبون حد الشحن المجاني.
                        </p>
                    </div>

                    <div className="form-row-group">
                        <div className="form-group">
                            <label>لون الخلفية</label>
                            <div className="color-picker-wrapper">
                                <input 
                                    type="color" 
                                    value={bgColor} 
                                    onChange={(e) => setBgColor(e.target.value)} 
                                />
                                <span>{bgColor}</span>
                            </div>
                        </div>
                        <div className="form-group">
                            <label>لون النص</label>
                            <div className="color-picker-wrapper">
                                <input 
                                    type="color" 
                                    value={textColor} 
                                    onChange={(e) => setTextColor(e.target.value)} 
                                />
                                <span>{textColor}</span>
                            </div>
                        </div>
                    </div>

                    <div className="form-row-group">
                        <div className="form-group">
                            <label>ارتفاع الشريط (px)</label>
                            <input 
                                type="number" 
                                value={height} 
                                onChange={(e) => setHeight(e.target.value)} 
                                min="20"
                                max="100"
                            />
                        </div>
                        <div className="form-group">
                            <label>حركة النص</label>
                            <select value={direction} onChange={(e) => setDirection(e.target.value)}>
                                <option value="static">ثابت (بدون حركة)</option>
                                <option value="rtl">تحرك من اليمين لليسار</option>
                                <option value="ltr">تحرك من اليسار لليمين</option>
                                <option value="ttb">تحرك من الأعلى للأسفل</option>
                                <option value="btt">تحرك من الأسفل للأعلى</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>سرعة الحركة (ثواني)</label>
                            <input 
                                type="number" 
                                value={speed} 
                                onChange={(e) => setSpeed(e.target.value)} 
                                min="1"
                                max="60"
                                placeholder="كلما زاد الرقم، أصبحت الحركة أبطأ"
                            />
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

export default AnnouncementPage;
