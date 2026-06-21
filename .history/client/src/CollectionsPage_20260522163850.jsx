// t:\KIDAPro\client\src\CollectionsPage.jsx
import { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faTimes, faEye, faEyeSlash, faEdit, faTrash, faImage, faMagic } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import { compressImage, sanitizeUrl, autoTranslate } from './helpers.js';
import { toast } from 'react-toastify';

const CollectionsPage = () => {
    const [collections, setCollections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeLang, setActiveLang] = useState('ar');
    const [isTranslating, setIsTranslating] = useState(false);
    const [formData, setFormData] = useState({ name: '', name_en: '', name_ku: '', description: '', description_en: '', description_ku: '' });
    const [editingId, setEditingId] = useState(null);
    const [editFormData, setEditFormData] = useState({ name: '', name_en: '', name_ku: '', description: '', description_en: '', description_ku: '' });
    const [warehouses, setWarehouses] = useState([]);
    const [newWarehouse, setNewWarehouse] = useState('');
    const [brands, setBrands] = useState([]);
    const [newBrand, setNewBrand] = useState('');
    const [newBrandImage, setNewBrandImage] = useState('');
    const [uploadingBrandImage, setUploadingBrandImage] = useState(false);

    useEffect(() => {
        fetchCollections();
        fetchSettingsData();
    }, []);

    const fetchCollections = async () => {
        try {
            const res = await fetch('/api/collections');
            const data = await res.json();
            setCollections(data);
        } catch (error) {
            console.error('Error fetching collections:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchSettingsData = async () => {
        try {
            const res = await fetch('/api/settings');
            const data = await res.json();
            if (data.warehouses_list) {
                setWarehouses(JSON.parse(data.warehouses_list));
            }
            if (data.brands_list) {
                const parsedBrands = JSON.parse(data.brands_list);
                // دمج ذكي: تحويل النصوص القديمة إلى كائنات، والحفاظ على الكائنات الجديدة
                const formattedBrands = parsedBrands.map(b => 
                    typeof b === 'string' ? { name: b, image_url: '' } : b
                );
                setBrands(formattedBrands);
            }
        } catch (error) {
            console.error('Error fetching warehouses:', error);
        }
    };

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!formData.name.trim()) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch('/api/collections', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(formData)
            });
            setFormData({ name: '', name_en: '', name_ku: '', description: '', description_en: '', description_ku: '' });
            fetchCollections();
        } catch (error) {
            alert('فشل الإضافة');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('هل أنت متأكد؟')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/collections/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
            fetchCollections();
        } catch (error) {
            alert('فشل الحذف');
        }
    };

    const handleToggleActive = async (col) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/collections/${col.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ is_active: !col.is_active })
            });
            fetchCollections();
        } catch (error) {
            alert('فشل التحديث');
        }
    };

    const startEditing = (col) => {
        setEditingId(col.id);
        setEditFormData({
            name: col.name || '',
            name_en: col.name_en || '',
            name_ku: col.name_ku || '',
            description: col.description || '',
            description_en: col.description_en || '',
            description_ku: col.description_ku || ''
        });
    };

    const saveEdit = async () => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/collections/${editingId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(editFormData)
            });
            setEditingId(null);
            fetchCollections();
        } catch (error) {
            alert('فشل الحفظ');
        }
    };

    const moveItem = async (index, direction) => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= collections.length) return;

        const item1 = collections[index];
        const item2 = collections[targetIndex];

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch('/api/collections/reorder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    id1: item1.id, order1: item1.sort_order,
                    id2: item2.id, order2: item2.sort_order
                })
            });
            fetchCollections();
        } catch (error) {
            alert('فشل تغيير الترتيب');
        }
    };

    const saveWarehouses = async (newList) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ key: 'warehouses_list', value: JSON.stringify(newList) })
            });
            setWarehouses(newList);
        } catch (error) {
            alert('فشل حفظ المخزن');
        }
    };

    const handleAddWarehouse = async (e) => {
        e.preventDefault();
        if (!newWarehouse.trim() || warehouses.includes(newWarehouse.trim())) return;
        await saveWarehouses([...warehouses, newWarehouse.trim()]);
        setNewWarehouse('');
    };

    const handleDeleteWarehouse = async (index) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا المخزن؟ (لن يتم حذفه من المنتجات التي تستخدمه بالفعل)')) return;
        const newList = warehouses.filter((_, i) => i !== index);
        await saveWarehouses(newList);
    };

    const saveBrands = async (newList) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ key: 'brands_list', value: JSON.stringify(newList) })
            });
            setBrands(newList);
        } catch (error) {
            alert('فشل حفظ البراند');
        }
    };

    const handleBrandImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingBrandImage(true);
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
                setNewBrandImage(data.urls[0]);
            }
        } catch (error) {
            alert('فشل رفع شعار البراند');
        } finally {
            setUploadingBrandImage(false);
        }
    };

    const handleAddBrand = async (e) => {
        e.preventDefault();
        if (!newBrand.trim() || brands.some(b => b.name === newBrand.trim())) return;
        await saveBrands([...brands, { name: newBrand.trim(), image_url: newBrandImage }]);
        setNewBrand('');
        setNewBrandImage('');
    };

    const handleDeleteBrand = async (index) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا البراند؟')) return;
        const newList = brands.filter((_, i) => i !== index);
        await saveBrands(newList);
    };

    const handleAutoTranslate = async () => {
        setIsTranslating(true);
        const toastId = toast.loading('جاري الترجمة التلقائية... 🌐');
        try {
            const updates = { ...formData };
            if (updates.name) {
                if (!updates.name_en) updates.name_en = await autoTranslate(updates.name, 'en');
                if (!updates.name_ku) updates.name_ku = await autoTranslate(updates.name, 'ku');
            }
            if (updates.description) {
                if (!updates.description_en) updates.description_en = await autoTranslate(updates.description, 'en');
                if (!updates.description_ku) updates.description_ku = await autoTranslate(updates.description, 'ku');
            }
            setFormData(updates);
            toast.update(toastId, { render: 'تمت الترجمة بنجاح ✅', type: "success", isLoading: false, autoClose: 3000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة، يرجى المحاولة لاحقاً ❌', type: "error", isLoading: false, autoClose: 3000 });
        } finally {
            setIsTranslating(false);
        }
    };

    if (loading) return <div className="container">جاري التحميل...</div>;

    return (
        <div className="container collections-page">
            <h1>إدارة التصنيفات والبراندات</h1>

            <div className="add-collection-form" style={{ flexDirection: 'column', alignItems: 'center' }}>
                <div className="tabs-container" style={{ marginBottom: '15px', justifyContent: 'center', width: '100%', maxWidth: '500px' }}>
                    <button type="button" onClick={() => setActiveLang('ar')} className={`tab-btn ${activeLang === 'ar' ? 'active' : ''}`}>العربية</button>
                    <button type="button" onClick={() => setActiveLang('en')} className={`tab-btn ${activeLang === 'en' ? 'active' : ''}`} dir="ltr">English</button>
                    <button type="button" onClick={() => setActiveLang('ku')} className={`tab-btn ${activeLang === 'ku' ? 'active' : ''}`}>كوردی</button>
                    <button type="button" onClick={handleAutoTranslate} disabled={isTranslating} className="tab-btn" style={{backgroundColor: 'var(--primary-color)', color: 'white', marginRight: 'auto', padding: '5px 10px', fontSize: '0.9rem'}}>
                        <FontAwesomeIcon icon={faMagic} /> {isTranslating ? 'جاري الترجمة...' : 'ترجمة تلقائية 🌐'}
                    </button>
                </div>
                <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', maxWidth: '500px' }}>
                    {activeLang === 'ar' && <input type="text" placeholder="اسم التصنيف (عربي) *" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required />}
                    {activeLang === 'en' && <input type="text" placeholder="Collection Name (English)" value={formData.name_en} onChange={(e) => setFormData({...formData, name_en: e.target.value})} dir="ltr" />}
                    {activeLang === 'ku' && <input type="text" placeholder="ناوی پۆل (کوردی)" value={formData.name_ku} onChange={(e) => setFormData({...formData, name_ku: e.target.value})} />}
                    
                    {activeLang === 'ar' && <textarea placeholder="الوصف (اختياري)" value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} style={{padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', resize: 'vertical', minHeight: '60px', fontFamily: 'inherit'}} />}
                    {activeLang === 'en' && <textarea placeholder="Description (Optional)" value={formData.description_en} onChange={(e) => setFormData({...formData, description_en: e.target.value})} dir="ltr" style={{padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', resize: 'vertical', minHeight: '60px', fontFamily: 'inherit'}} />}
                    {activeLang === 'ku' && <textarea placeholder="وەسف (ئارەزوومەندانە)" value={formData.description_ku} onChange={(e) => setFormData({...formData, description_ku: e.target.value})} style={{padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', resize: 'vertical', minHeight: '60px', fontFamily: 'inherit'}} />}
                    
                    <button type="submit" className="submit-button small-btn" style={{width: '100%', margin: 0}}>إضافة تصنيف</button>
                </form>
            </div>

            <div className="collections-list">
                <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>الترتيب</th>
                            <th>الاسم</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {collections.map((col, index) => (
                            <tr key={col.id} className={!col.is_active ? 'inactive-row' : ''}>
                                <td>
                                    <div className="sort-controls">
                                        <button onClick={() => moveItem(index, 'up')} disabled={index === 0}>▲</button>
                                        <button onClick={() => moveItem(index, 'down')} disabled={index === collections.length - 1}>▼</button>
                                    </div>
                                </td>
                                <td>
                                    {editingId === col.id ? (
                                        <div className="edit-inline" style={{display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 0'}}>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '5px'}}>
                                                <input value={editFormData.name} onChange={(e) => setEditFormData({...editFormData, name: e.target.value})} placeholder="الاسم (عربي)" style={{width: '120px'}} />
                                                <button onClick={saveEdit} className="action-button edit" title="حفظ"><FontAwesomeIcon icon={faCheck} /></button>
                                                <button onClick={() => setEditingId(null)} className="action-button delete" title="إلغاء"><FontAwesomeIcon icon={faTimes} /></button>
                                            </div>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '5px'}}>
                                                <input value={editFormData.name_en} onChange={(e) => setEditFormData({...editFormData, name_en: e.target.value})} placeholder="English" dir="ltr" style={{width: '120px', fontSize: '0.85rem'}} />
                                                <input value={editFormData.name_ku} onChange={(e) => setEditFormData({...editFormData, name_ku: e.target.value})} placeholder="كوردی" style={{width: '120px', fontSize: '0.85rem'}} />
                                            </div>
                                            <div style={{display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '5px'}}>
                                                <textarea value={editFormData.description} onChange={(e) => setEditFormData({...editFormData, description: e.target.value})} placeholder="الوصف (عربي)" style={{width: '100%', minHeight: '40px', fontSize: '0.85rem', padding: '5px', borderRadius: '4px', border: '1px solid var(--border-color)', fontFamily: 'inherit'}} />
                                                <textarea value={editFormData.description_en} onChange={(e) => setEditFormData({...editFormData, description_en: e.target.value})} placeholder="Description (English)" dir="ltr" style={{width: '100%', minHeight: '40px', fontSize: '0.85rem', padding: '5px', borderRadius: '4px', border: '1px solid var(--border-color)', fontFamily: 'inherit'}} />
                                                <textarea value={editFormData.description_ku} onChange={(e) => setEditFormData({...editFormData, description_ku: e.target.value})} placeholder="وەسف (کوردی)" style={{width: '100%', minHeight: '40px', fontSize: '0.85rem', padding: '5px', borderRadius: '4px', border: '1px solid var(--border-color)', fontFamily: 'inherit'}} />
                                            </div>
                                        </div>
                                    ) : (
                                        <div style={{display: 'flex', flexDirection: 'column'}}>
                                            <strong>{col.name}</strong>
                                            {col.description && <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>{col.description}</span>}
                                        </div>
                                    )}
                                </td>
                                <td>
                                    <button 
                                        onClick={() => handleToggleActive(col)} 
                                        className={`action-btn-icon ${col.is_active ? 'view' : 'hide'}`}
                                        data-tooltip={col.is_active ? 'إخفاء' : 'عرض'}
                                    >
                                        <FontAwesomeIcon icon={col.is_active ? faEye : faEyeSlash} />
                                    </button>
                                    <button onClick={() => startEditing(col)} className="action-btn-icon edit" data-tooltip="تعديل"><FontAwesomeIcon icon={faEdit} /></button>
                                    <button onClick={() => handleDelete(col.id)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                </div>
            </div>

            <hr style={{ margin: '40px 0', borderTop: '1px solid var(--border-color)' }} />
            
            <h2>إدارة المخازن (لتصنيف وجرد المنتجات)</h2>
            <div className="add-collection-form">
                <form onSubmit={handleAddWarehouse}>
                    <input 
                        type="text" 
                        placeholder="اسم المخزن (مثال: المخزن الرئيسي)" 
                        value={newWarehouse}
                        onChange={(e) => setNewWarehouse(e.target.value)}
                        required
                    />
                    <button type="submit" className="submit-button small-btn">إضافة مخزن</button>
                </form>
            </div>
            <div className="collections-list">
                <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>اسم المخزن</th>
                            <th style={{width: '100px', textAlign: 'center'}}>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {warehouses.map((w, index) => (
                            <tr key={index}>
                                <td><strong>{w}</strong></td>
                                <td style={{textAlign: 'center'}}>
                                    <button onClick={() => handleDeleteWarehouse(index)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                </td>
                            </tr>
                        ))}
                        {warehouses.length === 0 && <tr><td colSpan="2" style={{textAlign: 'center', padding: '20px'}}>لا توجد مخازن مضافة بعد.</td></tr>}
                    </tbody>
                </table>
                </div>
            </div>

            <hr style={{ margin: '40px 0', borderTop: '1px solid var(--border-color)' }} />
            
            <h2>إدارة البراندات (العلامات التجارية)</h2>
            <div className="add-collection-form" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <form onSubmit={handleAddBrand} style={{ display: 'flex', flexDirection: 'column', gap: '15px', width: '100%', maxWidth: '500px' }}>
                    <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                        <input 
                            type="text" 
                            placeholder="اسم البراند (مثال: Nike)" 
                            value={newBrand}
                            onChange={(e) => setNewBrand(e.target.value)}
                            required
                            style={{ flex: 1 }}
                        />
                        <button type="submit" className="submit-button small-btn" style={{ margin: 0, width: 'auto' }}>إضافة براند</button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleBrandImageUpload} 
                            style={{ display: 'none' }}
                            id="brandImageUpload"
                        />
                        <button 
                            type="button" 
                            className="action-button view"
                            onClick={() => document.getElementById('brandImageUpload').click()}
                            style={{ margin: 0, backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', border: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', padding: '10px 15px', flex: 1, boxShadow: 'none' }}
                            disabled={uploadingBrandImage}
                        >
                            {uploadingBrandImage ? 'جاري الرفع...' : (newBrandImage ? 'تم رفع الشعار بنجاح ✅' : <><FontAwesomeIcon icon={faImage} /> رفع شعار للبراند (اختياري)</>)}
                        </button>
                        {newBrandImage && (
                            <div style={{ position: 'relative', display: 'inline-block' }}>
                                <img src={sanitizeUrl(newBrandImage)} alt="Preview" style={{ width: '45px', height: '45px', objectFit: 'contain', border: '1px solid var(--border-color)', borderRadius: '8px', backgroundColor: '#fff', padding: '2px' }} />
                                <button type="button" onClick={() => setNewBrandImage('')} className="action-btn-icon delete" style={{ position: 'absolute', top: '-8px', right: '-8px', width: '20px', height: '20px', fontSize: '0.7rem' }}><FontAwesomeIcon icon={faTimes} /></button>
                            </div>
                        )}
                    </div>
                </form>
            </div>
            <div className="collections-list">
                <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>شعار البراند</th>
                            <th>اسم البراند</th>
                            <th style={{width: '100px', textAlign: 'center'}}>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {brands.map((b, index) => (
                            <tr key={index}>
                                <td>
                                    {b.image_url ? (
                                        <img src={sanitizeUrl(b.image_url)} alt={b.name} style={{ width: '50px', height: '50px', objectFit: 'contain', borderRadius: '6px', border: '1px solid var(--border-color)', backgroundColor: '#fff', padding: '2px' }} />
                                    ) : (
                                        <span className="no-img" style={{ fontSize: '0.8rem', color: '#999' }}>بدون شعار</span>
                                    )}
                                </td>
                                <td><strong>{b.name || b}</strong></td>
                                <td style={{textAlign: 'center'}}>
                                    <button onClick={() => handleDeleteBrand(index)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                </td>
                            </tr>
                        ))}
                        {brands.length === 0 && <tr><td colSpan="3" style={{textAlign: 'center', padding: '20px'}}>لا توجد براندات مضافة بعد.</td></tr>}
                    </tbody>
                </table>
                </div>
            </div>
        </div>
    );
};

export default CollectionsPage;
