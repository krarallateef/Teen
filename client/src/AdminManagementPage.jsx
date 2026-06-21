import React, { useState, useEffect } from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserTie, faPlus, faEdit, faBan, faCheckCircle, faTimes, faKey, faShieldAlt } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import KidaModal from './components/KidaModal.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';

const PERMISSIONS = [
    { id: 'manage_products', label: 'إضافة، تعديل، وحذف المنتجات' },
    { id: 'manage_categories', label: 'إضافة، تعديل، وحذف الأقسام' },
    { id: 'manage_inventory', label: 'تعديل المستودع والكميات' },
    { id: 'manage_orders', label: 'تغيير حالات الطلب' },
    { id: 'manage_settings', label: 'تعديل إعدادات المتجر' }
];

const AdminManagementPage = () => {
    const [admins, setAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [adminRole, setAdminRole] = useState(null);

    const [formData, setFormData] = useState({
        id: null,
        full_name: '',
        email: '',
        password: '',
        is_active: true,
        role: 'admin',
        permissions: [],
        phone: '',
        page_name: ''
    });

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
        fetchAdmins();
    }, []);

    const fetchAdmins = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            // ملاحظة: هذا المسار يحتاج إلى إضافة في الباك إند (server.js)
            const res = await fetch('/api/admins', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const contentType = res.headers.get("content-type");
                if (contentType && contentType.includes("application/json")) {
                    const data = await res.json();
                    setAdmins(data);
                } else {
                    throw new Error('الخادم لا يرد ببيانات صحيحة. تأكد من إعادة تشغيل الباك إند.');
                }
            } else {
                let errMsg = `خطأ ${res.status}`;
                try {
                    const errData = await res.json();
                    errMsg = errData.error || errMsg;
                } catch(e) {}
                toast.error(`خطأ من الخادم: ${errMsg}`);
            }
        } catch (error) {
            console.error('Error fetching admins:', error);
            toast.error(`فشل الاتصال بالخادم: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const openAddModal = () => {
        setFormData({ id: null, full_name: '', email: '', password: '', is_active: true, role: 'admin', permissions: [], phone: '', page_name: '' });
        setIsEditing(false);
        setIsModalOpen(true);
    };

    const openEditModal = (admin) => {
        setFormData({
            id: admin.id,
            full_name: admin.full_name || '',
            email: admin.email,
            password: '', // نترك الباسورد فارغاً، وإذا كتب فيه شيئاً يتم تغييره
            is_active: admin.is_active !== 0,
            role: admin.role || 'admin',
            permissions: admin.permissions ? JSON.parse(admin.permissions) : [],
            phone: admin.phone || '',
            page_name: admin.page_name || ''
        });
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const handlePermissionChange = (permId, checked) => {
        setFormData(prev => {
            const newPerms = checked 
                ? [...prev.permissions, permId] 
                : prev.permissions.filter(p => p !== permId);
            return { ...prev, permissions: newPerms, role: 'admin' }; // إلغاء السوبر أدمن إذا تم تعديل الصلاحيات يدوياً
        });
    };

    const handleRoleChange = (role) => {
        setFormData(prev => ({
            ...prev,
            role: role,
            permissions: role === 'super_admin' ? PERMISSIONS.map(p => p.id) : (role === 'vendor' ? [] : prev.permissions)
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        
        const url = isEditing ? `/api/admins/${formData.id}` : '/api/admins';
        const method = isEditing ? 'PUT' : 'POST';

        const payload = {
            full_name: formData.full_name,
            email: formData.email,
            is_active: formData.is_active ? 1 : 0,
            role: formData.role,
            permissions: JSON.stringify(formData.permissions),
            phone: formData.phone,
            page_name: formData.page_name
        };

        // إرسال الباسورد فقط إذا تم كتابة شيء جديد
        if (formData.password) {
            payload.password = formData.password;
        }

        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                toast.success(isEditing ? 'تم تحديث الحساب بنجاح' : 'تم إضافة الحساب بنجاح');
                setIsModalOpen(false);
                fetchAdmins();
            } else {
                const data = await res.json();
                toast.error(data.message || 'حدث خطأ أثناء الحفظ');
            }
        } catch (error) {
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setSubmitting(false);
        }
    };

    const toggleAccountStatus = async (admin) => {
        if (!window.confirm(`هل أنت متأكد من ${admin.is_active ? 'إيقاف' : 'استئناف'} هذا الحساب؟`)) return;
        
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/admins/${admin.id}/status`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ is_active: admin.is_active ? 0 : 1 })
            });
            if (res.ok) {
                toast.success('تم تغيير حالة الحساب');
                fetchAdmins();
            }
        } catch (error) {
            toast.error('حدث خطأ');
        }
    };

    if (loading) return <LoadingSpinner />;

    if (adminRole === 'vendor') {
        return (
            <div className="container" style={{ textAlign: 'center', paddingTop: '100px', direction: 'rtl' }}>
                <h2 style={{ color: '#e74c3c' }}>ليس لديك صلاحيات للوصول إلى إدارة الحسابات والصلاحيات</h2>
                <p>هذه الصفحة مخصصة لمدير النظام (Admin) فقط.</p>
            </div>
        );
    }

    return (
        <div className="container" style={{ textAlign: 'right', direction: 'rtl' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
                <h1 style={{ margin: 0 }}><FontAwesomeIcon icon={faUserTie} /> إدارة الحسابات والصلاحيات</h1>
                <button onClick={openAddModal} className="action-button edit" style={{ padding: '10px 20px', fontSize: '1rem' }}>
                    <FontAwesomeIcon icon={faPlus} /> إضافة مستخدم جديد
                </button>
            </div>

            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>الاسم</th>
                            <th>البريد الإلكتروني</th>
                            <th>رقم الهاتف</th>
                            <th>اسم الصفحة</th>
                            <th>نوع الحساب</th>
                            <th>الحالة</th>
                            <th style={{ textAlign: 'center' }}>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {admins.map(admin => (
                            <tr key={admin.id} className={!admin.is_active ? 'inactive-row' : ''}>
                                <td style={{ fontWeight: 'bold' }}>{admin.full_name || '-'}</td>
                                <td style={{ fontWeight: 'bold' }}>{admin.email}</td>
                                <td dir="ltr" style={{ textAlign: 'right' }}>{admin.phone || '-'}</td>
                                <td>{admin.page_name || '-'}</td>
                                <td>
                                    {admin.role === 'super_admin' ? (
                                        <span className="status-badge ok"><FontAwesomeIcon icon={faShieldAlt} /> كافة الصلاحيات</span>
                                    ) : admin.role === 'vendor' ? (
                                        <span className="status-badge" style={{ backgroundColor: '#fef9e7', color: '#d35400', border: '1px solid #f1c40f' }}>تاجر (Vendor)</span>
                                    ) : (
                                        <span className="status-badge" style={{ backgroundColor: '#e2e8f0', color: '#475569' }}>مخصص</span>
                                    )}
                                </td>
                                <td>
                                    <span className={`status-badge ${admin.is_active ? 'ok' : 'out'}`}>
                                        {admin.is_active ? 'نشط' : 'موقوف'}
                                    </span>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    <button onClick={() => openEditModal(admin)} className="action-btn-icon edit" data-tooltip="تعديل الحساب">
                                        <FontAwesomeIcon icon={faEdit} />
                                    </button>
                                    <button 
                                        onClick={() => toggleAccountStatus(admin)} 
                                        className={`action-btn-icon ${admin.is_active ? 'delete' : 'view'}`} 
                                        data-tooltip={admin.is_active ? "إيقاف الحساب" : "استئناف الحساب"}
                                    >
                                        <FontAwesomeIcon icon={admin.is_active ? faBan : faCheckCircle} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {admins.length === 0 && (
                            <tr><td colSpan="7" style={{ textAlign: 'center', padding: '20px' }}>لا توجد حسابات مضافة.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* نافذة الإضافة / التعديل */}
            <KidaModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={isEditing ? 'تعديل الحساب' : 'إنشاء حساب جديد'}
                icon={faUserTie}
                maxWidth="600px"
            >

                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label>الاسم الكامل (اختياري)</label>
                                <input type="text" value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} placeholder="أدخل اسم المستخدم" />
                            </div>
                            <div className="form-group">
                                <label>البريد الإلكتروني (تسجيل الدخول)</label>
                                <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} required style={{ textAlign: 'left', direction: 'ltr' }} />
                            </div>
                            <div className="form-group" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                <div>
                                    <label>رقم المستخدم (اختياري)</label>
                                    <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="مثال: 07700000000" style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', direction: 'ltr', textAlign: 'left' }} />
                                </div>
                                <div>
                                    <label>اسم صفحة المستخدم (اختياري)</label>
                                    <input type="text" value={formData.page_name} onChange={e => setFormData({...formData, page_name: e.target.value})} placeholder="اسم الصفحة التابعة" style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
                                </div>
                            </div>
                            <div className="form-group">
                                <label>كلمة المرور <FontAwesomeIcon icon={faKey} style={{ color: '#666' }} /></label>
                                <input type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} placeholder={isEditing ? "اتركه فارغاً إذا لم ترد التغيير" : "أدخل كلمة مرور قوية"} required={!isEditing} />
                            </div>

                            <div className="form-group" style={{ marginTop: '20px' }}>
                                <label style={{ fontWeight: 'bold' }}>نوع الحساب:</label>
                                <select value={formData.role} onChange={(e) => handleRoleChange(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', fontSize: '1rem', marginTop: '10px' }}>
                                    <option value="admin">مدير مخصص (Admin)</option>
                                    <option value="super_admin">مدير عام (Super Admin)</option>
                                    <option value="vendor">تاجر / بائع (Vendor)</option>
                                </select>
                            </div>

                            {formData.role === 'admin' && (
                                <div className="form-group" style={{ marginTop: '20px' }}>
                                    <h4 style={{ marginBottom: '15px' }}>تخصيص الصلاحيات:</h4>
                                    <div className="checkbox-group-vertical" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                        {PERMISSIONS.map(perm => (
                                            <label key={perm.id} className="checkbox-label" style={{ backgroundColor: 'var(--bg-body)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                                <input 
                                                    type="checkbox" 
                                                    checked={formData.permissions.includes(perm.id)}
                                                    onChange={(e) => handlePermissionChange(perm.id, e.target.checked)}
                                                />
                                                {perm.label}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="form-group" style={{ marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '15px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={formData.is_active} onChange={(e) => setFormData({...formData, is_active: e.target.checked})} style={{ transform: 'scale(1.2)' }} />
                                    <strong>الحساب نشط (يمكنه تسجيل الدخول)</strong>
                                </label>
                            </div>

                            <div style={{ marginTop: '30px', textAlign: 'left' }}>
                                <button type="submit" className="submit-button" disabled={submitting}>
                                    {submitting ? 'جاري الحفظ...' : 'حفظ بيانات الحساب'}
                                </button>
                            </div>
                        </form>
            </KidaModal>
        </div>
    );
};

export default AdminManagementPage;