import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar, faCheckCircle, faTimesCircle, faTrash, faShieldAlt } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import LoadingSpinner from './LoadingSpinner.jsx';
import { sanitizeUrl } from './helpers.js';

const AdminReviewsPage = () => {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [enlargedImage, setEnlargedImage] = useState(null);
    const [adminRole, setAdminRole] = useState(null);

    useEffect(() => {
        const fetchUserRole = async () => {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            if (token) {
                try {
                    const res = await fetch('/api/users/me', { headers: { 'Authorization': `Bearer ${token}` } });
                    if (res.ok) {
                        const data = await res.json();
                        setAdminRole(data.user?.role || 'admin');
                    }
                } catch (e) {}
            }
        };
        fetchUserRole();
        fetchReviews();
    }, []);

    const fetchReviews = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/reviews/admin', { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const data = await res.json();
                setReviews(Array.isArray(data) ? data : []);
            }
        } catch (error) {
            toast.error('فشل جلب التقييمات');
        } finally {
            setLoading(false);
        }
    };

    const toggleStatus = async (id, field, currentValue) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const newValue = currentValue ? 0 : 1;
        try {
            const payload = field === 'approve' ? { is_approved: newValue } : { is_verified: newValue };
            const res = await fetch(`/api/reviews/admin/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                setReviews(prev => prev.map(r => r.id === id ? { ...r, [field === 'approve' ? 'is_approved' : 'is_verified']: newValue } : r));
                toast.success('تم التحديث بنجاح');
            }
        } catch (error) { toast.error('خطأ في التحديث'); }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا التقييم؟')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/reviews/admin/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                setReviews(prev => prev.filter(r => r.id !== id));
                toast.success('تم الحذف');
            }
        } catch (error) { toast.error('فشل الحذف'); }
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="container admin-orders-page">
            <h1 style={{ marginBottom: '30px' }}><FontAwesomeIcon icon={faStar} /> إدارة التقييمات والمراجعات</h1>
            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>المنتج</th>
                            <th>العميل والتقييم</th>
                            <th>التعليق والصورة</th>
                            <th style={{ textAlign: 'center' }}>الحالة (نشر)</th>
                            <th style={{ textAlign: 'center' }}>مشتري موثق</th>
                            <th style={{ textAlign: 'center' }}>حذف</th>
                        </tr>
                    </thead>
                    <tbody>
                        {reviews.map(review => (
                            <tr key={review.id} style={{ backgroundColor: review.is_approved ? 'transparent' : '#fffbe6' }}>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <img src={sanitizeUrl(review.product_image) || 'https://placehold.co/40x40'} alt="" style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover' }} />
                                        <div style={{ fontSize: '0.85rem', fontWeight: 'bold', maxWidth: '150px' }}>{review.product_name}</div>
                                    </div>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{review.customer_name}</div>
                                    <div style={{ color: '#f1c40f', fontSize: '0.9rem' }}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</div>
                                </td>
                                <td>
                                    <p style={{ margin: '0 0 5px 0', fontSize: '0.9rem', maxWidth: '250px', whiteSpace: 'normal' }}>{review.comment || '-'}</p>
                                    {review.image_url && <img src={sanitizeUrl(review.image_url)} alt="مرفق" onClick={() => setEnlargedImage(review.image_url)} style={{ width: '50px', height: '50px', borderRadius: '6px', objectFit: 'cover', cursor: 'zoom-in', border: '1px solid #ccc' }} />}
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    <button onClick={() => toggleStatus(review.id, 'approve', review.is_approved)} className={`status-toggle ${review.is_approved ? 'active' : 'inactive'}`} style={{ width: '70px' }}>{review.is_approved ? 'منشور' : 'مخفي'}</button>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    <button onClick={() => toggleStatus(review.id, 'verify', review.is_verified)} className="action-btn-icon" style={{ color: review.is_verified ? '#27ae60' : '#ccc', backgroundColor: review.is_verified ? '#eafaf1' : '#f9f9f9', border: '1px solid' }} title="تغيير شارة الموثوقية"><FontAwesomeIcon icon={faShieldAlt} /></button>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    {adminRole !== 'vendor' && (
                                        <button onClick={() => handleDelete(review.id)} className="action-btn-icon delete"><FontAwesomeIcon icon={faTrash} /></button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {reviews.length === 0 && <tr><td colSpan="6" style={{ textAlign: 'center', padding: '30px' }}>لا توجد تقييمات حالياً.</td></tr>}
                    </tbody>
                </table>
            </div>
            {enlargedImage && <div className="lightbox-overlay" onClick={() => setEnlargedImage(null)}><span className="lightbox-close" onClick={() => setEnlargedImage(null)}>&times;</span><img src={sanitizeUrl(enlargedImage)} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="" /></div>}
        </div>
    );
};
export default AdminReviewsPage;