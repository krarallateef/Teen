import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faArchive, faTrashRestore, faPen, faEye, faCopy, faSearch, faShareNodes, faSpinner, faCheck, faExclamationTriangle, faMinus } from '@fortawesome/free-solid-svg-icons';
import { faInstagram, faFacebook } from '@fortawesome/free-brands-svg-icons';
import './App.css';
import LoadingSpinner from './LoadingSpinner.jsx';
import KidaSwal from './swalUtils.js';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';

const SyncToMetaButton = ({ productId, isSynced, onSyncSuccess }) => {
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSync = async () => {
        if (isSyncing || isSynced) return; 
        
        setIsSyncing(true);
        const toastId = toast.loading("جاري مزامنة المنتج مع ميتا...");
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const response = await fetch(`/api/social-sync/publish/${productId}`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (response.ok) {
                const fbStatus = data.result?.facebook ? (data.result.facebook.success ? 'نجاح' : 'فشل') : 'تخطي';
                const igStatus = data.result?.instagram ? (data.result.instagram.success ? 'نجاح' : 'فشل') : 'تخطي';

                toast.update(toastId, { 
                    render: `تمت العملية!\nفيسبوك: ${fbStatus} | إنستغرام: ${igStatus}`, 
                    type: "success", 
                    isLoading: false, 
                    autoClose: 5000 
                });

                // تحديث المؤشر في الجدول إذا نجحت إحدى المنصتين
                if (fbStatus === 'نجاح' || igStatus === 'نجاح') {
                    if (onSyncSuccess) onSyncSuccess();
                }
            } else {
                toast.update(toastId, { 
                    render: data.error || 'حدث خطأ أثناء محاولة المزامنة', 
                    type: "error", 
                    isLoading: false, 
                    autoClose: 5000 
                });
            }
        } catch (error) {
            toast.update(toastId, { 
                render: 'فشل الاتصال بالخادم', 
                type: "error", 
                isLoading: false, 
                autoClose: 3000 
            });
        } finally {
            setIsSyncing(false);
        }
    };

    if (isSynced) {
        return (
            <button 
                disabled
                className="action-btn-icon" 
                title="تم النشر مسبقاً بنجاح"
                style={{ 
                    backgroundColor: 'rgba(39, 174, 96, 0.15)',
                    border: '1px solid rgba(39, 174, 96, 0.3)',
                    color: '#27ae60',
                    cursor: 'not-allowed',
                    opacity: 0.8
                }}
            >
                <FontAwesomeIcon icon={faCheck} />
            </button>
        );
    }

    return (
        <button 
            onClick={handleSync} 
            disabled={isSyncing}
            className="action-btn-icon" 
            title="مزامنة مع فيسبوك وإنستغرام"
            style={{ 
                backgroundColor: 'rgba(24, 119, 242, 0.15)',
                border: '1px solid rgba(24, 119, 242, 0.3)',
                color: '#1877f2',
                opacity: isSyncing ? 0.5 : 1, 
                cursor: isSyncing ? 'not-allowed' : 'pointer' 
            }}
        >
            <FontAwesomeIcon icon={isSyncing ? faSpinner : faShareNodes} spin={isSyncing} />
        </button>
    );
};

const SyncStoryButton = ({ productId, platform }) => {
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSyncStory = async () => {
        if (isSyncing) return; 
        
        const platformName = platform === 'instagram' ? 'إنستغرام' : 'فيسبوك';
        const confirm = await KidaSwal.fire({
            title: `نشر ستوري ${platformName}؟`,
            text: `هل تود نشر هذا المنتج كقصة (Story) على ${platformName}؟ (القصة تختفي بعد 24 ساعة)`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، انشر',
            cancelButtonText: 'إلغاء'
        });
        if (!confirm.isConfirmed) return;
        
        setIsSyncing(true);
        const toastId = toast.loading(`جاري النشر على ${platformName}...`);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const response = await fetch(`/api/social-sync/publish-story/${productId}`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ platform })
            });
            const data = await response.json();
            if (response.ok) {
                const status = data.result?.[platform] ? (data.result[platform].success || data.result[platform].pending ? 'نجاح' : 'فشل') : 'غير مربوط';
                toast.update(toastId, { render: `تم النشر!\n${platformName}: ${status}`, type: "success", isLoading: false, autoClose: 5000 });
            } else {
                toast.update(toastId, { render: data.error || 'حدث خطأ أثناء محاولة النشر', type: "error", isLoading: false, autoClose: 5000 });
            }
        } catch (error) {
            toast.update(toastId, { render: 'فشل الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
        } finally {
            setIsSyncing(false);
        }
    };

    const isIg = platform === 'instagram';
    const bgColor = isIg ? 'rgba(225, 48, 108, 0.15)' : 'rgba(24, 119, 242, 0.15)';
    const borderColor = isIg ? 'rgba(225, 48, 108, 0.3)' : 'rgba(24, 119, 242, 0.3)';
    const color = isIg ? '#e1306c' : '#1877f2';
    const icon = isSyncing ? faSpinner : (isIg ? faInstagram : faFacebook);

    return (
        <button onClick={handleSyncStory} disabled={isSyncing} className="action-btn-icon" title={`نشر كقصة (Story) على ${isIg ? 'إنستغرام' : 'فيسبوك'} ⏱️`} style={{ backgroundColor: bgColor, border: `1px solid ${borderColor}`, color: color, opacity: isSyncing ? 0.5 : 1, cursor: isSyncing ? 'not-allowed' : 'pointer', margin: '0 2px' }}>
            <FontAwesomeIcon icon={icon} spin={isSyncing} />
        </button>
    );
};

const AdminProducts = () => {
    const [data, setData] = useState({ products: [], pagination: null });
    const [loading, setLoading] = useState(true);
    const [selectedIds, setSelectedIds] = useState([]);
    const [activeTab, setActiveTab] = useState('published'); // published, archived, trash
    const [searchTerm, setSearchTerm] = useState('');
    const [syncedIds, setSyncedIds] = useState([]);

    const fetchProducts = useCallback(async (tab, search = '') => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        let url = '/api/products/admin/all';
        const params = new URLSearchParams();

        if (tab === 'archived') params.append('archived', 'true');
        else if (tab === 'trash') params.append('trash', 'true');
        if (search) params.append('search', search);

        if (params.toString()) url += `?${params.toString()}`;

        try {
            const response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const result = await response.json();
                setData(result);

                // جلب معرفات المنتجات المنشورة مسبقاً
                try {
                    const syncRes = await fetch('/api/social-sync/synced-ids', {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (syncRes.ok) {
                        const syncData = await syncRes.json();
                        setSyncedIds(syncData.syncedIds || []);
                    }
                } catch (e) {
                    console.error("Error fetching synced ids:", e);
                }
            }
        } catch (error) {
            console.error("Error fetching products:", error);
        } finally {
            setLoading(false);
            setSelectedIds([]); // إلغاء تحديد الكل عند تغيير التبويب
        }
    }, []);

    useEffect(() => {
        const delayDebounceFn = setTimeout(() => {
            fetchProducts(activeTab, searchTerm);
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [activeTab, searchTerm, fetchProducts]);

    const handleSelectAll = (e) => {
        if (e.target.checked) {
            setSelectedIds(data.products.map(p => p.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleSelectOne = (id) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const handleRestore = async (productId) => {
        const result = await KidaSwal.fire({
            title: 'هل أنت متأكد؟',
            text: "سيتم استعادة المنتج من سلة المحذوفات.",
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، استعده',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            try {
                const response = await fetch(`/api/products/${productId}/restore-trash`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (response.ok) {
                    // ✅ التحديث اللحظي: إزالة المنتج من القائمة الحالية (سلة المحذوفات)
                    setData(prevData => ({
                        ...prevData,
                        products: prevData.products.filter(p => p.id !== productId)
                    }));
                    KidaSwal.fire('تمت الاستعادة!', 'تم استعادة المنتج بنجاح.', 'success');
                } else {
                    KidaSwal.fire('خطأ!', 'فشل استعادة المنتج.', 'error');
                }
            } catch (error) {
                KidaSwal.fire('خطأ!', 'حدث خطأ أثناء الاتصال بالخادم.', 'error');
            }
        }
    };

    const handleInventoryAdjustment = async (productId, currentStock) => {
        const { value: formValues } = await KidaSwal.fire({
            title: 'تسوية مخزن (إخراج كمية)',
            html:
                `<div style="text-align: right; font-family: Cairo; padding: 10px;">` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">نوع العملية:</label>` +
                `<select id="swal-type" class="swal2-input" style="width: 100%; margin: 0 0 15px 0; font-size: 0.9rem;">` +
                `<option value="damage">بضاعة تالفة (خسارة تشغيلية)</option>` +
                `<option value="personal">استخدام شخصي (مسحوبات مالك)</option>` +
                `</select>` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">الكمية (المتوفر: ${currentStock}):</label>` +
                `<input id="swal-qty" type="number" class="swal2-input" min="1" max="${currentStock}" value="1" style="width: 100%; margin: 0 0 15px 0;">` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">ملاحظات:</label>` +
                `<textarea id="swal-reason" class="swal2-textarea" placeholder="اذكر السبب (اختياري)..." style="width: 100%; height: 80px; margin: 0;"></textarea>` +
                `</div>`,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'تأكيد العملية',
            cancelButtonText: 'إلغاء',
            preConfirm: () => {
                const quantity = parseInt(document.getElementById('swal-qty').value);
                if (!quantity || quantity <= 0) return KidaSwal.showValidationMessage('يرجى إدخال كمية صحيحة');
                if (quantity > currentStock) return KidaSwal.showValidationMessage('الكمية أكبر من المتوفر في المخزن');
                
                return {
                    adjustmentType: document.getElementById('swal-type').value,
                    quantity: quantity,
                    reason: document.getElementById('swal-reason').value
                };
            }
        });

        if (formValues) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const toastId = toast.loading("جاري تحديث البيانات...");
            try {
                const response = await fetch(`/api/products/inventory/adjust`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ productId, ...formValues })
                });

                const resData = await response.json();
                if (response.ok) {
                    toast.update(toastId, { render: resData.message, type: "success", isLoading: false, autoClose: 3000 });
                    fetchProducts(activeTab, searchTerm);
                } else {
                    toast.update(toastId, { render: resData.error || 'فشل تسجيل العملية', type: "error", isLoading: false, autoClose: 4000 });
                }
            } catch (error) {
                toast.update(toastId, { render: 'حدث خطأ في الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
            }
        }
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;

        const isTrash = activeTab === 'trash';

        const result = await KidaSwal.fire({
            title: isTrash ? `حذف ${selectedIds.length} منتج نهائياً؟` : `حذف ${selectedIds.length} منتج؟`,
            text: isTrash ? "لن تتمكن من استعادة هذه المنتجات!" : "سيتم نقل المنتجات المحددة إلى سلة المحذوفات.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: isTrash ? 'نعم، احذفهم نهائياً' : 'نعم، انقلهم للمحذوفات',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const endpoint = isTrash ? '/api/products/bulk/force' : '/api/products/bulk';
            try {
                const response = await fetch(endpoint, {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ ids: selectedIds })
                });

                if (response.ok) {
                    // ✅ التحديث اللحظي: إزالة المنتجات المحددة من الحالة المحلية
                    setData(prevData => ({
                        ...prevData,
                        products: prevData.products.filter(p => !selectedIds.includes(p.id))
                    }));
                    setSelectedIds([]); // تفريغ قائمة التحديد
                    KidaSwal.fire('تم الحذف!', isTrash ? 'تم حذف المنتجات المحددة نهائياً.' : 'تم نقل المنتجات المحددة إلى سلة المحذوفات.', 'success');
                } else {
                    KidaSwal.fire('خطأ!', 'فشل حذف المنتجات.', 'error');
                }
            } catch (error) {
                KidaSwal.fire('خطأ!', 'حدث خطأ أثناء الاتصال بالخادم.', 'error');
            }
        }
    };

    return (
        <div className="container admin-product-list-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h1>إدارة المنتجات</h1>
                <Link to="/kida-secure-panel/products/add" className="add-product-button">
                    <FontAwesomeIcon icon={faPlus} /> إضافة منتج
                </Link>
            </div>

            <div className="tabs-container">
                <button className={`tab-btn ${activeTab === 'published' ? 'active' : ''}`} onClick={() => setActiveTab('published')}>المنتجات المنشورة</button>
                <button className={`tab-btn ${activeTab === 'archived' ? 'active' : ''}`} onClick={() => setActiveTab('archived')}>الأرشيف</button>
                <button className={`tab-btn ${activeTab === 'trash' ? 'active' : ''}`} onClick={() => setActiveTab('trash')}>سلة المحذوفات</button>
            </div>

            <div className="admin-filter-bar" style={{ justifyContent: 'space-between', marginBottom: '15px' }}>
                <div className="search-input-wrapper" style={{ maxWidth: '300px' }}>
                    <FontAwesomeIcon icon={faSearch} className="search-icon" />
                    <input 
                        type="text" 
                        placeholder="بحث بالاسم أو SKU..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="search-input"
                    />
                </div>
                {selectedIds.length > 0 && (
                    <button onClick={handleBulkDelete} className="action-button delete">
                        <FontAwesomeIcon icon={faTrash} /> حذف المحدد ({selectedIds.length})
                    </button>
                )}
            </div>

            {loading ? <LoadingSpinner /> : (
                <div className="admin-product-table-container">
                    <table className="admin-product-table">
                        <thead>
                            <tr>
                                <th>
                                    <input
                                        type="checkbox"
                                        onChange={handleSelectAll}
                                        checked={selectedIds.length === data.products.length && data.products.length > 0}
                                    />
                                </th>
                                <th>المنتج</th>
                                <th>SKU</th>
                                <th>السعر</th>
                                <th>الكمية</th>
                                <th>الحالة</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <AnimatePresence>
                            {data.products.map(product => (
                                <motion.tr
                                    key={product.id}
                                    layout
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0, x: -50, transition: { duration: 0.3 } }}
                                >
                                    <td>
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.includes(product.id)}
                                            onChange={() => handleSelectOne(product.id)}
                                        />
                                    </td>
                                    <td>
                                        <div className="product-cell-content">
                                            <img src={product.image_url || 'https://placehold.co/40x40'} alt={product.name} className="thumb-img" />
                                            <span>{product.name}</span>
                                        </div>
                                    </td>
                                    <td><span className="sku-tag">{product.variants[0]?.sku || 'N/A'}</span></td>
                                    <td>{product.variants[0]?.selling_price || 0} د.ع</td>
                                    <td>
                                        {(() => {
                                            product.total_stock = product.variants?.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) || 0;
                                            return product.total_stock;
                                        })()}
                                    </td>
                                    <td>
                                        {product.is_active ?
                                            <span className="status-badge ok">نشط</span> :
                                            <span className="status-badge low">مؤرشف</span>
                                        }
                                    </td>
                                    <td>
                                        {activeTab === 'trash' ? (
                                            <>
                                                <button onClick={() => handleRestore(product.id)} className="action-btn-icon view" title="استعادة">
                                                    <FontAwesomeIcon icon={faTrashRestore} />
                                                </button>
                                            </>
                                        ) : (
                                            <div className="product-actions-container">
                                                <button 
                                                    onClick={() => handleInventoryAdjustment(product.id, product.total_stock)} 
                                                    className="action-btn-icon edit" 
                                                    title="تسوية مخزن (تالف / شخصي)" 
                                                    style={{ backgroundColor: 'rgba(243, 156, 18, 0.15)', color: '#e67e22', border: '1px solid rgba(243, 156, 18, 0.3)', margin: '0 2px' }}
                                                >
                                                    <FontAwesomeIcon icon={faMinus} />
                                                </button>
                                        <SyncToMetaButton 
                                            productId={product.id} 
                                            isSynced={syncedIds.includes(product.id)}
                                            onSyncSuccess={() => setSyncedIds(prev => [...prev, product.id])}
                                        />
                                        <SyncStoryButton productId={product.id} platform="instagram" />
                                        <SyncStoryButton productId={product.id} platform="facebook" />
                                                <Link to={`/product/${product.slug || product.id}`} target="_blank" className="action-btn-icon view" title="عرض المنتج">
                                                    <FontAwesomeIcon icon={faEye} />
                                                </Link>
                                                <Link to={`/kida-secure-panel/products/edit/${product.id}`} className="action-btn-icon edit" title="تعديل">
                                                    <FontAwesomeIcon icon={faPen} />
                                                </Link>
                                            </div>
                                        )}
                                    </td>
                                </motion.tr>
                            ))}
                        </AnimatePresence>
                    </table>
                    {data.products.length === 0 && <p style={{ textAlign: 'center', padding: '20px' }}>لا توجد منتجات في هذا القسم.</p>}
                </div>
            )}
        </div>
    );
};

export default AdminProducts;

```

### 2. ملف `Categories.jsx` (مثال كامل مع التحديث اللحظي)

هذا الملف يعرض الأقسام ويتيح حذفها مع تحديث فوري للواجهة.

```diff