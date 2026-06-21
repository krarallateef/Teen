// t:\KIDAPro\client\src\InventoryPage.jsx
import React, { useState, useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSyncAlt, faBoxes, faExclamationTriangle, faTimesCircle, faSpinner, faSave, faPlus, faChevronDown, faChevronUp, faMoneyBillWave, faChartLine, faWallet, faSearch, faFilter, faTimes, faTruckLoading, faHistory, faUndo } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import KidaModal from './components/KidaModal.jsx';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.toLowerCase().startsWith('javascript:')) {
        return 'https://placehold.co/150x150?text=Invalid+Image';
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/') && !trimmed.startsWith('blob:') && !trimmed.startsWith('data:')) {
        if (!trimmed.startsWith('uploads/')) return `/uploads/${trimmed}`;
        return `/${trimmed}`;
    }
    return trimmed;
};

// مكون إدخال سريع ذكي لتحسين أداء الجداول الكبيرة (يمنع إعادة تصيير الجدول مع كل حرف)
const FastInput = ({ value, onChange, ...props }) => {
    const [localValue, setLocalValue] = useState(value ?? '');
    const isFocused = useRef(false);
    const onChangeRef = useRef(onChange);

    useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
    useEffect(() => { if (!isFocused.current) setLocalValue(value ?? ''); }, [value]);
    useEffect(() => {
        if (isFocused.current && localValue !== (value ?? '')) {
            const handler = setTimeout(() => onChangeRef.current({ target: { value: localValue } }), 400);
            return () => clearTimeout(handler);
        }
    }, [localValue, value]);

    return (
        <input 
            {...props}
            value={localValue} 
            onChange={(e) => setLocalValue(e.target.value)} 
            onFocus={(e) => { isFocused.current = true; if(props.onFocus) props.onFocus(e); }} 
            onBlur={(e) => { 
                isFocused.current = false; 
                if (localValue !== (value ?? '')) onChangeRef.current({ target: { value: localValue } });
                if(props.onBlur) props.onBlur(e);
            }} 
        />
    );
};

const InventoryPage = () => {
    const [variants, setVariants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [updating, setUpdating] = useState(null); // لتتبع العنصر الذي يتم تحديثه حالياً
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;
    const [searchTerm, setSearchTerm] = useState(''); // حالة البحث
    const [stockFilter, setStockFilter] = useState('all'); // حالة الفلتر الجديد
    const [warehouseFilter, setWarehouseFilter] = useState('all'); // فلتر المخازن
    const [uniqueWarehouses, setUniqueWarehouses] = useState([]);
    const [managedWarehouses, setManagedWarehouses] = useState([]);
    const [expandedRows, setExpandedRows] = useState([]); // حالة لتتبع الصفوف المفتوحة

    // حالات واجهة إدخال الشحنة (Shipment Receiving)
    const [isShipmentModalOpen, setIsShipmentModalOpen] = useState(false);
    const [shipmentData, setShipmentData] = useState({ trackingCode: '', items: [] });
    const [shipmentSearchTerm, setShipmentSearchTerm] = useState('');
    const [existingTrackingCodes, setExistingTrackingCodes] = useState([]);

    // حالات سجل التسويات (التوالف / الاستخدام الشخصي)
    const [isAdjustmentsModalOpen, setIsAdjustmentsModalOpen] = useState(false);
    const [adjustmentsLogs, setAdjustmentsLogs] = useState([]);
    const [loadingAdjustments, setLoadingAdjustments] = useState(false);

    useEffect(() => {
        fetchInventory();
    }, []);

    const fetchInventory = async () => {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            
            // التأكد من الرتبة أولاً لضمان عدم عرض منتجات المتجر للتاجر
            let role = 'admin';
            try {
                const userRes = await fetch('/api/users/me', { headers: { 'Authorization': `Bearer ${token}` } });
                if (userRes.ok) {
                    const userData = await userRes.json();
                    role = userData.user?.role || 'admin';
                }
            } catch(e) {}
            
            let url = role === 'vendor' ? `/api/products/vendor?t=${Date.now()}` : `/api/products/admin/all?t=${Date.now()}`;
            
            let response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.status === 403 || response.status === 404) {
                response = await fetch(`/api/products/vendor?t=${Date.now()}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            }

            if (!response.ok) throw new Error('فشل جلب بيانات المخزون');
            const data = await response.json();
            
            let products = [];
            if (data.products && Array.isArray(data.products)) {
                products = data.products;
            } else if (Array.isArray(data)) {
                products = data;
            }

            // تحويل هيكل المنتجات إلى قائمة مسطحة من المتغيرات (Variants)
            const allVariants = [];
            products.forEach(p => {
                if (p.variants && p.variants.length > 0) {
                    p.variants.forEach(v => {
                        allVariants.push({
                            ...v,
                            productName: p.name,
                            productImage: p.image_url,
                        productId: p.id,
                        settings: p.settings
                        });
                    });
                }
            });
            setVariants(allVariants);

            // فتح المنتجات التي تحتوي على متغير واحد فقط تلقائياً
            const singleVariantIds = products.filter(p => p.variants && p.variants.length === 1).map(p => p.id);
            setExpandedRows(singleVariantIds);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    // استخراج أسماء المخازن الفريدة من المتغيرات المحملة
    useEffect(() => {
        if (variants.length > 0) {
            const warehouses = new Set();
            variants.forEach(v => {
                let settingsObj = v.settings;
                if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
                if (settingsObj && settingsObj.warehouse) {
                    warehouses.add(settingsObj.warehouse);
                }
            });
            setUniqueWarehouses(Array.from(warehouses));
        }
    }, [variants]);

    // جلب قائمة المخازن المدارة من الإعدادات
    useEffect(() => {
        const fetchManagedWarehouses = async () => {
            try {
                const res = await fetch('/api/settings');
                const data = await res.json();
                if (data.warehouses_list) setManagedWarehouses(JSON.parse(data.warehouses_list));
            } catch (e) { console.error(e); }
        };
        fetchManagedWarehouses();
    }, []);

    // جلب رموز التتبع المسجلة في المصروفات للتحقق منها
    useEffect(() => {
        if (isShipmentModalOpen) {
            const fetchExpenses = async () => {
                const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
                try {
                    const res = await fetch('/api/expenses', { headers: { 'Authorization': `Bearer ${token}` } });
                    if (res.ok) {
                        const data = await res.json();
                        const expenses = Array.isArray(data) ? data : (data.results || []);
                        // ترتيب المصروفات من الأحدث إلى الأقدم بناءً على المعرف (ID)
                        const sortedExpenses = expenses.sort((a, b) => b.id - a.id);
                        // استخراج الرموز بدون تكرار في حال وجود مصروفين لنفس الشحنة
                        setExistingTrackingCodes([...new Set(sortedExpenses.map(e => e.tracking_code).filter(Boolean))]);
                    }
                } catch (e) {}
            };
            fetchExpenses();
        }
    }, [isShipmentModalOpen]);

    // دالة جلب سجل التسويات من الخادم
    const fetchAdjustmentsLogs = async () => {
        setLoadingAdjustments(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/products/inventory/adjustments', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setAdjustmentsLogs(data);
            } else {
                toast.error('فشل جلب سجل التسويات.');
            }
        } catch (e) {
            toast.error('حدث خطأ في الاتصال بالخادم');
        } finally {
            setLoadingAdjustments(false);
        }
    };

    // دالة إرجاع الكمية المسواة إلى المخزن
    const handleRestoreAdjustment = async (logId, qty) => {
        if (!window.confirm(`هل أنت متأكد من إعادة ${qty} قطعة إلى المخزن (إلغاء التسوية)؟`)) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const toastId = toast.loading("جاري الإرجاع للمخزن...");
        try {
            const res = await fetch(`/api/products/inventory/adjustments/${logId}/restore`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                toast.update(toastId, { render: 'تم إرجاع الكمية للمخزن بنجاح ✅', type: 'success', isLoading: false, autoClose: 3000 });
                fetchAdjustmentsLogs(); // تحديث السجل
                fetchInventory(); // تحديث أرقام المخزون الرئيسية
            } else {
                const errData = await res.json();
                toast.update(toastId, { render: errData.error || 'فشل الاسترجاع', type: 'error', isLoading: false, autoClose: 3000 });
            }
        } catch (e) {
            toast.update(toastId, { render: 'حدث خطأ في الاتصال', type: 'error', isLoading: false, autoClose: 3000 });
        }
    };

    const handleStockChange = (id, newQuantity) => {
        setVariants(prev => prev.map(v => 
            v.id === id ? { ...v, newStock: newQuantity } : v
        ));
    };

    const handleAddStockChange = (id, amount) => {
        setVariants(prev => prev.map(v => 
            v.id === id ? { ...v, addAmount: amount } : v
        ));
    };

    const saveStock = async (variant) => {
        const newQty = variant.newStock !== undefined ? variant.newStock : variant.stock_quantity;
        
        // لا تقم بالتحديث إذا لم تتغير القيمة
        if (newQty == variant.stock_quantity) return;

        setUpdating(variant.id);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/products/variants/${variant.id}/stock`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ stock_quantity: newQty })
            });
            
            if (!res.ok) throw new Error('فشل التحديث');
            
            // تحديث الحالة المحلية لتثبيت القيمة الجديدة وإزالة حقل التعديل المؤقت
            setVariants(prev => prev.map(v => 
                v.id === variant.id ? { ...v, stock_quantity: parseInt(newQty), newStock: undefined } : v
            ));
            
            toast.success('تم تحديث المخزون بنجاح ✅');
        } catch (err) {
            toast.error(`خطأ: ${err.message}`);
        } finally {
            setUpdating(null);
        }
    };

    const addStock = async (variant) => {
        const amountToAdd = parseInt(variant.addAmount);
        if (!amountToAdd || isNaN(amountToAdd) || amountToAdd <= 0) return;

        const newQty = parseInt(variant.stock_quantity) + amountToAdd;

        setUpdating(`add-${variant.id}`);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/products/variants/${variant.id}/stock`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ stock_quantity: newQty })
            });
            
            if (!res.ok) throw new Error('فشل التحديث');
            
            // تثبيت الكمية الجديدة وإفراغ حقل الإضافة
            setVariants(prev => prev.map(v => 
                v.id === variant.id ? { ...v, stock_quantity: newQty, addAmount: '', newStock: undefined } : v
            ));
            
            toast.success(`تم إضافة ${amountToAdd} قطعة بنجاح! الإجمالي الجديد: ${newQty} 📦`);
        } catch (err) {
            toast.error(`خطأ: ${err.message}`);
        } finally {
            setUpdating(null);
        }
    };

    // حساب الإحصائيات
    const totalItems = variants.reduce((acc, v) => acc + parseInt(v.stock_quantity || 0), 0);
    const lowStockCount = variants.filter(v => v.stock_quantity <= 2 && v.stock_quantity > 0).length;
    const outOfStockCount = variants.filter(v => v.stock_quantity === 0).length;
    const totalInventoryCost = variants.reduce((acc, v) => acc + (parseInt(v.stock_quantity || 0) * parseFloat(v.cost_price || 0)), 0);
    const totalExpectedSales = variants.reduce((acc, v) => {
        const price = (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price;
        return acc + (parseInt(v.stock_quantity || 0) * parseFloat(price || 0));
    }, 0);
    const expectedNetProfit = totalExpectedSales - totalInventoryCost;

    // فلترة المنتجات قبل حساب الصفحات
    const filteredVariants = variants.filter(v => {
        if (stockFilter === 'out') return v.stock_quantity === 0;
        if (stockFilter === 'low') return v.stock_quantity > 0 && v.stock_quantity <= 2;
        return true;
    }).filter(v => {
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            const matchName = v.productName && v.productName.toLowerCase().includes(term);
            const matchSku = v.sku && v.sku.toLowerCase().includes(term);
            return matchName || matchSku;
        }
        return true;
    }).filter(v => {
        if (warehouseFilter !== 'all') {
            let settingsObj = v.settings;
            if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
            return settingsObj?.warehouse === warehouseFilter;
        }
        return true;
    });

    // التجميع حسب المنتج (Grouping by Product)
    const productGroupsMap = new Map();
    filteredVariants.forEach(v => {
        if (!productGroupsMap.has(v.productId)) {
            productGroupsMap.set(v.productId, {
                productId: v.productId,
                productName: v.productName,
                productImage: v.productImage,
                sku: v.sku, // نأخذ أول SKU كمرجع
                variants: [],
                totalStock: 0,
                settings: v.settings
            });
        }
        const group = productGroupsMap.get(v.productId);
        group.variants.push(v);
        group.totalStock += parseInt(v.stock_quantity) || 0;
    });

    const productGroups = Array.from(productGroupsMap.values());

    // Pagination Logic
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentProductGroups = productGroups.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(productGroups.length / itemsPerPage);

    // دوال الشحنة (Shipments)
    const addVariantToShipment = (variant) => {
        if (shipmentData.items.find(i => i.variantId === variant.id)) return toast.warning('المنتج موجود مسبقاً في قائمة الشحنة');
        
        const variantDetails = variant.attributes && variant.attributes.length > 0 ? variant.attributes.map(a => a.value).join(' - ') : 'الافتراضي';

        setShipmentData(prev => ({
            ...prev,
            items: [...prev.items, { 
                variantId: variant.id, 
                productName: variant.productName, 
                variantDetails: variantDetails,
                sku: variant.sku,
                image: variant.image_url || variant.productImage,
                qty: 1, 
                cost: variant.cost_price || 0, 
                price: variant.selling_price || 0 
            }]
        }));
        setShipmentSearchTerm(''); // تفريغ البحث
    };

    const submitShipment = async () => {
        if (!shipmentData.trackingCode) return toast.error('يرجى إدخال رمز تتبع الشحنة.');
        if (!existingTrackingCodes.includes(shipmentData.trackingCode)) return toast.error('رمز تتبع الشحنة غير موجود في سجل المصروفات.');
        if (shipmentData.items.length === 0) return toast.error('يرجى إضافة منتجات للشحنة.');

        // التحقق من أن جميع الكميات المدخلة صالحة
        const invalidItem = shipmentData.items.find(item => !item.qty || isNaN(item.qty) || item.qty <= 0);
        if (invalidItem) {
            return toast.error(`يرجى التأكد من إدخال كمية صحيحة للمنتج: ${invalidItem.productName}`);
        }

        setUpdating('shipment');
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/products/shipments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(shipmentData)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || data.error || 'فشل توثيق الشحنة');
            
            toast.success('تم توثيق وصول هذه الدفعة وتحديث المخزون بنجاح ✅');
            setIsShipmentModalOpen(false);
            setShipmentData({ trackingCode: '', items: [] });
            fetchInventory(); // تحديث الجدول تلقائياً
        } catch (err) {
            toast.error(`خطأ: ${err.message}`);
        } finally {
            setUpdating(null);
        }
    };

    if (loading) return <LoadingSpinner />;
    if (error) return <div className="container error">{error}</div>;

    const toggleRow = (id) => {
        setExpandedRows(prev => prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]);
    };

    return (
        <div className="container inventory-page">
            <div className="page-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0 }}>إدارة المخزون</h2>
                    <button onClick={() => { setIsAdjustmentsModalOpen(true); fetchAdjustmentsLogs(); }} className="action-button edit" style={{ margin: 0, padding: '8px 15px', fontSize: '0.95rem', backgroundColor: '#f39c12', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FontAwesomeIcon icon={faHistory} /> سجل التسويات
                    </button>
                    <button onClick={() => setIsShipmentModalOpen(true)} className="action-button" style={{ margin: 0, padding: '8px 15px', fontSize: '0.95rem', backgroundColor: '#8e44ad', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FontAwesomeIcon icon={faTruckLoading} /> إدخال شحنة بضاعة جديدة (متقدم)
                    </button>
                </div>
                <button className="refresh-btn" onClick={fetchInventory} data-tooltip="تحديث البيانات">
                    <FontAwesomeIcon icon={faSyncAlt} />
                </button>
            </div>
            
            {/* بطاقات الملخص */}
            <div className="inventory-summary">
                <div className="summary-card total">
                    <div className="icon-wrapper"><FontAwesomeIcon icon={faBoxes} /></div>
                    <div className="summary-info">
                        <h3>إجمالي القطع</h3>
                        <p>{totalItems}</p>
                    </div>
                </div>
                <div className="summary-card" style={{ borderBottomColor: '#9b59b6' }}>
                    <div className="icon-wrapper" style={{ backgroundColor: '#f4ecf7', color: '#9b59b6' }}><FontAwesomeIcon icon={faMoneyBillWave} /></div>
                    <div className="summary-info">
                        <h3>تكلفة المخزن</h3>
                        <p>{totalInventoryCost.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
                    </div>
                </div>
                <div className="summary-card" style={{ borderBottomColor: '#2ecc71' }}>
                    <div className="icon-wrapper" style={{ backgroundColor: '#eafaf1', color: '#27ae60' }}><FontAwesomeIcon icon={faChartLine} /></div>
                    <div className="summary-info">
                        <h3>المبيعات المتوقعة</h3>
                        <p>{totalExpectedSales.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
                    </div>
                </div>
                <div className="summary-card" style={{ borderBottomColor: '#f39c12' }}>
                    <div className="icon-wrapper" style={{ backgroundColor: '#fef9e7', color: '#f39c12' }}><FontAwesomeIcon icon={faWallet} /></div>
                    <div className="summary-info">
                        <h3>صافي الربح المتوقع</h3>
                        <p>{expectedNetProfit.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
                    </div>
                </div>
            </div>

            {/* شريط الفلترة الذكي */}
            <div className="admin-filter-section" style={{ backgroundColor: 'var(--bg-card)', padding: '25px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 20px rgba(0,0,0,0.04)', marginBottom: '25px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '15px', flexWrap: 'wrap', gap: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '12px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>
                            <FontAwesomeIcon icon={faFilter} />
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-main)' }}>البحث والتصفية</h3>
                    </div>
                    {(searchTerm || stockFilter !== 'all' || warehouseFilter !== 'all') && (
                        <button 
                            onClick={() => { setSearchTerm(''); setStockFilter('all'); setWarehouseFilter('all'); setCurrentPage(1); }}
                            className="action-button delete" 
                            style={{ margin: 0, padding: '8px 15px', fontSize: '0.9rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                            <FontAwesomeIcon icon={faTimes} /> مسح الفلاتر
                        </button>
                    )}
                </div>
                
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
                    <div className="search-input-wrapper" style={{ gridColumn: '1 / -1', maxWidth: '100%' }}>
                        <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ left: '15px', right: 'auto', color: 'var(--primary-color)' }} />
                        <input 
                            type="text" 
                            placeholder="ابحث باسم المنتج أو رمز SKU..." 
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                            className="search-input"
                            style={{ padding: '14px 15px 14px 45px', borderRadius: '12px', border: '1px solid var(--border-color)', fontSize: '1rem', width: '100%', backgroundColor: 'var(--hover-bg)', transition: 'all 0.3s ease' }}
                        />
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>حالة المخزون:</label>
                        <select 
                            value={stockFilter} 
                            onChange={(e) => { setStockFilter(e.target.value); setCurrentPage(1); }}
                            style={{ padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', width: '100%', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="all">عرض جميع المنتجات</option>
                            <option value="out">المنتجات النافذة فقط ({outOfStockCount})</option>
                            <option value="low">منخفضة المخزون فقط ({lowStockCount})</option>
                        </select>
                    </div>
      
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>المخزن:</label>
                        <select 
                            value={warehouseFilter} 
                            onChange={(e) => { setWarehouseFilter(e.target.value); setCurrentPage(1); }}
                            style={{ padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', width: '100%', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="all">جميع المخازن</option>
                            {[...new Set([...uniqueWarehouses, ...managedWarehouses])].map((w, idx) => (
                                <option key={idx} value={w}>{w}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* جدول المخزون */}
            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th style={{width: '40px', textAlign: 'center'}}></th>
                            <th>المنتج / المتغير</th>
                            <th>SKU</th>
                            <th>المخزن</th>
                            <th>إجمالي الكمية</th>
                            <th>تعديل إجمالي</th>
                            <th>تعزيز (إضافة)</th>
                            <th>الحالة</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {currentProductGroups.map(group => (
                            <React.Fragment key={`group-${group.productId}`}>
                                {/* صف المنتج الرئيسي */}
                                <tr 
                                    onClick={() => { if (group.variants.length > 1) toggleRow(group.productId); }} 
                                    style={{cursor: group.variants.length > 1 ? 'pointer' : 'default', backgroundColor: expandedRows.includes(group.productId) ? 'rgba(229, 142, 79, 0.05)' : 'var(--bg-card)', transition: 'all 0.2s', borderBottom: expandedRows.includes(group.productId) ? '2px solid var(--primary-color)' : '1px solid var(--border-color)'}}
                                >
                                    <td style={{textAlign: 'center', color: 'var(--primary-color)'}}>
                                        {group.variants.length > 1 && <FontAwesomeIcon icon={expandedRows.includes(group.productId) ? faChevronUp : faChevronDown} />}
                                    </td>
                                    <td className="product-cell">
                                        <div className="product-cell-content">
                                            <img src={sanitizeUrl(group.productImage) || 'https://placehold.co/50x50'} alt="" className="thumb-img" width="48" height="48" loading="lazy" />
                                            <span style={{fontWeight: 'bold', color: 'var(--text-main)'}}>{group.productName}</span>
                                        </div>
                                    </td>
                                    <td><span className="sku-tag" style={{backgroundColor: '#eee'}}>{group.variants.length > 1 ? 'متعدد' : group.sku}</span></td>
                                <td>
                                    {(() => {
                                        let settingsObj = group.settings;
                                        if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
                                        return settingsObj?.warehouse ? (
                                            <span style={{ backgroundColor: '#e8f4fd', color: '#2980b9', padding: '3px 8px', borderRadius: '6px', fontSize: '0.85rem', border: '1px solid #b6d4fe', whiteSpace: 'nowrap' }}>{settingsObj.warehouse}</span>
                                        ) : <span style={{ color: '#999', fontSize: '0.85rem' }}>-</span>;
                                    })()}
                                </td>
                                    <td style={{fontWeight: 'bold', fontSize: '1.1rem'}}>{group.totalStock}</td>
                                    <td colSpan="3" style={{color: 'var(--text-secondary)', fontSize: '0.9rem'}}>
                                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                            <span>{group.variants.length > 1 ? `يحتوي على ${group.variants.length} خيارات` : 'خيار واحد فقط'}</span>
                                            {group.totalStock === 0 ? <span className="status-badge out">مخزون نافذ بالكامل</span> :
                                             group.totalStock <= 2 ? <span className="status-badge low">مخزون منخفض</span> :
                                             ''}
                                        </div>
                                    </td>
                                    <td>
                                        {group.variants.length > 1 ? (
                                            <button className="action-button edit" style={{padding: '5px 10px', fontSize: '0.85rem', backgroundColor: expandedRows.includes(group.productId) ? '#7f8c8d' : 'var(--primary-color)'}}>
                                                {expandedRows.includes(group.productId) ? 'طي المتغيرات' : 'عرض التفاصيل'}
                                            </button>
                                        ) : (
                                            <span style={{ fontSize: '0.8rem', color: '#888', backgroundColor: '#eee', padding: '4px 8px', borderRadius: '6px' }}>متغير وحيد</span>
                                        )}
                                    </td>
                                </tr>

                                {/* صفوف المتغيرات التابعة */}
                                {expandedRows.includes(group.productId) && group.variants.map(variant => (
                                    <tr key={variant.id} className={variant.stock_quantity === 0 ? 'row-out-stock' : (variant.stock_quantity <= 2 ? 'row-low-stock' : '')} style={{ backgroundColor: 'var(--hover-bg)' }}>
                                        <td style={{borderRight: '3px solid var(--primary-color)'}}></td>
                                        <td style={{paddingRight: '30px'}}>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                                                <span style={{color: '#aaa', fontSize: '1.2rem', paddingBottom: '5px'}}>&#x21B3;</span>
                                                {variant.attributes && variant.attributes.length > 0 ? variant.attributes.map((attr, i) => (
                                                    <span key={i} className="variant-badge" style={attr.property_type === 'color' ? { borderRight: `4px solid ${attr.display_value}`, color: '#333', backgroundColor: '#fff', borderColor: '#ddd' } : {backgroundColor: '#fff'}}>
                                                        {attr.value}
                                                    </span>
                                                )) : <span className="variant-badge" style={{ color: '#999', borderColor: '#ddd', backgroundColor: '#fff' }}>الافتراضي</span>}
                                            </div>
                                        </td>
                                        <td><span className="sku-tag" style={{backgroundColor: '#fff'}}>{variant.sku}</span></td>
                                    <td></td>
                                        <td className="stock-value">{variant.stock_quantity}</td>
                                        <td>
                                        <FastInput 
                                                type="number" 
                                                className="inventory-stock-input"
                                                value={variant.newStock !== undefined ? variant.newStock : variant.stock_quantity}
                                                onChange={(e) => handleStockChange(variant.id, e.target.value)}
                                                min="0"
                                                style={{ width: '70px', fontWeight: 'bold', backgroundColor: '#fff' }}
                                            />
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'stretch', justifyContent: 'center', width: '100px', margin: '0 auto', borderRadius: '8px', overflow: 'hidden', border: '1px solid #27ae60', boxShadow: '0 2px 4px rgba(39, 174, 96, 0.1)' }}>
                                            <FastInput 
                                                    type="number" 
                                                    value={variant.addAmount || ''}
                                                    onChange={(e) => handleAddStockChange(variant.id, e.target.value)}
                                                    placeholder="+0"
                                                    min="1"
                                                    style={{ width: '60px', border: 'none', padding: '8px 5px', textAlign: 'center', outline: 'none', fontWeight: 'bold', color: '#27ae60', backgroundColor: '#fff', borderRadius: 0, fontSize: '1rem' }}
                                                />
                                                <button 
                                                    onClick={() => addStock(variant)}
                                                    disabled={updating === `add-${variant.id}` || !variant.addAmount || variant.addAmount <= 0}
                                                    title="إضافة للمخزون"
                                                    style={{ flex: 1, background: (!variant.addAmount || variant.addAmount <= 0) ? '#eafaf1' : '#27ae60', color: (!variant.addAmount || variant.addAmount <= 0) ? '#a3e4d7' : 'white', border: 'none', cursor: (!variant.addAmount || variant.addAmount <= 0) ? 'not-allowed' : 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 10px' }}
                                                >
                                                    {updating === `add-${variant.id}` ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faPlus} />}
                                                </button>
                                            </div>
                                        </td>
                                        <td>
                                            {variant.stock_quantity === 0 ? <span className="status-badge out">نفذ</span> :
                                             variant.stock_quantity <= 2 ? <span className="status-badge low">منخفض</span> :
                                             <span className="status-badge ok">متوفر</span>}
                                        </td>
                                        <td>
                                            <button 
                                                className="action-btn-icon edit" 
                                                onClick={() => saveStock(variant)}
                                                disabled={updating === variant.id || (variant.newStock === undefined && variant.newStock == variant.stock_quantity)}
                                                data-tooltip="حفظ التغييرات"
                                                style={{ backgroundColor: '#fff' }}
                                            >
                                                {updating === variant.id ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faSave} />}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </React.Fragment>
                        ))}
                        {currentProductGroups.length === 0 && (
                            <tr>
                            <td colSpan="9" style={{ textAlign: 'center', padding: '30px', color: '#888', fontSize: '1.1rem' }}>لا توجد منتجات مطابقة لهذا الفلتر.</td>
                            </tr>
                        )}
                    </tbody>
                </table>

                {/* Pagination Controls */}
                {totalPages > 1 && (
                    <div className="pagination">
                        <button onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1}>
                            &laquo; السابق
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => (
                            <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={currentPage === i + 1 ? 'active' : ''}>
                                {i + 1}
                            </button>
                        ))}
                        <button onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages}>
                            التالي &raquo;
                        </button>
                    </div>
                )}
            </div>

            {/* نافذة إدخال شحنة بضاعة */}
            <KidaModal isOpen={isShipmentModalOpen} onClose={() => setIsShipmentModalOpen(false)} title="إدخال شحنة بضاعة (ربط مع المصروفات)" icon={faTruckLoading} maxWidth="800px">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div className="form-group" style={{ marginBottom: 0, backgroundColor: '#f4f6f7', padding: '15px', borderRadius: '12px', border: '1px dashed #bdc3c7' }}>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '10px' }}>رمز تتبع الشحنة (من قسم المصروفات):</label>
                        {(() => {
                            let tcBorderColor = '#b6d4fe';
                            let tcBgColor = '#ebf5fb';
                            let tcTextColor = '#2980b9';
                            let tcStatusText = null;

                            if (shipmentData.trackingCode) {
                                if (existingTrackingCodes.includes(shipmentData.trackingCode)) {
                                    tcBorderColor = '#27ae60';
                                    tcBgColor = '#eafaf1';
                                    tcTextColor = '#27ae60';
                                    tcStatusText = <span style={{ color: '#27ae60', fontSize: '0.85rem', fontWeight: 'bold' }}>رمز صحيح وموجود ✅</span>;
                                } else {
                                    tcBorderColor = '#e74c3c';
                                    tcBgColor = '#fdedec';
                                    tcTextColor = '#c0392b';
                                    tcStatusText = <span style={{ color: '#e74c3c', fontSize: '0.85rem', fontWeight: 'bold' }}>رمز التتبع غير موجود ❌</span>;
                                }
                            }

                            return (
                                <>
                                    <select 
                                        value={shipmentData.trackingCode} 
                                        onChange={(e) => setShipmentData({...shipmentData, trackingCode: e.target.value})} 
                                        style={{ fontFamily: 'monospace', fontWeight: 'bold', color: tcTextColor, backgroundColor: tcBgColor, width: '100%', padding: '12px', borderRadius: '8px', border: `2px solid ${tcBorderColor}`, boxSizing: 'border-box', outline: 'none', transition: 'all 0.3s', fontSize: '1rem', cursor: 'pointer', direction: 'rtl' }}
                                    >
                                        <option value="">-- اختر رمز تتبع الشحنة --</option>
                                        {existingTrackingCodes.map(code => (
                                            <option key={code} value={code}>{code}</option>
                                        ))}
                                    </select>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                                        <small style={{ color: '#7f8c8d' }}>* سيتم عرض الرموز المسجلة في قسم المصروفات فقط.</small>
                                        {tcStatusText}
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                    
                    <div style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px dashed var(--primary-color)' }}>
                        <h4 style={{ margin: '0 0 10px 0' }}><FontAwesomeIcon icon={faSearch} /> البحث عن منتجات لإضافتها للشحنة</h4>
                        <input 
                            type="text" 
                            placeholder="ابحث باسم المنتج أو الرمز..." 
                            value={shipmentSearchTerm}
                            onChange={(e) => setShipmentSearchTerm(e.target.value)}
                            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                        />
                        {shipmentSearchTerm.trim().length > 1 && (
                            <div style={{ maxHeight: '150px', overflowY: 'auto', marginTop: '10px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                                {variants.filter(v => (v.productName?.toLowerCase().includes(shipmentSearchTerm.toLowerCase())) || (v.sku?.toLowerCase().includes(shipmentSearchTerm.toLowerCase()))).slice(0, 10).map(v => {
                                    const variantDetails = v.attributes && v.attributes.length > 0 ? v.attributes.map(a => a.value).join(' - ') : 'الافتراضي';
                                    return (
                                    <div key={v.id} style={{ padding: '10px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <img src={sanitizeUrl(v.image_url || v.productImage) || 'https://placehold.co/40x40'} alt={v.productName} style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                                            <div style={{ fontSize: '0.85rem', color: 'var(--text-main)' }}>
                                                <strong>{v.productName}</strong> <span style={{ color: 'var(--text-secondary)' }}>({variantDetails})</span> <span className="sku-tag" style={{ fontSize: '0.75rem' }}>{v.sku}</span>
                                            </div>
                                        </div>
                                        <button onClick={() => addVariantToShipment(v)} className="action-button edit" style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}>إضافة</button>
                                    </div>
                                )})}
                            </div>
                        )}
                    </div>

                    {shipmentData.items.length > 0 && (
                        <table className="admin-product-table" style={{ fontSize: '0.85rem' }}>
                            <thead>
                                <tr>
                                    <th>المنتج / الرمز</th>
                                    <th style={{ width: '80px' }}>الكمية المستلمة</th>
                                    <th style={{ width: '100px' }}>تكلفة القطعة (د.ع)</th>
                                    <th style={{ width: '100px' }}>سعر البيع (د.ع)</th>
                                    <th style={{ width: '40px' }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shipmentData.items.map((item, idx) => (
                                    <tr key={idx}>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-main)' }}>
                                                <img src={sanitizeUrl(item.image) || 'https://placehold.co/40x40'} alt={item.productName} style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
                                                <div style={{ fontSize: '0.9rem' }}>
                                                    <strong style={{ color: 'var(--text-main)' }}>{item.productName}</strong>
                                                    <span style={{ color: '#3498db', marginRight: '8px' }}>({item.variantDetails})</span>
                                                    <div style={{ marginTop: '2px' }}><span className="sku-tag" style={{ fontSize: '0.7rem' }}>{item.sku}</span></div>
                                                </div>
                                            </div>
                                        </td>
                                        <td><input type="number" min="1" value={item.qty} onChange={(e) => {
                                            const newItems = [...shipmentData.items]; newItems[idx].qty = parseInt(e.target.value) || 0; setShipmentData({...shipmentData, items: newItems});
                                        }} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }} /></td>
                                        <td><input type="number" min="0" value={item.cost} onChange={(e) => {
                                            const newItems = [...shipmentData.items]; newItems[idx].cost = parseFloat(e.target.value) || 0; setShipmentData({...shipmentData, items: newItems});
                                        }} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #e74c3c', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }} /></td>
                                        <td><input type="number" min="0" value={item.price} onChange={(e) => {
                                            const newItems = [...shipmentData.items]; newItems[idx].price = parseFloat(e.target.value) || 0; setShipmentData({...shipmentData, items: newItems});
                                        }} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #27ae60', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }} /></td>
                                        <td>
                                            <button onClick={() => {
                                                setShipmentData({...shipmentData, items: shipmentData.items.filter((_, i) => i !== idx)});
                                            }} className="action-btn-icon delete"><FontAwesomeIcon icon={faTimes} /></button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', backgroundColor: 'var(--hover-bg)', padding: '10px', borderRadius: '8px', borderRight: '4px solid #8e44ad' }}>
                        💡 يمكنك إدخال هذه الشحنة كدفعات متعددة لنفس رمز التتبع. سيتم إضافة الكميات الجديدة للمخزون الحالي وتحديث متوسط التكلفة والأسعار تلقائياً في كل مرة.
                    </p>

                    <button onClick={submitShipment} disabled={updating === 'shipment'} className="submit-button" style={{ backgroundColor: '#8e44ad' }}>
                        {updating === 'shipment' ? 'جاري التوثيق...' : 'توثيق وحفظ هذه الدفعة'}
                    </button>
                </div>
            </KidaModal>

            {/* نافذة سجل التسويات */}
            <KidaModal isOpen={isAdjustmentsModalOpen} onClose={() => setIsAdjustmentsModalOpen(false)} title="سجل تسويات المخزن (توالف / سحب شخصي)" icon={faHistory} maxWidth="900px">
                {loadingAdjustments ? <LoadingSpinner /> : (
                    <div className="table-responsive">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>المنتج والمتغير</th>
                                    <th>الكمية</th>
                                    <th>النوع</th>
                                    <th>السبب</th>
                                    <th>التاريخ</th>
                                    <th>الحالة</th>
                                    <th>إجراءات</th>
                                </tr>
                            </thead>
                            <tbody>
                                {adjustmentsLogs.map((log) => (
                                    <tr key={log.id} style={{ opacity: log.is_restored ? 0.6 : 1, backgroundColor: log.is_restored ? 'var(--hover-bg)' : 'transparent' }}>
                                        <td>
                                            <div style={{fontWeight: 'bold', color: 'var(--text-main)'}}>{log.product_name}</div>
                                            <div style={{fontSize: '0.85rem', color: 'var(--text-secondary)'}}>{log.variant_details}</div>
                                        </td>
                                        <td style={{ color: log.is_restored ? 'var(--text-secondary)' : '#e74c3c', fontWeight: 'bold', fontSize: '1.1rem' }}>-{log.quantity}</td>
                                        <td>{log.adjustment_type === 'damage' ? 'تالف / كسر' : 'استخدام شخصي'}</td>
                                        <td>{log.reason || '-'}</td>
                                        <td dir="ltr" style={{textAlign: 'right'}}>{new Date(log.created_at).toLocaleString('ar-IQ')}</td>
                                        <td>
                                            {log.is_restored ? <span className="status-badge ok">أُعيدت للمخزن</span> : <span className="status-badge out">مخصومة</span>}
                                        </td>
                                        <td>
                                            {!log.is_restored && (
                                                <button onClick={() => handleRestoreAdjustment(log.id, log.quantity)} className="action-button view" style={{margin: 0, padding: '6px 12px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '5px'}}>
                                                    <FontAwesomeIcon icon={faUndo} /> استعادة (إصلاح)
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {adjustmentsLogs.length === 0 && <tr><td colSpan="7" style={{textAlign: 'center', padding: '30px', color: 'var(--text-secondary)'}}>لا توجد تسويات مسجلة حتى الآن.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                )}
            </KidaModal>
        </div>
    );
};

export default InventoryPage;
