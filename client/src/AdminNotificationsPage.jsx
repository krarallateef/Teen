import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell, faPaperPlane, faImage, faLink } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import './App.css';

const AdminNotificationsPage = () => {
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [url, setUrl] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSendNotification = async (e) => {
        e.preventDefault();
        if (!title || !message) {
            toast.error('يرجى إدخال عنوان ونص الإشعار');
            return;
        }

        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const response = await fetch('/api/notifications/send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    title,
                    message,
                    url,
                    imageUrl
                })
            });

            const data = await response.json();

            if (response.ok) {
                toast.success('تم إرسال الإشعار بنجاح لجميع المشتركين! 🚀');
                setTitle('');
                setMessage('');
                setUrl('');
                setImageUrl('');
            } else {
                throw new Error(data.error || 'فشل إرسال الإشعار');
            }
        } catch (err) {
            toast.error(`خطأ: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container admin-orders-page">
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faBell} style={{ color: 'var(--primary-color)' }} /> 
                إرسال إشعارات للزبائن (Push Notifications)
            </h1>

            <div className="settings-card" style={{ maxWidth: '800px', margin: '30px auto', padding: '40px', borderRadius: '15px' }}>
                <form onSubmit={handleSendNotification} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>عنوان الإشعار *</label>
                        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: خصم 50% على تشكيلة الصيف!" required style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '1rem' }} />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>نص الإشعار *</label>
                        <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="اكتب تفاصيل العرض أو الإشعار هنا..." required rows="4" style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', resize: 'vertical', fontSize: '1rem' }}></textarea>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faLink} /> الرابط عند الضغط (اختياري)</label>
                        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="مثال: /category/صيفي" style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', direction: 'ltr', textAlign: 'left', fontSize: '1rem' }} />
                        <small style={{ color: '#666', marginTop: '5px', display: 'block' }}>سيتم توجيه الزبون لهذا الرابط داخل المتجر عند الضغط على الإشعار.</small>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faImage} /> رابط صورة كبيرة (اختياري)</label>
                        <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', direction: 'ltr', textAlign: 'left', fontSize: '1rem' }} />
                    </div>

                    <button type="submit" className="submit-button" disabled={loading} style={{ padding: '15px', fontSize: '1.1rem', borderRadius: '12px', marginTop: '10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', fontWeight: 'bold' }}>{loading ? 'جاري الإرسال...' : <><FontAwesomeIcon icon={faPaperPlane} /> إرسال الإشعار الآن</>}</button>
                </form>
            </div>
        </div>
    );
};

export default AdminNotificationsPage;