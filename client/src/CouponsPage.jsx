import { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEdit, faTrash, faCheck, faTimes, faPlus } from '@fortawesome/free-solid-svg-icons';
import './App.css';

const CouponsPage = () => {
    const [coupons, setCoupons] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        id: null,
        code: '',
        discount_type: 'percentage',
        discount_value: '',
        expiry_date: '',
        usage_limit: '',
        is_active: true
    });

    useEffect(() => {
        fetchCoupons();
    }, []);

    const fetchCoupons = async () => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/coupons', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            setCoupons(data);
        } catch (error) {
            console.error('Error fetching coupons:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const url = isEditing ? `/api/coupons/${formData.id}` : '/api/coupons';
        const method = isEditing ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method: method,
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(formData)
            });
            
            if (res.ok) {
                alert(isEditing ? 'تم تحديث الكوبون' : 'تم إضافة الكوبون');
                fetchCoupons();
                resetForm();
            } else {
                alert('حدث خطأ');
            }
        } catch (error) {
            console.error('Error saving coupon:', error);
        }
    };

    const handleEdit = (coupon) => {
        setFormData({
            id: coupon.id,
            code: coupon.code,
            discount_type: coupon.discount_type,
            discount_value: coupon.discount_value,
            expiry_date: coupon.expiry_date || '',
            usage_limit: coupon.usage_limit || '',
            is_active: !!coupon.is_active
        });
        setIsEditing(true);
        window.scrollTo(0, 0);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا الكوبون؟')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/coupons/${id}`, { 
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            fetchCoupons();
        } catch (error) {
            console.error('Error deleting coupon:', error);
        }
    };

    const resetForm = () => {
        setFormData({ id: null, code: '', discount_type: 'percentage', discount_value: '', expiry_date: '', usage_limit: '', is_active: true });
        setIsEditing(false);
    };

    if (loading) return <div className="container">جاري التحميل...</div>;

    return (
        <div className="container coupons-page">
            <h1>إدارة الكوبونات 🎫</h1>

            <div className="category-form-container">
                <h2>{isEditing ? 'تعديل كوبون' : 'إضافة كوبون جديد'}</h2>
                <form onSubmit={handleSubmit} className="product-form">
                    <div className="form-group">
                        <label>رمز الكوبون (Code)</label>
                        <input type="text" value={formData.code} onChange={(e) => setFormData({...formData, code: e.target.value})} required placeholder="مثال: SAVE20" />
                    </div>
                    <div className="form-row-group">
                        <div className="form-group">
                            <label>نوع الخصم</label>
                            <select value={formData.discount_type} onChange={(e) => setFormData({...formData, discount_type: e.target.value})}>
                                <option value="percentage">نسبة مئوية (%)</option>
                                <option value="fixed">مبلغ ثابت (د.ع)</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>قيمة الخصم</label>
                            <input type="number" value={formData.discount_value} onChange={(e) => setFormData({...formData, discount_value: e.target.value})} required />
                        </div>
                    </div>
                    <div className="form-row-group">
                        <div className="form-group">
                            <label>تاريخ الانتهاء (اختياري)</label>
                            <input type="date" value={formData.expiry_date} onChange={(e) => setFormData({...formData, expiry_date: e.target.value})} />
                        </div>
                        <div className="form-group">
                            <label>حد الاستخدام (اختياري)</label>
                            <input type="number" value={formData.usage_limit} onChange={(e) => setFormData({...formData, usage_limit: e.target.value})} placeholder="عدد المرات" />
                        </div>
                    </div>
                    <div className="form-group checkbox-group">
                        <label>
                            <input type="checkbox" checked={formData.is_active} onChange={(e) => setFormData({...formData, is_active: e.target.checked})} />
                            الكوبون نشط
                        </label>
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="submit-button">{isEditing ? 'تحديث' : 'إضافة'}</button>
                        {isEditing && <button type="button" onClick={resetForm} className="action-button delete" style={{marginTop: '10px'}}>إلغاء</button>}
                    </div>
                </form>
            </div>

            <div className="coupons-list">
                <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>الرمز</th>
                            <th>الخصم</th>
                            <th>الاستخدام</th>
                            <th>الانتهاء</th>
                            <th>الحالة</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {coupons.map(coupon => (
                            <tr key={coupon.id} className={!coupon.is_active ? 'inactive-row' : ''}>
                                <td><strong>{coupon.code}</strong></td>
                                <td>{coupon.discount_value} {coupon.discount_type === 'percentage' ? '%' : 'د.ع'}</td>
                                <td>{coupon.usage_count} {coupon.usage_limit ? `/ ${coupon.usage_limit}` : ''}</td>
                                <td>{coupon.expiry_date || 'دائم'}</td>
                                <td>{coupon.is_active ? <span className="status-badge ok">نشط</span> : <span className="status-badge out">غير نشط</span>}</td>
                                <td>
                                    <button onClick={() => handleEdit(coupon)} className="action-btn-icon edit" data-tooltip="تعديل"><FontAwesomeIcon icon={faEdit} /></button>
                                    <button onClick={() => handleDelete(coupon.id)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                </div>
            </div>
        </div>
    );
};

export default CouponsPage;