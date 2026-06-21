// t:\KIDAPro\client\src\CategoriesPage.jsx
import { useState, useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEdit, faTrash, faMagic } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import { compressImage, autoTranslate } from './helpers.js';
import { toast } from 'react-toastify';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const CategoriesPage = () => {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [activeLang, setActiveLang] = useState('ar');
    const [isTranslating, setIsTranslating] = useState(false);
    const [formData, setFormData] = useState({
        id: null,
        name: '',
        name_en: '',
        name_ku: '',
        slug: '',
        parent_id: '',
        description: '',
        description_en: '',
        description_ku: '',
        image_url: ''
    });

    const dragItem = useRef(null);
    const dragOverItem = useRef(null);
    const [draggingIndex, setDraggingIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    useEffect(() => {
        fetchCategories();
    }, []);

    const fetchCategories = async () => {
        try {
            const res = await fetch('/api/categories');
            const data = await res.json();
            setCategories(data);
        } catch (error) {
            console.error('Error fetching categories:', error);
        } finally {
            setLoading(false);
        }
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

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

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
                setFormData(prev => ({ ...prev, image_url: data.urls[0] }));
            }
        } catch (error) {
            alert('فشل رفع الصورة');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const url = isEditing ? `/api/categories/${formData.id}` : '/api/categories';
        const method = isEditing ? 'PUT' : 'POST';
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch(url, {
                method: method,
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...formData,
                    parent_id: formData.parent_id || null
                })
            });
            
            if (res.ok) {
                alert(isEditing ? 'تم تحديث القسم' : 'تم إضافة القسم');
                fetchCategories();
                resetForm();
            } else {
                alert('حدث خطأ');
            }
        } catch (error) {
            console.error('Error saving category:', error);
        }
    };

    const handleEdit = (category) => {
        setFormData({
            id: category.id,
            name: category.name || '',
            name_en: category.name_en || '',
            name_ku: category.name_ku || '',
            slug: category.slug || '',
            parent_id: category.parent_id || '',
            description: category.description || '',
            description_en: category.description_en || '',
            description_ku: category.description_ku || '',
            image_url: category.image_url || ''
        });
        setIsEditing(true);
        setActiveLang('ar');
        window.scrollTo(0, 0);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا القسم؟')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/categories/${id}`, { 
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            fetchCategories();
        } catch (error) {
            console.error('Error deleting category:', error);
        }
    };

    const resetForm = () => {
        setFormData({ id: null, name: '', name_en: '', name_ku: '', slug: '', parent_id: '', description: '', description_en: '', description_ku: '', image_url: '' });
        setIsEditing(false);
        setActiveLang('ar');
    };

    const handleDragStart = (e, index) => {
        dragItem.current = index;
        setDraggingIndex(index);
        e.dataTransfer.effectAllowed = "move";
    };

    const handleDragEnter = (e, index) => {
        dragOverItem.current = index;
        setDragOverIndex(index);
    };

    const handleDragEnd = async () => {
        setDraggingIndex(null);
        setDragOverIndex(null);

        if (dragItem.current === null || dragOverItem.current === null) return;
        if (dragItem.current === dragOverItem.current) {
            dragItem.current = null;
            dragOverItem.current = null;
            return;
        }

        const newCategories = [...categories];
        const draggedItemContent = newCategories.splice(dragItem.current, 1)[0];
        newCategories.splice(dragOverItem.current, 0, draggedItemContent);

        setCategories(newCategories);
        
        dragItem.current = null;
        dragOverItem.current = null;

        await syncReorder(newCategories);
    };

    const syncReorder = async (newOrder) => {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = newOrder.map((cat, idx) => ({ id: cat.id, sort_order: idx }));

        try {
            await fetch('/api/categories/reorder', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items: updates })
            });
        } catch (error) {
            console.error('Error reordering categories:', error);
            fetchCategories();
        }
    };

    const moveItem = async (index, direction) => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= categories.length) return;

        const newCategories = [...categories];
        [newCategories[index], newCategories[targetIndex]] = [newCategories[targetIndex], newCategories[index]];
        
        setCategories(newCategories);
        await syncReorder(newCategories);
    };

    // Helper to get category name by ID
    const getCategoryName = (id) => {
        const cat = categories.find(c => c.id === id);
        return cat ? cat.name : '-';
    };

    if (loading) return <div className="container">جاري التحميل...</div>;

    return (
        <div className="container categories-page">
            <h1>إدارة أقسام المتجر</h1>

            {/* نموذج الإضافة/التعديل */}
            <div className="category-form-container">
                <h2>{isEditing ? 'تعديل قسم' : 'إضافة قسم جديد'}</h2>
                <form onSubmit={handleSubmit} className="product-form">
                    <div className="tabs-container" style={{ marginBottom: '25px', justifyContent: 'center' }}>
                        <button type="button" onClick={() => setActiveLang('ar')} className={`tab-btn ${activeLang === 'ar' ? 'active' : ''}`}>العربية (الافتراضية)</button>
                        <button type="button" onClick={() => setActiveLang('en')} className={`tab-btn ${activeLang === 'en' ? 'active' : ''}`} dir="ltr">English</button>
                        <button type="button" onClick={() => setActiveLang('ku')} className={`tab-btn ${activeLang === 'ku' ? 'active' : ''}`}>كوردی</button>
                        <button type="button" onClick={handleAutoTranslate} disabled={isTranslating} className="tab-btn" style={{backgroundColor: 'var(--primary-color)', color: 'white', marginRight: 'auto'}}>
                            <FontAwesomeIcon icon={faMagic} /> {isTranslating ? 'جاري الترجمة...' : 'ترجمة تلقائية 🌐'}
                        </button>
                    </div>

                    <div className="form-group">
                        <label>اسم القسم {activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}</label>
                        {activeLang === 'ar' && <input type="text" name="name" value={formData.name} onChange={handleChange} required />}
                        {activeLang === 'en' && <input type="text" name="name_en" value={formData.name_en} onChange={handleChange} dir="ltr" />}
                        {activeLang === 'ku' && <input type="text" name="name_ku" value={formData.name_ku} onChange={handleChange} />}
                    </div>

                    <div className="form-group">
                        <label>الاسم اللطيف (Slug) - للروابط</label>
                        <input type="text" name="slug" value={formData.slug} onChange={handleChange} placeholder="مثال: party-dresses" style={{direction: 'ltr', textAlign: 'left'}} />
                        <p className="help-text" style={{fontSize: '0.8rem', color: '#666', marginTop: '5px'}}>يستخدم في الرابط (مثال: kida-iq.com/category/dresses). اتركه فارغاً لتوليده تلقائياً.</p>
                    </div>
                    
                    <div className="form-group">
                        <label>القسم الرئيسي (اختياري - لجعله قسماً فرعياً)</label>
                        <select name="parent_id" value={formData.parent_id} onChange={handleChange}>
                            <option value="">-- قسم رئيسي --</option>
                            {categories
                                .filter(c => c.id !== formData.id) // منع اختيار نفس القسم كأب لنفسه
                                .map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label>الوصف (SEO) {activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}</label>
                        {activeLang === 'ar' && <textarea name="description" value={formData.description} onChange={handleChange} placeholder="وصف القسم لمحركات البحث..." />}
                        {activeLang === 'en' && <textarea name="description_en" value={formData.description_en} onChange={handleChange} placeholder="Category description for search engines..." dir="ltr" />}
                        {activeLang === 'ku' && <textarea name="description_ku" value={formData.description_ku} onChange={handleChange} placeholder="وەسفی بەشەکە بۆ بزوێنەری گەڕان..." />}
                    </div>

                    <div className="form-group">
                        <label>صورة القسم</label>
                        <input type="file" onChange={handleImageUpload} accept="image/*" />
                        {formData.image_url && (
                            <div className="image-preview">
                                <img src={sanitizeUrl(formData.image_url)} alt="Preview" style={{width: '100px', marginTop: '10px'}} />
                            </div>
                        )}
                    </div>

                    <div className="form-actions">
                        <button type="submit" className="submit-button">{isEditing ? 'تحديث' : 'إضافة'}</button>
                        {isEditing && <button type="button" onClick={resetForm} className="action-button delete" style={{marginTop: '10px'}}>إلغاء</button>}
                    </div>
                </form>
            </div>

            {/* جدول الأقسام */}
            <div className="categories-list">
                <h2>قائمة الأقسام</h2>
            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>الترتيب</th>
                            <th>الصورة</th>
                            <th>الاسم</th>
                            <th>الرابط (Slug)</th>
                            <th>القسم الرئيسي</th>
                            <th>الوصف</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {categories.map((cat, index) => (
                            <tr 
                                key={cat.id}
                                draggable
                                onDragStart={(e) => handleDragStart(e, index)}
                                onDragEnter={(e) => handleDragEnter(e, index)}
                                onDragLeave={() => setDragOverIndex(null)}
                                onDragEnd={handleDragEnd}
                                onDragOver={(e) => e.preventDefault()}
                                style={{ cursor: draggingIndex === index ? 'grabbing' : 'grab' }}
                                className={`${draggingIndex === index ? 'dragging-row' : ''} ${dragOverIndex === index && draggingIndex !== index ? 'drag-over-row' : ''}`}
                            >
                                <td>
                                    <div className="sort-controls">
                                        <button onClick={() => moveItem(index, 'up')} disabled={index === 0}>▲</button>
                                        <button onClick={() => moveItem(index, 'down')} disabled={index === categories.length - 1}>▼</button>
                                    </div>
                                </td>
                                <td>
                                    {cat.image_url ? 
                                        <img src={sanitizeUrl(cat.image_url)} alt={cat.name} className="thumb-img" width="48" height="48" loading="lazy" /> : 
                                        <span className="no-img">لا توجد صورة</span>
                                    }
                                </td>
                                <td><strong>{cat.name}</strong></td>
                                <td style={{direction: 'ltr', textAlign: 'right'}}>{cat.slug || '-'}</td>
                                <td>{cat.parent_id ? <span className="badge">{getCategoryName(cat.parent_id)}</span> : <span className="status-badge ok">رئيسي</span>}</td>
                                <td>{cat.description ? cat.description.substring(0, 50) + '...' : '-'}</td>
                                <td>
                                    <button onClick={() => handleEdit(cat)} className="action-btn-icon edit" data-tooltip="تعديل"><FontAwesomeIcon icon={faEdit} /></button>
                                    <button onClick={() => handleDelete(cat.id)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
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

export default CategoriesPage;
