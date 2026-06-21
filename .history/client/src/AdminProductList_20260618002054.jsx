import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlusCircle, faEdit, faCopy, faTrash, faTrashAlt, faTimes, faBoxes, faSave, faTag, faEye, faEyeSlash, faFolderPlus, faRecycle, faTrashRestore, faSort, faSearch, faFilter, faStar, faBookmark, faLink, faCommentDots, faChartLine, faSortDown, faCheckCircle, faBan, faCheck, faExclamationTriangle, faShareNodes, faSpinner, faList, faClock, faHistory, faSyncAlt, faArrowRight, faMinus, faMinusCircle } from '@fortawesome/free-solid-svg-icons';
import { faInstagram, faFacebook, faTiktok } from '@fortawesome/free-brands-svg-icons';
import './App.css'; 
import KidaModal from './components/KidaModal.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';

// مكون إدخال سريع ذكي لتحسين الأداء ومنع إعادة تصيير الجدول بالكامل عند الكتابة
import KidaSwal from './swalUtils.js';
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

// دالة مساعدة لجلب تفاصيل المنتج بالكامل (بما في ذلك المتغيرات)
const fetchProductDetails = async (productId) => {
    const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
    const res = await fetch(`/api/products/${productId}?admin=true`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('فشل جلب تفاصيل المنتج');
    const data = await res.json();
    return data;
};


// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeImageUrl = (url) => {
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

const SyncToMetaButton = ({ productId, isSynced, onSyncSuccess }) => {
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSync = async () => {
        if (isSyncing) return; 
        
        let force = false;
        if (isSynced) {
            const KidaSwal = (await import('./swalUtils.js')).default;
            const confirm = await KidaSwal.fire({
                title: 'إعادة النشر؟',
                text: 'هذا المنتج منشور مسبقاً بنجاح. هل أنت متأكد من رغبتك بإعادة نشره مرة أخرى كمنشور جديد على منصات السوشيال ميديا؟',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'نعم، أعد النشر',
                cancelButtonText: 'إلغاء'
            });
            if (!confirm.isConfirmed) return;
            force = true;
        }
        
        setIsSyncing(true);
        const toastId = toast.loading(force ? "جاري إعادة النشر..." : "جاري مزامنة المنتج مع ميتا...");
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const response = await fetch(`/api/social-sync/publish/${productId}${force ? '?force=true' : ''}`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (response.ok) {
                const fbStatus = data.result?.facebook ? (data.result.facebook.skipped ? 'تخطي (منشور مسبقاً)' : (data.result.facebook.success ? 'نجاح' : 'فشل')) : 'غير مربوط';
                const igStatus = data.result?.instagram ? (data.result.instagram.skipped ? 'تخطي (منشور مسبقاً)' : (data.result.instagram.success ? 'نجاح' : 'فشل')) : 'غير مربوط';

                toast.update(toastId, { 
                    render: `تمت العملية!\nفيسبوك: ${fbStatus} | إنستغرام: ${igStatus}`, 
                    type: "success", 
                    isLoading: false, 
                    autoClose: 5000 
                });

                // تحديث المؤشر في الجدول إذا نجحت إحدى المنصتين
                if (fbStatus === 'نجاح' || igStatus === 'نجاح') {
                    if (onSyncSuccess) onSyncSuccess();

                    // جلب واستخدام نافذة التنبيهات لعرض أزرار الوصول المباشرة للمنشورات
                    const KidaSwal = (await import('./swalUtils.js')).default;
                    let htmlContent = '<div style="text-align: right; direction: rtl; margin-top: 15px; display: flex; flex-direction: column; gap: 10px;">';
                    if (data.result?.facebook?.success && data.result.facebook.permalink) {
                        htmlContent += `<a href="${data.result.facebook.permalink}" target="_blank" style="display: flex; align-items: center; justify-content: center; gap: 8px; background: #1877f2; color: white; padding: 12px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1rem;">عرض المنشور على فيسبوك 📘</a>`;
                    }
                    if (data.result?.instagram?.success && data.result.instagram.permalink) {
                        htmlContent += `<a href="${data.result.instagram.permalink}" target="_blank" style="display: flex; align-items: center; justify-content: center; gap: 8px; background: linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); color: white; padding: 12px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1rem;">عرض المنشور على إنستغرام 📸</a>`;
                    }
                    htmlContent += '</div>';

                    KidaSwal.fire({
                        title: 'تم النشر بنجاح! 🎉',
                        html: htmlContent,
                        icon: 'success',
                        confirmButtonText: 'إغلاق نافذة المعاينة',
                        showCancelButton: false
                    });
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
            <button onClick={handleSync} disabled={isSyncing} className="action-btn-icon" title="منشور مسبقاً (اضغط لإعادة النشر يدوياً)" style={{ backgroundColor: 'rgba(39, 174, 96, 0.15)', border: '1px solid rgba(39, 174, 96, 0.3)', color: '#27ae60', cursor: isSyncing ? 'not-allowed' : 'pointer', opacity: isSyncing ? 0.5 : 0.8, margin: '0 2px' }}>
                <FontAwesomeIcon icon={isSyncing ? faSpinner : faCheck} spin={isSyncing} />
            </button>
        );
    }

    return (
        <button onClick={handleSync} disabled={isSyncing} className="action-btn-icon" title="مزامنة مع فيسبوك وإنستغرام" style={{ backgroundColor: 'rgba(24, 119, 242, 0.15)', border: '1px solid rgba(24, 119, 242, 0.3)', color: '#1877f2', opacity: isSyncing ? 0.5 : 1, cursor: isSyncing ? 'not-allowed' : 'pointer', margin: '0 2px' }}>
            <FontAwesomeIcon icon={isSyncing ? faSpinner : faShareNodes} spin={isSyncing} />
        </button>
    );
};

const SyncStoryButton = ({ productId, platform }) => {
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSyncStory = async () => {
        if (isSyncing) return; 
        
        const KidaSwal = (await import('./swalUtils.js')).default;
        const platformName = platform === 'instagram' ? 'إنستغرام' : 'فيسبوك';
        const confirm = await KidaSwal.fire({
            title: `نشر ستوري ${platformName}؟`,
            text: `هل تود نشر هذا المنتج كقصة (Story) على ${platformName}؟ (القصة تختفي بعد 24 ساعة)`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، انشر كستوري',
            cancelButtonText: 'إلغاء'
        });
        if (!confirm.isConfirmed) return;
        
        setIsSyncing(true);
        const toastId = toast.loading(`جاري نشر الستوري على ${platformName}...`);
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

const SyncToTikTokButton = ({ productId }) => {
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSync = async () => {
        if (isSyncing) return; 
        
        const KidaSwal = (await import('./swalUtils.js')).default;
        const confirm = await KidaSwal.fire({
            title: 'نشر على تيك توك؟',
            text: 'هل تود نشر هذا المنتج كفيديو/صورة على حسابك في تيك توك؟',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، انشر',
            cancelButtonText: 'إلغاء'
        });
        if (!confirm.isConfirmed) return;
        
        setIsSyncing(true);
        const toastId = toast.loading("جاري النشر على تيك توك...");
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const response = await fetch(`/api/social-sync/publish-tiktok/${productId}`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
            });
            const data = await response.json();
            if (response.ok) {
                toast.update(toastId, { render: `تم النشر بنجاح على تيك توك! 🎵`, type: "success", isLoading: false, autoClose: 5000 });
                
                if (data.result?.permalink) {
                    let htmlContent = '<div style="text-align: right; direction: rtl; margin-top: 15px; display: flex; flex-direction: column; gap: 10px;">';
                    htmlContent += `<a href="${data.result.permalink}" target="_blank" style="display: flex; align-items: center; justify-content: center; gap: 8px; background: #000000; color: white; padding: 12px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1rem;">عرض المنشور على تيك توك 🎵</a>`;
                    htmlContent += '</div>';

                    KidaSwal.fire({
                        title: 'تم النشر بنجاح! 🎉',
                        html: htmlContent,
                        icon: 'success',
                        confirmButtonText: 'إغلاق',
                        showCancelButton: false
                    });
                }
            } else {
                toast.update(toastId, { render: data.error || 'حدث خطأ أثناء محاولة النشر', type: "error", isLoading: false, autoClose: 5000 });
            }
        } catch (error) {
            toast.update(toastId, { render: 'فشل الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
        } finally {
            setIsSyncing(false);
        }
    };

    return (
        <button onClick={handleSync} disabled={isSyncing} className="action-btn-icon" title="نشر على تيك توك 🎵" style={{ backgroundColor: 'rgba(0, 0, 0, 0.1)', border: '1px solid rgba(0, 0, 0, 0.3)', color: '#000000', opacity: isSyncing ? 0.5 : 1, cursor: isSyncing ? 'not-allowed' : 'pointer', margin: '0 2px' }}>
            <FontAwesomeIcon icon={isSyncing ? faSpinner : faTiktok} spin={isSyncing} />
        </button>
    );
};

function AdminProductList() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const location = useLocation();
  const [enlargedImage, setEnlargedImage] = useState(null);
  const [quickEditProduct, setQuickEditProduct] = useState(null);
  const [savingStock, setSavingStock] = useState(false);
  const [quickEditPriceProduct, setQuickEditPriceProduct] = useState(null);
  const [savingPrice, setSavingPrice] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [targetCollection, setTargetCollection] = useState('');
  const [viewMode, setViewMode] = useState('active'); 
  const [trashCount, setTrashCount] = useState(0);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [categories, setCategories] = useState([]);
  const [pinFilter, setPinFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [colorFilter, setColorFilter] = useState('all');
  const [isColorFilterOpen, setIsColorFilterOpen] = useState(false);
  const [uniqueColors, setUniqueColors] = useState([]);
  const [sizeFilter, setSizeFilter] = useState('all');
  const [isSizeFilterOpen, setIsSizeFilterOpen] = useState(false);
  const [uniqueSizes, setUniqueSizes] = useState([]);
  const [targetWarehouse, setTargetWarehouse] = useState(''); // حالة المخزن المستهدف للإجراءات الجماعية
  const [uniqueWarehouses, setUniqueWarehouses] = useState([]);
  const [managedWarehouses, setManagedWarehouses] = useState([]);
  const [isAdvancedFiltersOpen, setIsAdvancedFiltersOpen] = useState(false);
  const [adminRole, setAdminRole] = useState(null);
  const [syncedIds, setSyncedIds] = useState([]);
  
  // حالات نافذة سجل المزامنة مع السوشيال ميديا
  const [syncLogsModalOpen, setSyncLogsModalOpen] = useState(false);
  const [syncLogs, setSyncLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [autoPublishInterval, setAutoPublishInterval] = useState('2');

  useEffect(() => {
      const fetchInterval = async () => {
          try {
              const res = await fetch('/api/settings');
              if (res.ok) {
                  const data = await res.json();
                  if (data.auto_publish_interval) {
                      setAutoPublishInterval(data.auto_publish_interval);
                  }
              }
          } catch(e) {}
      };
      fetchInterval();
  }, []);

  const handleSaveInterval = async () => {
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      try {
          await fetch('/api/settings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ key: 'auto_publish_interval', value: autoPublishInterval })
          });
          toast.success('تم حفظ إعدادات النشر التلقائي بنجاح ✅');
      } catch (e) {
          toast.error('فشل الحفظ');
      }
  };

  // حالات نافذة إحصائيات المبيعات والأرباح
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [currentStats, setCurrentStats] = useState(null);

  const dragItem = useRef(null);
  const dragOverItem = useRef(null);
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const colorFilterRef = useRef(null);
  const sizeFilterRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    try {
      const params = new URLSearchParams(location.search);
      const attributeId = params.get('attribute_id');
      
      let url = viewMode === 'trash' ? '/api/products/admin/all?trash=true' : '/api/products/admin/all?all=true';
      if (adminRole === 'vendor') {
          url = viewMode === 'trash' ? '/api/products/vendor?trash=true' : '/api/products/vendor?all=true';
      }

      if (attributeId) url += `&attribute_id=${attributeId}`;
      if (sortConfig.key) url += `&sort=${sortConfig.key}&order=${sortConfig.direction}`;
      
      url += (url.includes('?') ? '&' : '?') + `t=${Date.now()}`;

      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      let response = await fetch(url, {
          headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.status === 403 || response.status === 404) {
          let fallbackUrl = viewMode === 'trash' ? '/api/products/vendor?trash=true' : '/api/products/vendor?all=true';
          if (attributeId) fallbackUrl += `&attribute_id=${attributeId}`;
          if (sortConfig.key) fallbackUrl += `&sort=${sortConfig.key}&order=${sortConfig.direction}`;
          fallbackUrl += (fallbackUrl.includes('?') ? '&' : '?') + `t=${Date.now()}`;
          response = await fetch(fallbackUrl, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
      }

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      
      let productsList = [];
      if (data.products && Array.isArray(data.products)) {
          productsList = data.products;
      } else if (Array.isArray(data)) {
          productsList = data;
      }

      // التعديل الذكي: الترتيب حسب التسلسل اليدوي (sort_order) مع إرسال المنتجات النافذة للنهاية
      productsList.sort((a, b) => {
          const stockA = a.variants ? a.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
          const stockB = b.variants ? b.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
          
          // 1. المنتجات النافذة تذهب للأخير دائماً لسهولة الجرد
          if (stockA === 0 && stockB > 0) return 1;
          if (stockB === 0 && stockA > 0) return -1;
          
          // 2. إذا تساوت حالة المخزون، نرتب حسب التسلسل اليدوي (sort_order) المحفوظ في القاعدة
          const orderA = a.sort_order ?? a.sortOrder ?? 0;
          const orderB = b.sort_order ?? b.sortOrder ?? 0;
          return orderA - orderB;
      });

      setProducts(productsList);

      if (viewMode === 'active') {
        let trashUrl = adminRole === 'vendor' ? `/api/products/vendor?trash=true&t=${Date.now()}` : `/api/products/admin/all?trash=true&t=${Date.now()}`;
        let trashRes = await fetch(trashUrl, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (trashRes.status === 403 || trashRes.status === 404) {
            trashUrl = `/api/products/vendor?trash=true&t=${Date.now()}`;
            trashRes = await fetch(trashUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
        }

        if (trashRes.ok) {
          const trashData = await trashRes.json();
          const trashCountVal = trashData.pagination ? trashData.pagination.total : (Array.isArray(trashData) ? trashData.length : (trashData.products ? trashData.products.length : 0));
          setTrashCount(trashCountVal);
        }
      } else {
        const countVal = data.pagination ? data.pagination.total : productsList.length;
        setTrashCount(countVal);
      }

      // جلب المنتجات المتزامنة
      if (adminRole !== 'vendor') {
        try {
            const syncRes = await fetch('/api/social-sync/synced-ids', { headers: { 'Authorization': `Bearer ${token}` } });
            if (syncRes.ok) {
                const syncData = await syncRes.json();
                setSyncedIds(syncData.syncedIds || []);
            }
        } catch (e) { console.error("Error fetching synced ids:", e); }
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [location.search, viewMode, sortConfig, adminRole]); 

  useEffect(() => {
    const fetchUser = async () => {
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
    fetchUser();
  }, []);

  useEffect(() => {
      const fetchCategories = async () => {
          try {
              const res = await fetch('/api/categories');
              if (res.ok) {
                  const data = await res.json();
                  setCategories(data);
              }
          } catch (e) { console.error(e); }
      };
      fetchCategories();
  }, []);

  useEffect(() => {
    if (adminRole !== null) {
        fetchProducts();
    }
  }, [fetchProducts, adminRole]); 

  // استخراج أسماء المخازن والألوان الفريدة من المنتجات لإنشاء الفلتر
  useEffect(() => {
      if (products.length > 0) {
          const warehouses = new Set();
          const colorsMap = new Map();
          const sizesMap = new Map();

          products.forEach(p => {
              let settingsObj = p.settings;
              if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
              if (settingsObj && settingsObj.warehouse) {
                  warehouses.add(settingsObj.warehouse);
              }
              
              const pColors = new Map();
              const pSizes = new Set();

              if (Array.isArray(p.variants)) {
                  p.variants.forEach(v => {
                      if (Array.isArray(v.attributes)) {
                          v.attributes.forEach(a => {
                              if (a.property_type === 'color' || a.property_name === 'اللون') {
                                  pColors.set(a.value, a.display_value);
                              }
                              if (a.property_name === 'المقاس' || a.property_name === 'العمر') {
                                  pSizes.add(a.value);
                              }
                          });
                      }
                  });
              }
              
              pColors.forEach((display_value, value) => {
                  if (!colorsMap.has(value)) colorsMap.set(value, { display_value, count: 0 });
                  colorsMap.get(value).count += 1;
              });

              pSizes.forEach(size => {
                  sizesMap.set(size, (sizesMap.get(size) || 0) + 1);
              });
          });
          setUniqueWarehouses(Array.from(warehouses));
          setUniqueColors(Array.from(colorsMap.entries()).map(([value, data]) => ({ value, display_value: data.display_value, count: data.count })));
          
          // ترتيب الأعمار/المقاسات تنازلياً بذكاء (استخراج الرقم من النص للمقارنة)
          setUniqueSizes(Array.from(sizesMap.entries()).map(([value, count]) => ({ value, count })).sort((a, b) => {
              const numA = parseInt(String(a.value).match(/\d+/) || [0], 10);
              const numB = parseInt(String(b.value).match(/\d+/) || [0], 10);
              if (numA !== numB) return numB - numA; // ترتيب تنازلي للأرقام
              return String(b.value).localeCompare(String(a.value), 'ar'); // ترتيب تنازلي للنصوص كاحتياط
          }));
      }
  }, [products]);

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

  useEffect(() => {
      const fetchCollections = async () => {
          try {
              const res = await fetch('/api/collections');
              if (res.ok) {
                  const data = await res.json();
                  setCollections(data);
              }
          } catch (e) { console.error(e); }
      };
      fetchCollections();
  }, []);

  // إغلاق قائمة الألوان عند النقر خارجها
  useEffect(() => {
      const handleClickOutside = (event) => {
          if (colorFilterRef.current && !colorFilterRef.current.contains(event.target)) {
              setIsColorFilterOpen(false);
          }
          if (sizeFilterRef.current && !sizeFilterRef.current.contains(event.target)) {
              setIsSizeFilterOpen(false);
          }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDelete = async (productId) => {
    const KidaSwal = (await import('./swalUtils.js')).default;
    const confirmation = await KidaSwal.fire({
        title: 'هل أنت متأكد؟',
        text: viewMode === 'trash' ? 'لا يمكن التراجع عن الحذف النهائي!' : 'سيتم نقل المنتج إلى سلة المحذوفات',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'نعم، نفذ الأمر',
        cancelButtonText: 'إلغاء'
    });

    if (confirmation.isConfirmed) {
      // تحديث الجدول فوراً قبل ما يكمل الباك إند (تحديث سريع)
      setProducts(prev => prev.filter(p => p.id !== productId));
      
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const url = viewMode === 'trash' ? `/api/products/${productId}/force` : `/api/products/${productId}`;
        const response = await fetch(url, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });

        const resData = await response.json();

        if (!response.ok) {
          throw new Error(resData.message || 'فشل حذف المنتج.');
        }

        KidaSwal.fire('تم!', 'تمت العملية بنجاح', 'success');
        fetchProducts(); // جلب البيانات بالخلفية لضبط الأرقام الصحيحة

      } catch (err) {
        KidaSwal.fire('خطأ', err.message, 'error');
        fetchProducts(); // إرجاع المنتج للجدول إذا فشل الحذف بالباك إند
      }
    }
  };

  const handleRestore = async (productId) => {
    const KidaSwal = (await import('./swalUtils.js')).default;
    const confirmation = await KidaSwal.fire({
        title: 'استعادة المنتج؟',
        text: 'هل تريد استعادة هذا المنتج ليعود إلى قائمة المنتجات؟',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'نعم، استعادة',
        cancelButtonText: 'إلغاء'
    });

    if (confirmation.isConfirmed) {
        setProducts(prev => prev.filter(p => p.id !== productId)); // تحديث فوري
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const response = await fetch(`/api/products/${productId}/restore-trash`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                const errText = await response.text();
                let errMsg = 'فشل الاستعادة';
                try {
                  const errData = JSON.parse(errText);
                  errMsg = errData.message || errData.error || errMsg;
                } catch(e) {}
                throw new Error(errMsg);
            }
            
            toast.success('تم استعادة المنتج بنجاح!');
            fetchProducts();
        } catch (err) {
            toast.error(`خطأ: ${err.message}`);
            fetchProducts(); // إرجاع المنتج للجدول إذا فشلت الاستعادة
        }
    }
  };

    const handleInventoryAdjustment = async (productId) => {
        const productDetails = await fetchProductDetails(productId);
        if (!productDetails || !productDetails.variants || productDetails.variants.length === 0) {
            KidaSwal.fire('خطأ', 'لا توجد متغيرات لهذا المنتج لتسوية المخزون.', 'error');
            return;
        }

        // بناء خيارات المتغيرات
        const variantOptions = productDetails.variants.map(v => {
            const attrs = v.attributes ? v.attributes.map(a => a.value).join(' - ') : 'الافتراضي';
            return `<option value="${v.id}" data-stock="${v.stock_quantity}">${attrs} (متوفر: ${v.stock_quantity})</option>`;
        }).join('');

        const { value: formValues } = await KidaSwal.fire({
            title: 'تسوية مخزن (إخراج كمية)',
            html:
                `<div style="text-align: right; font-family: Cairo; padding: 10px;">` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">اختر المتغير:</label>` +
                `<select id="swal-variant" class="swal2-input" style="width: 100%; margin: 0 0 15px 0; font-size: 0.9rem;">` +
                variantOptions +
                `</select>` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">نوع العملية:</label>` +
                `<select id="swal-type" class="swal2-input" style="width: 100%; margin: 0 0 15px 0; font-size: 0.9rem;">` +
                `<option value="damage">بضاعة تالفة (خسارة تشغيلية)</option>` +
                `<option value="personal">استخدام شخصي (مسحوبات مالك)</option>` +
                `</select>` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">الكمية (المتوفر: <span id="swal-current-stock"></span>):</label>` +
                `<input id="swal-qty" type="number" class="swal2-input" min="1" value="1" style="width: 100%; margin: 0 0 15px 0;">` +
                `<label style="font-weight:bold; display:block; margin-bottom:5px;">ملاحظات:</label>` +
                `<textarea id="swal-reason" class="swal2-textarea" placeholder="اذكر السبب (اختياري)..." style="width: 100%; height: 80px; margin: 0;"></textarea>` +
                `</div>`,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'تأكيد العملية',
            cancelButtonText: 'إلغاء',
            didOpen: () => {
                const variantSelect = document.getElementById('swal-variant');
                const qtyInput = document.getElementById('swal-qty');
                const currentStockSpan = document.getElementById('swal-current-stock');

                const updateStockDisplay = () => {
                    const selectedOption = variantSelect.options[variantSelect.selectedIndex];
                    const stock = parseInt(selectedOption.dataset.stock);
                    currentStockSpan.textContent = stock;
                    qtyInput.max = stock;
                    if (parseInt(qtyInput.value) > stock) qtyInput.value = stock;
                };

                variantSelect.addEventListener('change', updateStockDisplay);
                updateStockDisplay(); // تحديث عند الفتح لأول مرة
            },
            preConfirm: () => {
                const variantId = document.getElementById('swal-variant').value;
                const quantity = parseInt(document.getElementById('swal-qty').value);
                const maxStock = parseInt(document.getElementById('swal-qty').max);
                if (!quantity || quantity <= 0) return KidaSwal.showValidationMessage('يرجى إدخال كمية صحيحة');
                if (quantity > maxStock) return KidaSwal.showValidationMessage('الكمية أكبر من المتوفر في المخزن المحدد');
                
                return {
                    adjustmentType: document.getElementById('swal-type').value,
                    quantity: quantity,
                    reason: document.getElementById('swal-reason').value,
                    variantId: variantId
                };
            }
        });

        if (formValues) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const toastId = toast.loading("جاري تحديث البيانات...");
            try {
                const response = await fetch(`/api/products/inventory/adjust`, {
                    method: 'POST', // Assuming your API endpoint handles variantId
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ productId, ...formValues })
                });

                const resData = await response.json(); // Assuming resData contains message/error
                if (response.ok) {
                    toast.update(toastId, { render: resData.message, type: "success", isLoading: false, autoClose: 3000 });
                    fetchProducts(); // Use fetchProducts directly
                } else {
                    toast.update(toastId, { render: resData.error || 'فشل تسجيل العملية', type: "error", isLoading: false, autoClose: 4000 });
                }
            } catch (error) {
                toast.update(toastId, { render: 'حدث خطأ في الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
            } finally {
                setSavingStock(false);
            }
        }
    };

  const handleDuplicate = async (productId) => {
    const KidaSwal = (await import('./swalUtils.js')).default;
    const confirmation = await KidaSwal.fire({
        title: 'تكرار المنتج؟',
        text: 'هل أنت متأكد من تكرار هذا المنتج لإنشاء نسخة جديدة منه؟',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'نعم، تكرار',
        cancelButtonText: 'إلغاء'
    });

    if (confirmation.isConfirmed) {
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const response = await fetch(`/api/products/${productId}/duplicate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ is_active: 0, active: 0, status: 0 })
        });
        
        if (!response.ok) {
          const errText = await response.text();
          let errMsg = 'فشل تكرار المنتج';
          try {
            const errData = JSON.parse(errText);
            errMsg = errData.message || errData.error || errMsg;
          } catch(e) {}
          throw new Error(errMsg);
        }
        
        toast.success('تم تكرار المنتج بنجاح! (تم حفظه كمسودة غير نشطة)');
        fetchProducts();
      } catch (err) {
        toast.error(`خطأ: ${err.message}`);
      }
    }
  };

  const handleQuickEdit = (product) => {
    setQuickEditProduct(JSON.parse(JSON.stringify(product)));
  };

  const handleStockInputChange = (variantId, newStock) => {
    setQuickEditProduct(prev => ({
        ...prev,
        variants: prev.variants.map(v => v.id === variantId ? { ...v, stock_quantity: newStock } : v)
    }));
  };

  const saveQuickStock = async () => {
    setSavingStock(true);
    try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = quickEditProduct.variants.map(v => 
            fetch(`/api/products/variants/${v.id}/stock`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ stock_quantity: parseInt(v.stock_quantity, 10) || 0 })
            }).then(res => { if (!res.ok) throw new Error('فشل تحديث متغير'); return res; })
        );
        await Promise.all(updates);
        toast.success('تم تحديث المخزون بنجاح ✅');
        setQuickEditProduct(null);
        fetchProducts(); 
    } catch (err) { toast.error('فشل تحديث المخزون لبعض المتغيرات. يرجى المحاولة مرة أخرى.'); } 
    finally { setSavingStock(false); }
  };

  const handleQuickPriceEdit = (product) => {
    setQuickEditPriceProduct(JSON.parse(JSON.stringify(product)));
  };

  const handlePriceInputChange = (variantId, field, value) => {
        if (['__proto__', 'constructor', 'prototype'].includes(field)) return;
    setQuickEditPriceProduct(prev => ({
        ...prev,
        variants: prev.variants.map(v => v.id === variantId ? { ...v, [field]: value } : v)
    }));
  };

  const saveQuickPrice = async () => {
    // التحقق من صحة الأسعار قبل الحفظ السريع
    for (const v of quickEditPriceProduct.variants) {
        const cost = parseFloat(v.cost_price) || 0;
        const selling = parseFloat(v.selling_price) || 0;
        const sale = v.sale_price ? parseFloat(v.sale_price) : 0;

        if (cost > 0) {
            if (selling > 0 && selling < cost) {
                return alert(`خطأ: سعر البيع (${selling}) لا يمكن أن يكون أقل من سعر التكلفة (${cost}) لبعض المتغيرات.`);
            }
            if (sale > 0 && sale < cost) {
                return alert(`خطأ: سعر التخفيض (${sale}) لا يمكن أن يكون أقل من سعر التكلفة (${cost}) لبعض المتغيرات.`);
            }
        }
        if (sale > 0 && sale >= selling) {
            return alert(`خطأ: سعر التخفيض (${sale}) يجب أن يكون أقل من سعر البيع (${selling}) لبعض المتغيرات.`);
        }
    }

    setSavingPrice(true);
    try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = quickEditPriceProduct.variants.map(v => 
            fetch(`/api/products/variants/${v.id}/price`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ 
                    selling_price: parseFloat(v.selling_price) || 0,
                    sale_price: v.sale_price ? parseFloat(v.sale_price) : null,
                    cost_price: parseFloat(v.cost_price) || 0
                })
            }).then(res => { if (!res.ok) throw new Error('فشل تحديث الأسعار'); return res; })
        );
        await Promise.all(updates);
        toast.success('تم تحديث الأسعار بنجاح ✅');
        setQuickEditPriceProduct(null);
        fetchProducts();
    } catch (err) { toast.error('فشل تحديث الأسعار. يرجى التحقق والمحاولة مجدداً.'); } 
    finally { setSavingPrice(false); }
  };

  // دالة عرض إحصائيات المنتج
  const handleShowStats = async (product) => {
      setCurrentStats({ product, loading: true, totalSold: 0, revenue: 0, profit: 0 });
      setStatsModalOpen(true);
      try {
          const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
          const response = await fetch(`/api/products/${product.id}/stats`, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          if(response.ok) {
              const data = await response.json();
              setCurrentStats({ product, loading: false, totalSold: data.total_sold || 0, revenue: data.total_revenue || 0, profit: data.total_profit || 0 });
          } else {
              setCurrentStats(prev => ({ ...prev, loading: false, error: true }));
              toast.warning('لم يتم العثور على الإحصائيات (يرجى التأكد من إضافة المسار في الباك إند)');
          }
      } catch(e) {
          setCurrentStats(prev => ({ ...prev, loading: false, error: true }));
          toast.error('حدث خطأ أثناء جلب الإحصائيات');
      }
  };

  const handleSelectProduct = (id) => {
    setSelectedProducts(prev => {
      if (prev.includes(id)) {
        return prev.filter(pId => pId !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  // دوال السحب والإفلات للترتيب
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

    const newProductsList = [...products];
    const globalDragIndex = indexOfFirstItem + dragItem.current;
    const globalDropIndex = indexOfFirstItem + dragOverItem.current;

    const draggedProduct = newProductsList.splice(globalDragIndex, 1)[0];
    newProductsList.splice(globalDropIndex, 0, draggedProduct);

    setProducts(newProductsList);
    debouncedSyncReorder(newProductsList);
    
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const moveItem = async (globalIndex, direction) => {
      const targetIndex = direction === 'up' ? globalIndex - 1 : globalIndex + 1;
      if (targetIndex < 0 || targetIndex >= products.length) return;

      const newProducts = [...products];
      [newProducts[globalIndex], newProducts[targetIndex]] = [newProducts[targetIndex], newProducts[globalIndex]];
      
      setProducts(newProducts);
      debouncedSyncReorder(newProducts);
  };

  const handleManualReorder = async (product, newRank) => {
      const targetRank = parseInt(newRank);
      if (isNaN(targetRank) || targetRank < 1 || targetRank > products.length) {
          toast.error(`يرجى إدخال رقم ترتيب صحيح بين 1 و ${products.length}`);
          return;
      }

      if (!canReorder) {
          toast.warning('لا يمكن تغيير الترتيب يدوياً أثناء تفعيل البحث أو الفلاتر.');
          return;
      }

      const currentIndex = products.findIndex(p => p.id === product.id);
      const targetIndex = targetRank - 1;

      if (currentIndex === targetIndex) return;

      const newProductsList = [...products];
      const [movedProduct] = newProductsList.splice(currentIndex, 1);
      newProductsList.splice(targetIndex, 0, movedProduct);

      setProducts(newProductsList);
      debouncedSyncReorder(newProductsList);
  };

  const debouncedSyncReorder = (newProductsList) => {
      setIsSavingOrder(true);
      if (reorderTimeoutRef.current) clearTimeout(reorderTimeoutRef.current);
      
      reorderTimeoutRef.current = setTimeout(async () => {
          try {
              await syncReorder(newProductsList);
          } catch (err) {
              // Errors handled in syncReorder
          } finally {
              setIsSavingOrder(false);
          }
      }, 2000); // انتظار ثانيتين من السكون قبل الحفظ لتقليل ضغط الشبكة
  };

  const syncReorder = async (orderedProducts) => {
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      
      // 🚀 هندسة الأداء: إرسال التحديثات فقط للمنتجات التي تغير موقعها فعلياً (Diffing)
      // هذا يمنع إرسال مئات الطلبات غير الضرورية لمنتجات لم يتحرك موقعها
      const updates = orderedProducts
          .map((p, idx) => ({ 
              id: p.id, 
              sort_order: idx, 
              original_order: p.sort_order ?? p.sortOrder ?? 0 
          }))
          .filter(item => item.sort_order !== item.original_order)
          .map(({ id, sort_order }) => ({ id, sort_order }));

      if (updates.length === 0) return;

      try {
          const response = await fetch('/api/products/reorder', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ items: updates })
          });

          if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              throw new Error(errorData.error || 'فشل تحديث الترتيب في السيرفر');
          }
          
          // تحديث الحالة المحلية بالترتيب الجديد ليكون المرجع في المرة القادمة
          setProducts(prev => prev.map((p, idx) => ({ ...p, sort_order: idx, sortOrder: idx })));
          toast.success("تم حفظ الترتيب الجديد بنجاح ✅", { autoClose: 2000 });
      } catch (error) {
          console.error('Error reordering:', error);
          fetchProducts(); // التراجع في حال الفشل لإعادة المنتجات لمواقعها الأصلية في الواجهة
          throw error; // إعادة رمي الخطأ ليتم التقاطه في handleManualReorder وإظهار مسج الفشل
      }
  };

  const fetchSyncLogs = async (productId = null) => {
      setSyncLogsModalOpen(true);
      setLoadingLogs(true);
      try {
          const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
          const url = productId ? `/api/social-sync/logs?product_id=${productId}` : '/api/social-sync/logs';
          const res = await fetch(url, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
              const data = await res.json();
              setSyncLogs(data);
          } else {
              toast.error('فشل جلب سجلات المزامنة');
          }
      } catch (e) {
          toast.error('فشل الاتصال لجلب سجلات المزامنة');
      } finally {
          setLoadingLogs(false);
      }
  };

  const handleRetrySync = async (productId) => {
      if (!productId) return;
      
      const KidaSwal = (await import('./swalUtils.js')).default;
      const confirm = await KidaSwal.fire({
          title: 'إعادة النشر؟',
          text: 'هل تود إعادة محاولة نشر هذا المنتج؟ (سيتم النشر فقط على المنصات التي فشلت مسبقاً لتجنب التكرار)',
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'نعم، أعد النشر',
          cancelButtonText: 'إلغاء'
      });
      
      if (!confirm.isConfirmed) return;

      const toastId = toast.loading("جاري إعادة المزامنة...");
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
              const fbStatus = data.result?.facebook ? (data.result.facebook.skipped ? 'تخطي (منشور مسبقاً)' : (data.result.facebook.success ? 'نجاح' : 'فشل')) : 'غير مربوط';
              const igStatus = data.result?.instagram ? (data.result.instagram.skipped ? 'تخطي (منشور مسبقاً)' : (data.result.instagram.success ? 'نجاح' : 'فشل')) : 'غير مربوط';

              toast.update(toastId, { render: `تمت العملية!\nفيسبوك: ${fbStatus} | إنستغرام: ${igStatus}`, type: "success", isLoading: false, autoClose: 5000 });
              
              // تحديث السجل فوراً بعد العملية
              fetchSyncLogs(null);
          } else {
              toast.update(toastId, { render: data.error || 'حدث خطأ أثناء محاولة المزامنة', type: "error", isLoading: false, autoClose: 5000 });
          }
      } catch (error) {
          toast.update(toastId, { render: 'فشل الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
      }
  };

  // دالة النشر الجماعي على السوشيال ميديا
  const handleBulkSync = async () => {
      if (selectedProducts.length === 0) return;
      
      if (selectedProducts.length > 10) {
          toast.warning('يرجى تحديد 10 منتجات كحد أقصى في كل دفعة لحماية السيرفر من الإرهاق.');
          return;
      }

      const KidaSwal = (await import('./swalUtils.js')).default;
      const confirm = await KidaSwal.fire({
          title: 'نشر جماعي؟',
          text: `هل أنت متأكد من رغبتك بجدولة نشر ${selectedProducts.length} منتجات على منصات ميتا؟ (سيتم النشر تباعاً في الخلفية لتجنب الحظر)`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'نعم، ابدأ النشر',
          cancelButtonText: 'إلغاء'
      });
      
      if (!confirm.isConfirmed) return;

      const toastId = toast.loading("جاري إرسال المنتجات لخوادم النشر...");
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

      try {
          const response = await fetch('/api/social-sync/bulk-publish', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ productIds: selectedProducts }) });
          const data = await response.json();
          if (response.ok) {
              toast.update(toastId, { render: data.message || 'بدأت عملية النشر الجماعي! 🚀', type: "success", isLoading: false, autoClose: 7000 });
              setSelectedProducts([]); // مسح التحديد بعد الإرسال
          } else {
              toast.update(toastId, { render: data.error || 'فشل بدء النشر الجماعي', type: "error", isLoading: false, autoClose: 5000 });
          }
      } catch (error) {
          toast.update(toastId, { render: 'فشل الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
      }
  };

  // دالة مسح السجلات الفاشلة لتنظيف قاعدة البيانات
  const handleClearFailedLogs = async () => {
      const KidaSwal = (await import('./swalUtils.js')).default;
      const confirm = await KidaSwal.fire({
          title: 'تنظيف السجلات الفاشلة؟',
          text: 'هل أنت متأكد من حذف جميع سجلات المزامنة الفاشلة دفعة واحدة؟ (هذا الإجراء سينظف قاعدة البيانات)',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'نعم، نظّف السجلات',
          cancelButtonText: 'إلغاء'
      });
      
      if (!confirm.isConfirmed) return;

      const toastId = toast.loading("جاري التنظيف...");
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

      try {
          const response = await fetch(`/api/social-sync/logs/failed`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
          if (response.ok) {
              toast.update(toastId, { render: 'تم تنظيف السجلات الفاشلة بنجاح! 🧹', type: "success", isLoading: false, autoClose: 3000 });
              fetchSyncLogs(null); // تحديث الواجهة فوراً
          } else {
              const data = await response.json();
              toast.update(toastId, { render: data.error || 'حدث خطأ أثناء التنظيف', type: "error", isLoading: false, autoClose: 3000 });
          }
      } catch (error) {
          toast.update(toastId, { render: 'فشل الاتصال بالخادم', type: "error", isLoading: false, autoClose: 3000 });
      }
  };

  const filteredProducts = useMemo(() => {
      return (Array.isArray(products) ? products : []).filter(product => {
      let matchesSearch = true;
      if (searchTerm) {
          const term = searchTerm.toLowerCase();
          const matchName = product.name?.toLowerCase().includes(term);
          const matchSku = product.variants?.some(v => v.sku?.toLowerCase().includes(term));
          matchesSearch = matchName || matchSku;
      }

      let matchesCategory = true;
      if (categoryFilter !== 'all') {
          matchesCategory = product.category?.includes(categoryFilter);
      }

      let matchesStock = true;
      if (stockFilter !== 'all') {
          const totalStock = product.variants ? product.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
          if (stockFilter === 'out') matchesStock = totalStock === 0;
          if (stockFilter === 'low') matchesStock = totalStock > 0 && totalStock <= 2;
      }

      let matchesWarehouse = true;
      if (warehouseFilter !== 'all') {
          let settingsObj = product.settings;
          if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
          matchesWarehouse = settingsObj?.warehouse === warehouseFilter;
      }

      let matchesColor = true;
      if (colorFilter !== 'all') {
          matchesColor = product.variants && product.variants.some(v => 
              v.attributes && v.attributes.some(a => 
                  (a.property_type === 'color' || a.property_name === 'اللون') && a.value === colorFilter
              )
          );
      }

      let matchesSize = true;
      if (sizeFilter !== 'all') {
          matchesSize = product.variants && product.variants.some(v => 
              v.attributes && v.attributes.some(a => 
                  (a.property_name === 'المقاس' || a.property_name === 'العمر') && a.value === sizeFilter
              )
          );
      }

      let matchesPin = true;
      if (pinFilter === 'pinned') {
          let settingsObj = product.settings;
          if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
          matchesPin = settingsObj?.is_pinned === true;
      } else if (pinFilter === 'unpinned') {
          let settingsObj = product.settings;
          if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
          matchesPin = settingsObj?.is_pinned !== true;
      }

      let matchesStatus = true;
      if (statusFilter === 'active') matchesStatus = Number(product.is_active) !== 0;
      if (statusFilter === 'hidden') matchesStatus = Number(product.is_active) === 0;

      return matchesSearch && matchesCategory && matchesStock && matchesWarehouse && matchesColor && matchesSize && matchesPin && matchesStatus;
      });
  }, [products, searchTerm, categoryFilter, stockFilter, warehouseFilter, colorFilter, sizeFilter, pinFilter, statusFilter]);

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredProducts.slice(indexOfFirstItem, indexOfLastItem);
  
  const canReorder = adminRole !== 'vendor' && !sortConfig.key && viewMode === 'active' && !searchTerm && categoryFilter === 'all' && stockFilter === 'all' && warehouseFilter === 'all' && colorFilter === 'all' && sizeFilter === 'all' && pinFilter === 'all' && statusFilter === 'all';

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const currentIds = currentItems.map(p => p.id);
      const newSelection = [...new Set([...selectedProducts, ...currentIds])];
      setSelectedProducts(newSelection);
    } else {
      const currentIds = currentItems.map(p => p.id);
      setSelectedProducts(prev => prev.filter(id => !currentIds.includes(id)));
    }
  };

  const handleBulkStatusChange = async (isActive) => {
    if (selectedProducts.length === 0) return;
    const action = isActive ? 'تفعيل' : 'تعطيل';
    const activeValue = isActive ? 1 : 0;
    if (window.confirm(`هل أنت متأكد من ${action} ${selectedProducts.length} منتجات؟`)) {
      
      // تحديث الواجهة فوراً
      setProducts(prev => prev.map(p => selectedProducts.includes(p.id) ? { ...p, is_active: activeValue } : p));
      
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const response = await fetch('/api/products/bulk/status', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ ids: selectedProducts, is_active: activeValue, active: activeValue, status: activeValue })
        });

        const resData = await response.json();
        if (!response.ok) throw new Error(resData.message || resData.error || `فشل ${action} المنتجات.`);

        toast.success(`تم ${action} المنتجات المحددة بنجاح!`);
        setSelectedProducts([]);
        fetchProducts();
      } catch (err) { 
        toast.error(`خطأ: ${err.message}`); 
        fetchProducts();
      }
    }
  };

  const handleToggleActive = async (product) => {
    const isActiveNum = Number(product.is_active) !== 0 ? 0 : 1;
    setProducts(prev => prev.map(p => p.id === product.id ? { ...p, is_active: isActiveNum } : p));
    
    try {
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      const response = await fetch('/api/products/bulk/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ ids: [product.id], is_active: isActiveNum, active: isActiveNum, status: isActiveNum })
      });

      if (!response.ok) throw new Error('فشل تحديث حالة المنتج.');
      fetchProducts();
    } catch (err) { 
      toast.error(`خطأ: ${err.message}`); 
      fetchProducts();
    }
  };

  const handleBulkAddToCollection = async () => {
    if (selectedProducts.length === 0 || !targetCollection) return;
    if (window.confirm(`هل أنت متأكد من إضافة ${selectedProducts.length} منتجات إلى تصنيف "${targetCollection}"؟`)) {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const response = await fetch('/api/products/bulk/collections', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ ids: selectedProducts, collectionName: targetCollection })
            });
            
            const resData = await response.json();
            if (!response.ok) throw new Error(resData.message || resData.error || 'فشل إضافة المنتجات للتصنيف.');
            
            alert('تمت الإضافة بنجاح!');
            setSelectedProducts([]);
            setTargetCollection('');
            fetchProducts();
        } catch (err) {
            alert(`خطأ: ${err.message}`);
        }
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedProducts.length === 0) return;
    const confirmMsg = viewMode === 'trash' ? `هل أنت متأكد من الحذف النهائي لـ ${selectedProducts.length} منتجات؟` : `هل أنت متأكد من نقل ${selectedProducts.length} منتجات لسلة المحذوفات؟`;
    if (window.confirm(confirmMsg)) {
      
      // تحديث الواجهة فوراً وحذف المنتجات المحددة من الجدول
      setProducts(prev => prev.filter(p => !selectedProducts.includes(p.id)));
      
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const url = viewMode === 'trash' ? '/api/products/bulk/force' : '/api/products/bulk';
        const response = await fetch(url, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ ids: selectedProducts })
        });
        if (!response.ok) throw new Error('فشل حذف المنتجات.');
        alert('تمت العملية بنجاح!');
        setSelectedProducts([]);
        fetchProducts();
      } catch (err) { 
        alert(`خطأ: ${err.message}`); 
        fetchProducts();
      }
    }
  };

  // دالة للاستعادة الجماعية للمنتجات من سلة المحذوفات
  const handleBulkRestore = async () => {
    if (selectedProducts.length === 0) return;
    if (window.confirm(`هل أنت متأكد من استعادة ${selectedProducts.length} منتجات من سلة المحذوفات؟`)) {
      setProducts(prev => prev.filter(p => !selectedProducts.includes(p.id))); // التحديث اللحظي للواجهة
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const response = await fetch('/api/products/bulk/restore-trash', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ ids: selectedProducts })
        });
        if (!response.ok) throw new Error('فشل استعادة المنتجات.');
        toast.success('تمت استعادة المنتجات المحددة بنجاح!');
        setSelectedProducts([]);
        fetchProducts();
      } catch (err) { 
        toast.error(`خطأ: ${err.message}`); 
        fetchProducts();
      }
    }
  };

  // دالة لتغيير المخزن للمنتجات المحددة
  const handleBulkChangeWarehouse = async () => {
    if (selectedProducts.length === 0 || !targetWarehouse) return;
    const actualWarehouse = targetWarehouse === 'none' ? '' : targetWarehouse;
    
    if (window.confirm(`هل أنت متأكد من نقل ${selectedProducts.length} منتجات إلى "${actualWarehouse || 'بدون مخزن'}"؟`)) {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const response = await fetch('/api/products/bulk/warehouse', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ ids: selectedProducts, warehouse: actualWarehouse })
            });
            const resData = await response.json();
            if (!response.ok) throw new Error(resData.message || resData.error || 'فشل تحديث المخزن.');
            alert('تم نقل المنتجات بنجاح! 📦');
            setSelectedProducts([]);
            setTargetWarehouse('');
            fetchProducts(); // تحديث الجدول فوراً
        } catch (err) { alert(`خطأ: ${err.message}`); }
    }
  };

  // دالة لتثبيت المنتج في المقدمة (تمييز)
  const handleTogglePin = async (product) => {
      let settingsObj = product.settings;
      if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
      const isCurrentlyPinned = settingsObj?.is_pinned === true;
      const newPinStatus = !isCurrentlyPinned;

      // تحديث الواجهة فوراً
      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, settings: { ...settingsObj, is_pinned: newPinStatus } } : p));

      try {
          const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
          const response = await fetch(`/api/products/${product.id}/pin`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ is_pinned: newPinStatus })
          });
          if (!response.ok) throw new Error('فشل التثبيت');
      } catch (err) {
          alert(`خطأ: ${err.message}`);
          fetchProducts(); // التراجع في حال الفشل
      }
  };

  // دالة لنسخ رابط المنتج المباشر لمشاركته مع الزبائن
  const copyProductLink = (slug, id) => {
      const link = `https://www.kida-iq.app/product/${slug || id}`;
      navigator.clipboard.writeText(link);
      toast.success('تم نسخ رابط المنتج بنجاح 🔗');
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  const isFiltered = new URLSearchParams(location.search).has('attribute_id');

  const nextPublishTime = useMemo(() => {
      const lastSuccessLog = syncLogs.find(log => log.status === 'success');
      if (!lastSuccessLog) return null;
      
      const lastTimeStr = lastSuccessLog.created_at.includes('Z') ? lastSuccessLog.created_at : lastSuccessLog.created_at + 'Z';
      const lastTime = new Date(lastTimeStr).getTime();
      const intervalMs = parseInt(autoPublishInterval, 10) * 60 * 60 * 1000;
      return new Date(lastTime + intervalMs);
  }, [syncLogs, autoPublishInterval]);

  let nextPublishText = "في أقرب دورة مجدولة للخادم";
  if (nextPublishTime) {
      if (nextPublishTime.getTime() <= Date.now()) {
          nextPublishText = "الآن (سيبدأ النشر تلقائياً مع دورة الخادم القادمة)";
      } else {
          nextPublishText = nextPublishTime.toLocaleString('ar-IQ', {
              hour: '2-digit', minute: '2-digit', hour12: true, month: 'short', day: 'numeric'
          });
      }
  }

  if (loading) return <LoadingSpinner />;
  if (error) return <div className="container error">خطأ: {error}</div>;

  return (
    <div className="container admin-product-list-page">
      {/* شريط العنوان المدمج والاحترافي */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', backgroundColor: 'var(--bg-card)', padding: '15px 20px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <h1 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text-main)', fontWeight: '800' }}>إدارة المنتجات</h1>
                  <Link to={adminRole === 'vendor' ? "/vendor-products/new" : "/kida-secure-panel/products/new"} className="add-product-button" style={{ margin: 0, padding: '10px 20px', fontSize: '0.95rem', whiteSpace: 'nowrap' }}><FontAwesomeIcon icon={faPlusCircle} /> إضافة منتج</Link>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>

              <Link 
                  to={adminRole === 'vendor' ? "/vendor-stats" : "/kida-secure-panel/stats"} 
                  className="back-button" 
                  style={{ margin: 0, padding: '8px 16px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', border: '1px solid var(--border-color)', borderRadius: '50px', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', boxShadow: 'none' }}
              >
                  <FontAwesomeIcon icon={faArrowRight} />
                  <span>القائمة الرئيسية</span>
              </Link>
          </div>
      
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <button 
                  onClick={() => {
                      if (selectedProducts.length !== 1) {
                          toast.warning('يرجى تحديد منتج واحد فقط من الجدول لإجراء تسوية المخزن (الكسر).');
                          return;
                      }
                      handleInventoryAdjustment(selectedProducts[0]);
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#e74c3c', fontSize: '1.4rem', position: 'relative', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s ease' }} 
                  title="تسوية مخزن (إخراج كمية كسر/توالف)"
                  onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.15)'}
                  onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
              >
                  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 4px 6px rgba(231,76,60,0.3))' }}>
                      <path d="M2 6h7l2 3-2 4 1 5H2V6z" fill="rgba(231, 76, 60, 0.15)"></path>
                      <path d="M22 6h-7l2 3-2 4 1 5h6V6z" fill="rgba(231, 76, 60, 0.15)"></path>
                      <line x1="2" y1="10" x2="6" y2="10"></line>
                      <line x1="2" y1="14" x2="7" y2="14"></line>
                      <line x1="22" y1="10" x2="18" y2="10"></line>
                      <line x1="22" y1="14" x2="17" y2="14"></line>
                  </svg>
              </button>

              <button 
                  onClick={() => setViewMode(viewMode === 'active' ? 'trash' : 'active') } 
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: viewMode === 'active' ? '#7f8c8d' : '#e67e22', fontSize: '1.4rem', position: 'relative', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s ease' }} 
                  title={viewMode === 'active' ? 'عرض سلة المحذوفات' : 'العودة للمنتجات النشطة'}
                  onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.15)'}
                  onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
              >
                  {viewMode === 'active' ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: trashCount > 0 ? 'drop-shadow(0 4px 6px rgba(231,76,60,0.3))' : 'drop-shadow(0 4px 6px rgba(127,140,141,0.3))', color: trashCount > 0 ? '#e74c3c' : '#7f8c8d', transition: 'all 0.3s ease' }}>
                          <path d="M3 6h18"></path>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" fill={trashCount > 0 ? 'rgba(231,76,60,0.15)' : 'rgba(127,140,141,0.15)'}></path>
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" fill={trashCount > 0 ? 'rgba(231,76,60,0.15)' : 'rgba(127,140,141,0.15)'}></path>
                          <line x1="10" y1="11" x2="10" y2="17"></line>
                          <line x1="14" y1="11" x2="14" y2="17"></line>
                      </svg>
                  ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 4px 6px rgba(230,126,34,0.3))', color: '#e67e22', transition: 'all 0.3s ease' }}>
                          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" fill="rgba(230, 126, 34, 0.15)"></path>
                          <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                          <line x1="12" y1="22.08" x2="12" y2="12"></line>
                      </svg>
                  )}
                  {viewMode === 'active' && trashCount > 0 && (
                      <span className="trash-badge-pulse" style={{ fontSize: '0.65rem', backgroundColor: '#e74c3c', color: 'white', borderRadius: '50%', width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', position: 'absolute', top: '-2px', left: '-5px', border: '1.5px solid white', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}>
                          {trashCount}
                      </span>
                  )}
              </button>
          </div>
      </div>
      {enlargedImage && (
        <div className="lightbox-overlay" onClick={() => setEnlargedImage(null)}>
            <span className="lightbox-close" onClick={() => setEnlargedImage(null)}>&times;</span>
            <img src={sanitizeImageUrl(enlargedImage)} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="Enlarged" />
        </div>
      )}

      <KidaModal
          isOpen={!!quickEditProduct}
          onClose={() => setQuickEditProduct(null)}
          title={`تعديل مخزون: ${quickEditProduct?.name}`}
          icon={faBoxes}
          maxWidth="600px"
      >
                {quickEditProduct && (
                    <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {quickEditProduct.variants && quickEditProduct.variants.map(v => (
                        <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--hover-bg)', padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ fontWeight: 'bold', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                {v.image_url ? <img src={sanitizeImageUrl(v.image_url)} alt="" style={{width: '35px', height: '35px', borderRadius: '6px', objectFit: 'cover'}} /> : null}
                                <span>{v.attributes && v.attributes.length > 0 ? v.attributes.map(a => a.value).join(' - ') : 'الافتراضي'}</span>
                                {v.sku && <span style={{ fontSize: '0.8rem', color: '#888', backgroundColor: 'var(--bg-card)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>{v.sku}</span>}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>الكمية:</label>
                                <FastInput 
                                    type="number" 
                                    value={v.stock_quantity} 
                                    onChange={(e) => handleStockInputChange(v.id, e.target.value)}
                                    style={{width: '90px', padding: '8px', borderRadius: '8px', border: '1px solid var(--primary-color)', textAlign: 'center', fontSize: '1rem', fontWeight: 'bold', color: 'var(--primary-color)'}}
                                    min="0"
                                />
                            </div>
                        </div>
                    ))}
                </div>
                <div style={{marginTop: '20px', textAlign: 'left'}}>
                    <button onClick={saveQuickStock} className="action-button edit" disabled={savingStock} style={{padding: '10px 20px'}}>
                        {savingStock ? 'جاري الحفظ...' : <><FontAwesomeIcon icon={faSave} /> حفظ التغييرات</>}
                    </button>
                </div>
                    </>
                )}
      </KidaModal>

      <KidaModal
          isOpen={!!quickEditPriceProduct}
          onClose={() => setQuickEditPriceProduct(null)}
          title={`تعديل أسعار: ${quickEditPriceProduct?.name}`}
          icon={faTag}
          maxWidth="800px"
      >
                {quickEditPriceProduct && (
                    <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    {quickEditPriceProduct.variants && quickEditPriceProduct.variants.map(v => (
                        <div key={v.id} style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '15px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                {v.image_url ? <img src={sanitizeImageUrl(v.image_url)} alt="" style={{width: '35px', height: '35px', borderRadius: '6px', objectFit: 'cover'}} /> : null}
                                <span>{v.attributes && v.attributes.length > 0 ? v.attributes.map(a => a.value).join(' - ') : 'الافتراضي'}</span>
                                {v.sku && <span style={{ fontSize: '0.8rem', color: '#888', backgroundColor: 'var(--bg-card)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>{v.sku}</span>}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px', fontWeight: 'bold' }}>سعر التكلفة</label>
                                    <FastInput 
                                        type="number" 
                                        value={v.cost_price || ''} 
                                        onChange={(e) => handlePriceInputChange(v.id, 'cost_price', e.target.value)}
                                        style={{width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box'}}
                                        placeholder="0"
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px', fontWeight: 'bold' }}>سعر البيع</label>
                                    <FastInput 
                                        type="number" 
                                        value={v.selling_price} 
                                        onChange={(e) => handlePriceInputChange(v.id, 'selling_price', e.target.value)}
                                        style={{width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box'}}
                                        placeholder="0"
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: '#e74c3c', marginBottom: '5px', fontWeight: 'bold' }}>سعر التخفيض</label>
                                    <FastInput 
                                        type="number" 
                                        value={v.sale_price || ''} 
                                        onChange={(e) => handlePriceInputChange(v.id, 'sale_price', e.target.value)}
                                        style={{width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ffb3b3', backgroundColor: '#fff5f5', boxSizing: 'border-box', color: '#e74c3c'}}
                                        placeholder="0 (اختياري)"
                                    />
                                </div>
                            </div>
                            {/* مؤشر الربح الخاص بكل متغير */}
                            {(() => {
                                const c = parseFloat(v.cost_price);
                                const s = parseFloat(v.selling_price);
                                const sale = parseFloat(v.sale_price);
                                const activeSell = (sale > 0 && sale < s) ? sale : s;
                                
                                if (c > 0 && activeSell > 0) {
                                    const profit = activeSell - c;
                                    const percentage = Math.round((profit / c) * 100);
                                    let config = { color: '#e74c3c', bg: '#fdedec', label: 'خسارة أو بدون ربح' };
                                    
                                    if (percentage >= 50) config = { color: '#27ae60', bg: '#eafaf1', label: 'ربح ممتاز' };
                                    else if (percentage >= 35) config = { color: '#e67e22', bg: '#fdf2e9', label: 'ربح جيد' };
                                    else if (percentage >= 20) config = { color: '#f1c40f', bg: '#fef9e7', label: 'ربح متوسط', colorDark: '#d4ac0d' };
                                    else if (percentage >= 10) config = { color: '#7f8c8d', bg: '#f8f9fa', label: 'ربح منخفض' };
                                    else if (percentage > 0) config = { color: '#e74c3c', bg: '#fdedec', label: 'ربح ضعيف جداً' };
                                    
                                    const finalColor = config.colorDark || config.color;
                                    
                                    return (
                                        <div style={{ marginTop: '10px', padding: '10px 15px', backgroundColor: config.bg, border: `1px dashed ${config.color}`, borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ color: finalColor, fontWeight: 'bold', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <FontAwesomeIcon icon={percentage >= 50 ? faCheck : faExclamationTriangle} />
                                                {config.label}
                                            </span>
                                            <div style={{ display: 'flex', gap: '15px' }}>
                                                <span style={{ color: finalColor, fontSize: '0.85rem' }}>هامش الربح: <strong>{percentage}%</strong></span>
                                                <span style={{ color: finalColor, fontSize: '0.85rem' }}>الصافي: <strong>{profit.toLocaleString()} د.ع</strong></span>
                                            </div>
                                        </div>
                                    );
                                }
                                return null;
                            })()}
                        </div>
                    ))}
                </div>
                <div style={{marginTop: '20px', textAlign: 'left'}}>
                    <button onClick={saveQuickPrice} className="action-button edit" disabled={savingPrice} style={{padding: '10px 20px'}}>
                        {savingPrice ? 'جاري الحفظ...' : <><FontAwesomeIcon icon={faSave} /> حفظ التغييرات</>}
                    </button>
                </div>
                    </>
                )}
      </KidaModal>

      {/* نافذة إحصائيات المبيعات والأرباح */}
      <KidaModal
          isOpen={statsModalOpen}
          onClose={() => setStatsModalOpen(false)}
          title={`إحصائيات الأرباح والمبيعات`}
          icon={faChartLine}
          maxWidth="500px"
      >
          {currentStats?.loading ? (
              <div style={{ padding: '40px', textAlign: 'center' }}><LoadingSpinner /></div>
          ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                      <h3 style={{ margin: 0, color: 'var(--text-main)' }}>{currentStats?.product?.name}</h3>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: '5px 0 0 0' }}>إحصائيات المنتج منذ إضافته للمتجر</p>
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '15px' }}>
                      <div style={{ backgroundColor: '#ebf5fb', border: '1px solid #b6d4fe', padding: '20px 10px', borderRadius: '16px', textAlign: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.03)' }}>
                          <div style={{ color: '#2980b9', fontSize: '0.95rem', fontWeight: 'bold', marginBottom: '10px' }}>القطع المباعة</div>
                          <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#1a5276' }}>{currentStats?.totalSold}</div>
                          <div style={{ fontSize: '0.85rem', color: '#2980b9', opacity: 0.8 }}>قطعة</div>
                      </div>
                      <div style={{ backgroundColor: '#eafaf1', border: '1px solid #a9dfbf', padding: '20px 10px', borderRadius: '16px', textAlign: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.03)' }}>
                          <div style={{ color: '#27ae60', fontSize: '0.95rem', fontWeight: 'bold', marginBottom: '10px' }}>إجمالي المبيعات</div>
                          <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#1e8449' }}>{currentStats?.revenue?.toLocaleString()}</div>
                          <div style={{ fontSize: '0.85rem', color: '#27ae60', opacity: 0.8 }}>د.ع</div>
                      </div>
                    {adminRole !== 'vendor' && (
                      <div style={{ backgroundColor: '#fef9e7', border: '1px solid #f1c40f', padding: '20px 10px', borderRadius: '16px', textAlign: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.03)' }}>
                          <div style={{ color: '#f39c12', fontSize: '0.95rem', fontWeight: 'bold', marginBottom: '10px' }}>صافي الأرباح</div>
                          <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#d68910' }}>{currentStats?.profit?.toLocaleString()}</div>
                          <div style={{ fontSize: '0.85rem', color: '#f39c12', opacity: 0.8 }}>د.ع</div>
                      </div>
                    )}
                  </div>
                  
                  {currentStats?.error && (
                      <div style={{ marginTop: '15px', padding: '12px', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '8px', fontSize: '0.85rem', textAlign: 'center', border: '1px solid #fca5a5' }}>
                          ⚠️ عذراً، الإحصائيات المعروضة صفرية حالياً لعدم وجود مسار الإحصائيات (API) في الخادم. يرجى إضافته.
                      </div>
                  )}
              </div>
          )}
      </KidaModal>

      {/* نافذة سجل السوشيال ميديا */}
      <KidaModal
          isOpen={syncLogsModalOpen}
          onClose={() => setSyncLogsModalOpen(false)}
          title="سجل النشر والمزامنة"
          icon={faShareNodes}
          maxWidth="900px"
      >
          {loadingLogs ? (
              <div style={{ padding: '40px', textAlign: 'center' }}><LoadingSpinner /></div>
          ) : (
              <div style={{ maxHeight: '70vh', overflowY: 'auto', paddingRight: '5px' }}>
                  {/* إعدادات النشر التلقائي */}
                  <div style={{ backgroundColor: 'var(--hover-bg)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                          <h4 style={{ margin: '0 0 5px 0', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <FontAwesomeIcon icon={faClock} style={{ color: 'var(--primary-color)' }} /> مدة النشر التلقائي (الجدولة)
                          </h4>
                          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>تحديد الفاصل الزمني بين كل عملية نشر تلقائي وأخرى.</p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <select 
                              value={autoPublishInterval} 
                              onChange={(e) => setAutoPublishInterval(e.target.value)}
                              style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', outline: 'none', cursor: 'pointer' }}
                          >
                              <option value="1">كل ساعة</option>
                              <option value="2">كل ساعتين</option>
                              <option value="3">كل 3 ساعات</option>
                              <option value="6">كل 6 ساعات</option>
                              <option value="12">كل 12 ساعة</option>
                              <option value="24">كل 24 ساعة (يومياً)</option>
                          </select>
                          <button onClick={handleSaveInterval} className="action-button edit" style={{ margin: 0, padding: '10px 20px', borderRadius: '8px' }}>
                              <FontAwesomeIcon icon={faSave} /> حفظ
                          </button>
                      </div>
                      
                      {/* إشعار موعد النشر التلقائي القادم */}
                      <div style={{ width: '100%', marginTop: '5px', padding: '12px 15px', backgroundColor: 'rgba(142, 68, 173, 0.08)', borderRadius: '12px', border: '1px dashed rgba(142, 68, 173, 0.3)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.95rem', color: '#8e44ad', fontWeight: 'bold' }}>
                          <FontAwesomeIcon icon={faSyncAlt} spin={nextPublishTime && nextPublishTime.getTime() <= Date.now()} /> 
                          <span>موعد النشر التلقائي القادم:</span>
                          <span style={{ color: 'var(--text-main)' }}>{nextPublishText}</span>
                      </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                      <h4 style={{ margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <FontAwesomeIcon icon={faList} style={{ color: 'var(--primary-color)' }} /> سجل العمليات
                      </h4>
                      {syncLogs.some(log => log.status === 'failed') && (
                          <button onClick={handleClearFailedLogs} className="action-button delete" style={{ margin: 0, padding: '8px 15px', fontSize: '0.85rem', borderRadius: '8px' }}>
                              <FontAwesomeIcon icon={faTrashAlt} /> تنظيف السجلات الفاشلة
                          </button>
                      )}
                  </div>

                  {syncLogs.length === 0 ? (
                      <p style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>لم تتم أي عمليات مزامنة حتى الآن.</p>
                  ) : (
                      <div className="table-responsive">
                          <table className="admin-product-table" style={{ minWidth: '700px' }}>
                              <thead>
                                  <tr>
                                      <th>التاريخ (أحدث)</th>
                                      <th>المنتج</th>
                                      <th>المنصة</th>
                                      <th>الحالة</th>
                                      <th>ملاحظات / تفاصيل</th>
                                      <th>إجراءات</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  {syncLogs.map(log => (
                                      <tr key={log.id} style={{ backgroundColor: log.status === 'failed' ? '#fdf2f2' : 'transparent' }}>
                                          <td dir="ltr" style={{ fontSize: '0.85rem' }}>{new Date(log.created_at).toLocaleString('en-GB')}</td>
                                          <td>
                                              <div className="product-cell-content">
                                                  <img src={sanitizeImageUrl(log.product_image) || 'https://placehold.co/40x40?text=KIDA'} alt="" style={{ width: '40px', height: '40px', borderRadius: '4px', objectFit: 'cover' }} />
                                                  <span style={{ fontSize: '0.85rem', whiteSpace: 'normal', maxWidth: '180px' }}>{log.product_name || `منتج محذوف #${log.product_id}`}</span>
                                              </div>
                                          </td>
                                          <td style={{ fontWeight: 'bold', color: log.platform === 'facebook' ? '#1877f2' : '#e1306c' }}>
                                              {log.platform === 'facebook' ? 'فيسبوك' : 'إنستغرام'}
                                          </td>
                                          <td>
                                              {log.status === 'success' ? <span className="status-badge ok" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>نجاح</span> : <span className="status-badge out" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>فشل</span>}
                                          </td>
                                          <td style={{ whiteSpace: 'normal', maxWidth: '200px', fontSize: '0.8rem', color: log.status === 'success' ? '#27ae60' : '#c0392b' }}>
                                              {log.status === 'success' && log.post_id ? (
                                                  <a href={log.platform === 'facebook' ? `https://facebook.com/${log.post_id}` : `https://instagram.com/`} target="_blank" rel="noreferrer" style={{ color: '#3498db', textDecoration: 'none', fontWeight: 'bold' }}>رابط المنشور 🔗</a>
                                              ) : (
                                                  log.error_message || '-'
                                              )}
                                          </td>
                                          <td style={{ textAlign: 'center' }}>
                                              {log.status === 'failed' && log.product_id && (
                                                  <button 
                                                      onClick={() => handleRetrySync(log.product_id)} 
                                                      className="action-btn-icon" 
                                                      style={{ backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', border: '1px solid rgba(52, 152, 219, 0.3)', margin: '0 auto' }}
                                                      title="إعادة النشر (Retry)"
                                                  >
                                                      <FontAwesomeIcon icon={faSyncAlt} />
                                                  </button>
                                              )}
                                          </td>
                                      </tr>
                                  ))}
                              </tbody>
                          </table>
                      </div>
                  )}
              </div>
          )}
      </KidaModal>

      {isFiltered && (
          <div style={{marginBottom: '20px'}}>
              <Link to={adminRole === 'vendor' ? "/vendor-products" : "/kida-secure-panel/products"} className="action-button delete" style={{display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>
                  <FontAwesomeIcon icon={faTimes} /> إلغاء الفلتر (عرض الكل)
              </Link>
          </div>
      )}

      {/* شريط البحث والفلتر المدمج الاحترافي */}
      <div className="admin-filter-section" style={{ backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 10px rgba(0,0,0,0.02)', marginBottom: '20px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <div className="search-input-wrapper" style={{ flex: '1 1 250px', position: 'relative' }}>
                  <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ position: 'absolute', left: '15px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                  <input 
                      type="text" 
                      placeholder="ابحث باسم المنتج أو الرمز (SKU)..." 
                      value={searchTerm}
                      onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                      className="search-input"
                      style={{ padding: '10px 15px 10px 40px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.95rem', width: '100%', backgroundColor: 'var(--hover-bg)', transition: 'all 0.2s ease', margin: 0, outline: 'none' }}
                  />
              </div>
              
              <select 
                  value={categoryFilter} 
                  onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
                  style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', flex: '1 1 140px', outline: 'none', cursor: 'pointer', margin: 0 }}
              >
                  <option value="all">جميع الأقسام</option>
                  {categories.map(cat => (
                      <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
              </select>

              <select 
                  value={stockFilter} 
                  onChange={(e) => { setStockFilter(e.target.value); setCurrentPage(1); }}
                  style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', flex: '1 1 140px', outline: 'none', cursor: 'pointer', margin: 0 }}
              >
                  <option value="all">المخزون (الكل)</option>
                  <option value="low">مخزون منخفض</option>
                  <option value="out">نفذت الكمية</option>
              </select>

              <select 
                  value={statusFilter} 
                  onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                  style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', flex: '1 1 140px', outline: 'none', cursor: 'pointer', margin: 0 }}
              >
                  <option value="all">الحالة (الكل)</option>
                  <option value="active">نشط فقط</option>
                  <option value="hidden">مخفي فقط</option>
              </select>
              
              <div style={{ position: 'relative' }} ref={colorFilterRef}>
                  <button 
                      type="button"
                      onClick={() => setIsColorFilterOpen(!isColorFilterOpen)}
                      style={{
                          width: '42px', height: '42px', borderRadius: '10px', border: '2px solid var(--border-color)',
                          backgroundColor: colorFilter !== 'all' ? (uniqueColors.find(c => c.value === colorFilter)?.display_value || '#ccc') : 'transparent',
                          backgroundImage: colorFilter === 'all' ? 'linear-gradient(45deg, #ff0000, #ff7f00, #ffff00, #00ff00, #0000ff, #4b0082, #9400d3)' : 'none',
                          cursor: 'pointer', padding: 0, margin: 0,
                          boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                          transition: 'transform 0.2s',
                          flexShrink: 0
                      }}
                      title={colorFilter === 'all' ? 'تصفية حسب اللون (الكل)' : `اللون المختار: ${colorFilter}`}
                  />
                  {isColorFilterOpen && (
                      <div style={{
                          position: 'absolute', top: '100%', right: 0, marginTop: '8px', zIndex: 100,
                          backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px',
                          padding: '12px', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', display: 'flex', gap: '8px', flexWrap: 'wrap',
                          width: '220px'
                      }}>
                          <button 
                              onClick={() => { setColorFilter('all'); setIsColorFilterOpen(false); setCurrentPage(1); }}
                              style={{
                                  width: '100%', padding: '8px', borderRadius: '8px', border: 'none',
                                  backgroundColor: colorFilter === 'all' ? 'var(--primary-color)' : 'var(--hover-bg)',
                                  color: colorFilter === 'all' ? 'white' : 'var(--text-main)', cursor: 'pointer',
                                  fontSize: '0.9rem', fontWeight: 'bold', marginBottom: '4px'
                              }}
                          >
                              جميع الألوان
                          </button>
                          {uniqueColors.map((c, idx) => (
                              <button
                                  key={idx}
                                  onClick={() => { setColorFilter(c.value); setIsColorFilterOpen(false); setCurrentPage(1); }}
                                  style={{
                                      position: 'relative',
                                      width: '32px', height: '32px', borderRadius: '8px', 
                                      border: colorFilter === c.value ? '2px solid var(--primary-color)' : '1px solid var(--border-color)',
                                      backgroundColor: c.display_value || '#ccc', cursor: 'pointer',
                                      transform: colorFilter === c.value ? 'scale(1.1)' : 'scale(1)',
                                      transition: 'transform 0.2s',
                                      overflow: 'visible',
                                      padding: 0
                                  }}
                                  title={`${c.value} (${c.count} منتجات)`}
                              >
                                  <span style={{ position: 'absolute', bottom: '-6px', left: '-6px', backgroundColor: '#2c3e50', color: '#fff', fontSize: '0.65rem', fontWeight: 'bold', minWidth: '16px', height: '16px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--bg-card)', padding: '0 3px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>{c.count}</span>
                              </button>
                          ))}
                      </div>
                  )}
              </div>

              <div style={{ position: 'relative' }} ref={sizeFilterRef}>
                  <button 
                      type="button"
                      onClick={() => setIsSizeFilterOpen(!isSizeFilterOpen)}
                      style={{
                          width: '42px', height: '42px', borderRadius: '10px', border: '2px solid var(--border-color)',
                          backgroundColor: sizeFilter !== 'all' ? 'var(--primary-color)' : 'var(--bg-body)',
                          color: sizeFilter !== 'all' ? '#fff' : 'var(--text-main)',
                          fontSize: '0.85rem', fontWeight: 'bold',
                          cursor: 'pointer', padding: 0, margin: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                          transition: 'transform 0.2s',
                          flexShrink: 0
                      }}
                      title={sizeFilter === 'all' ? 'تصفية حسب المقاس (الكل)' : `المقاس المختار: ${sizeFilter}`}
                  >
                      {sizeFilter === 'all' ? <span style={{fontSize: '0.75rem'}}>S/M</span> : sizeFilter.replace(/\s*(سنة|سنوات|شهر|شهور|أشهر|سنه)\s*/g, '').replace(/\s*-\s*/g, '-')}
                  </button>
                  {isSizeFilterOpen && (
                      <div style={{
                          position: 'absolute', top: '100%', right: 0, marginTop: '8px', zIndex: 100,
                          backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px',
                          padding: '12px', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', display: 'flex', flexWrap: 'wrap', gap: '8px',
                          width: '230px', maxHeight: '250px', overflowY: 'auto'
                      }}>
                          <button 
                              onClick={() => { setSizeFilter('all'); setIsSizeFilterOpen(false); setCurrentPage(1); }}
                              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: 'none', backgroundColor: sizeFilter === 'all' ? 'var(--primary-color)' : 'var(--hover-bg)', color: sizeFilter === 'all' ? 'white' : 'var(--text-main)', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 'bold', textAlign: 'center', marginBottom: '4px' }}
                          >
                              جميع المقاسات
                          </button>
                          {uniqueSizes.map((s, idx) => (
                              <button
                                  key={idx}
                              onClick={() => { setSizeFilter(s.value); setIsSizeFilterOpen(false); setCurrentPage(1); }}
                              style={{ position: 'relative', width: '46px', height: '46px', borderRadius: '8px', border: sizeFilter === s.value ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: sizeFilter === s.value ? 'var(--primary-color)' : 'var(--bg-body)', color: sizeFilter === s.value ? 'white' : 'var(--text-main)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: sizeFilter === s.value ? 'scale(1.05)' : 'scale(1)', transition: 'all 0.2s', overflow: 'visible', padding: 0 }}
                              title={`${s.value} (${s.count} منتجات)`}
                              >
                              {s.value.replace(/\s*(سنة|سنوات|شهر|شهور|أشهر|سنه)\s*/g, '').replace(/\s*-\s*/g, '-')}
                              <span style={{ position: 'absolute', bottom: '-6px', left: '-6px', backgroundColor: '#2c3e50', color: '#fff', fontSize: '0.65rem', fontWeight: 'bold', minWidth: '16px', height: '16px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid var(--bg-card)', padding: '0 3px', boxShadow: '0 2px 4px rgba(0,0,0,0.15)' }}>{s.count}</span>
                              </button>
                          ))}
                      </div>
                  )}
              </div>

              <button 
                  onClick={() => setIsAdvancedFiltersOpen(!isAdvancedFiltersOpen)} 
                  className="action-button" 
                  style={{
                      position: 'relative',
                      width: '42px', height: '42px', borderRadius: '10px', border: '2px solid var(--border-color)',
                      backgroundColor: isAdvancedFiltersOpen ? 'var(--primary-color)' : 'var(--bg-body)',
                      color: isAdvancedFiltersOpen ? '#fff' : 'var(--text-main)',
                      fontSize: '1rem',
                      cursor: 'pointer', padding: 0, margin: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                      transition: 'all 0.2s',
                      flexShrink: 0
                  }}
                  title={isAdvancedFiltersOpen ? 'إخفاء الفلاتر' : 'فلاتر متقدمة'}
              >
                  <FontAwesomeIcon icon={faFilter} />
                  {(warehouseFilter !== 'all' || pinFilter !== 'all') && (
                      <span style={{
                          position: 'absolute',
                          top: '-4px',
                          right: '-4px',
                          width: '14px',
                          height: '14px',
                          backgroundColor: '#e74c3c',
                          borderRadius: '50%',
                          border: '2px solid var(--bg-card)',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                      }}></span>
                  )}
              </button>

              {(searchTerm || categoryFilter !== 'all' || stockFilter !== 'all' || warehouseFilter !== 'all' || colorFilter !== 'all' || sizeFilter !== 'all' || pinFilter !== 'all' || statusFilter !== 'all') && (
                  <button 
                      onClick={() => { setSearchTerm(''); setCategoryFilter('all'); setStockFilter('all'); setWarehouseFilter('all'); setColorFilter('all'); setSizeFilter('all'); setPinFilter('all'); setStatusFilter('all'); setCurrentPage(1); }}
                      className="action-button delete" 
                      style={{
                          width: '42px', height: '42px', borderRadius: '10px',
                          fontSize: '1.1rem',
                          cursor: 'pointer', padding: 0, margin: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                          transition: 'all 0.2s',
                          flexShrink: 0
                      }}
                      title="مسح الفلاتر"
                  >
                      <FontAwesomeIcon icon={faTimes} style={{ margin: 0 }} />
                  </button>
              )}
          </div>

          {/* Advanced Filters */}
          {isAdvancedFiltersOpen && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '15px', paddingTop: '15px', borderTop: '1px dashed var(--border-color)', animation: 'fadeInUp 0.3s ease' }}>
                  <select 
                      value={warehouseFilter} 
                      onChange={(e) => { setWarehouseFilter(e.target.value); setCurrentPage(1); }}
                      style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', flex: '1 1 150px', outline: 'none', cursor: 'pointer', margin: 0 }}
                  >
                      <option value="all">المخزن (الكل)</option>
                      {[...new Set([...uniqueWarehouses, ...managedWarehouses])].map((w, idx) => (
                          <option key={idx} value={w}>{w}</option>
                      ))}
                  </select>

                  <select 
                      value={pinFilter} 
                      onChange={(e) => { setPinFilter(e.target.value); setCurrentPage(1); }}
                      style={{ padding: '10px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.9rem', flex: '1 1 150px', outline: 'none', cursor: 'pointer', margin: 0 }}
                  >
                      <option value="all">التثبيت (الكل)</option>
                      <option value="pinned">المثبتة في المقدمة فقط</option>
                      <option value="unpinned">غير المثبتة</option>
                  </select>
                  
              </div>
          )}
      </div>

      {/* شريط الإجراءات المدمج */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px', backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 10px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <Link to={adminRole === 'vendor' ? "/vendor-products/new" : "/kida-secure-panel/products/new"} className="add-product-button" style={{ margin: 0, padding: '10px 20px', fontSize: '0.95rem', whiteSpace: 'nowrap' }}><FontAwesomeIcon icon={faPlusCircle} /> إضافة منتج</Link>
              {adminRole !== 'vendor' && (
                  <button onClick={() => fetchSyncLogs(null)} className="action-button view" style={{ margin: 0, padding: '10px 20px', fontSize: '0.95rem', backgroundColor: '#8e44ad', color: '#fff', whiteSpace: 'nowrap', border: 'none', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FontAwesomeIcon icon={faHistory} /> سجل الأتمتة الشامل
                  </button>
              )}
          </div>
          {selectedProducts.length > 0 && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--primary-color)', fontSize: '0.9rem' }}>المحدد ({selectedProducts.length}):</strong>
                  
                  {viewMode === 'active' ? (
                      <>
                      {adminRole !== 'vendor' && (
                          <>
                  <button onClick={() => handleBulkStatusChange(true)} className="action-button edit" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#27ae60', margin: 0 }}>
                      <FontAwesomeIcon icon={faCheckCircle} />
                  </button>
                  <button onClick={() => handleBulkStatusChange(false)} className="action-button edit" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#7f8c8d', margin: 0 }}>
                      <FontAwesomeIcon icon={faBan} />
                  </button>                  
                  <button onClick={handleBulkSync} className="action-button edit" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#8e44ad', margin: 0 }} title="نشر المنتجات المحددة على السوشيال ميديا">
                      <FontAwesomeIcon icon={faShareNodes} /> نشر
                  </button>

                  <select value={targetWarehouse} onChange={(e) => setTargetWarehouse(e.target.value)} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.85rem', width: '120px', margin: 0, backgroundColor: 'var(--bg-body)' }}>
                      <option value="">مخزن...</option>
                      <option value="none">-- بدون مخزن --</option>
                      {[...new Set([...uniqueWarehouses, ...managedWarehouses])].map((w, idx) => <option key={idx} value={w}>{w}</option>)}
                  </select>
                  <button onClick={handleBulkChangeWarehouse} className="action-button edit" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#9b59b6', margin: 0 }} title="نقل المخزن"><FontAwesomeIcon icon={faCheck} /></button>

                  <select value={targetCollection} onChange={(e) => setTargetCollection(e.target.value)} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.85rem', width: '120px', margin: 0, backgroundColor: 'var(--bg-body)' }}>
                      <option value="">تصنيف...</option>
                      {collections.map((c, idx) => <option key={idx} value={c.name}>{c.name}</option>)}
                  </select>
                  <button onClick={handleBulkAddToCollection} className="action-button edit" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#f39c12', margin: 0 }} title="إضافة لتصنيف"><FontAwesomeIcon icon={faCheck} /></button>
                          </>
                      )}
                      </>
                  ) : (
                      <button onClick={handleBulkRestore} className="action-button view" style={{ padding: '8px 12px', fontSize: '0.85rem', backgroundColor: '#27ae60', margin: 0 }}>
                          <FontAwesomeIcon icon={faTrashRestore} /> استعادة
                      </button>
                  )}

                  <button onClick={handleDeleteSelected} className="action-button delete" style={{ padding: '8px 15px', fontSize: '0.85rem', margin: 0 }}>
                      <FontAwesomeIcon icon={faTrashAlt} /> حذف
                  </button>
              </div>
          )}
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: 'auto' }}>
              <select 
                  value={itemsPerPage} 
                  onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                  style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.85rem', width: 'auto', margin: 0 }}
              >
                  <option value={10}>10 لكل صفحة</option>
                  <option value={25}>25 لكل صفحة</option>
                  <option value={100}>100 لكل صفحة</option>
              </select>
          </div>
      </div>

      <div className="table-responsive">
      <table className="admin-product-table">
        <thead>
          <tr>
            <th style={{width: '40px'}}>
                <input type="checkbox" onChange={handleSelectAll} checked={currentItems.length > 0 && currentItems.every(p => selectedProducts.includes(p.id))} />
            </th>
            <th style={{ width: '60px', textAlign: 'center' }}>#</th>
            <th>الصورة</th>
            <th onClick={() => handleSort('name')} style={{cursor: 'pointer'}}>الاسم <FontAwesomeIcon icon={faSort} /></th>
            <th>الفئة</th>
            <th>المخزن</th>
            <th onClick={() => handleSort('price')} style={{cursor: 'pointer'}}>السعر <FontAwesomeIcon icon={faSort} /></th>
            <th onClick={() => handleSort('stock')} style={{cursor: 'pointer'}}>المخزون <FontAwesomeIcon icon={faSort} /></th>
            {adminRole === 'vendor' && <th>المبيعات</th>}
            <th>نشط</th>
            <th>الإجراءات</th>
          </tr>
        </thead>
        <tbody>
          {currentItems.map((product, index) => {
            const totalStock = product.variants ? product.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
            
            // تحديد الصورة الصحيحة للعرض بناءً على الفلتر اللوني
            let displayImageUrl = product.image_url;
            if (colorFilter !== 'all') {
                const matchingVariantWithImage = product.variants?.find(v => 
                    v.image_url && v.image_url.trim() !== '' && v.attributes?.some(a => 
                        (a.property_type === 'color' || a.property_name === 'اللون') && a.value === colorFilter
                    )
                );
                if (matchingVariantWithImage) {
                    displayImageUrl = matchingVariantWithImage.image_url;
                }
            }

            return (
            <tr 
              key={product.id} 
              className={`${totalStock === 0 ? 'row-out-stock' : ''} ${Number(product.is_active) === 0 ? 'inactive-row' : ''} ${draggingIndex === index ? 'dragging-row' : ''} ${dragOverIndex === index && draggingIndex !== index ? 'drag-over-row' : ''}`}
              draggable={canReorder}
              onDragStart={(e) => canReorder && handleDragStart(e, index)}
              onDragEnter={(e) => canReorder && handleDragEnter(e, index)}
              onDragEnd={canReorder ? handleDragEnd : undefined}
              onDragOver={(e) => canReorder ? e.preventDefault() : undefined}
              style={{ cursor: canReorder ? 'grab' : 'default' }}
            >
              <td>
                  <input type="checkbox" checked={selectedProducts.includes(product.id)} onChange={() => handleSelectProduct(product.id)} />
              </td>
              <td style={{ textAlign: 'center', width: '80px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                      {canReorder ? (
                          <input 
                              type="number"
                              key={`rank-${product.id}-${indexOfFirstItem + index + 1}`}
                              defaultValue={indexOfFirstItem + index + 1}
                              onBlur={(e) => handleManualReorder(product, e.target.value)}
                              onKeyDown={(e) => { if(e.key === 'Enter') handleManualReorder(product, e.target.value); }}
                              style={{ width: '45px', textAlign: 'center', fontWeight: '900', color: 'var(--primary-color)', fontSize: '1rem', padding: '4px', borderRadius: '6px', border: '1px solid var(--border-color)', backgroundColor: 'var(--hover-bg)', outline: 'none' }}
                              title="اكتب المركز ثم اضغط Enter للحفظ"
                          />
                      ) : (
                          <span style={{ fontWeight: '900', color: 'var(--primary-color)', fontSize: '1.1rem', lineHeight: '1' }}>
                              {indexOfFirstItem + index + 1}
                          </span>
                      )}
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', opacity: 0.6, marginTop: '4px' }}>ID: {product.id}</span>
                  </div>
              </td>
              <td>
                <img 
                  src={sanitizeImageUrl(displayImageUrl) || 'https://placehold.co/50x50?text=No+Img'} 
                  alt={product.name} 
                  style={{width: '50px', height: '50px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #eee', cursor: 'zoom-in'}} 
                  loading="lazy"
                  width="50"
                  height="50"
                  onClick={() => setEnlargedImage(displayImageUrl || 'https://placehold.co/500x500?text=No+Img')}
                />
              </td>
              <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                      <span>{product.name}</span>
                      {product.vendor_id && (
                          <span style={{ backgroundColor: '#f3e5f5', color: '#8e44ad', border: '1px solid #d2b4de', padding: '2px 8px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 'bold', display: 'inline-block', whiteSpace: 'nowrap' }} title="هذا المنتج تمت إضافته من قبل تاجر">
                              منتج تاجر 🏬
                          </span>
                      )}
                      {product.vendor_id && Number(product.is_active) === 0 && (
                          <span style={{ backgroundColor: '#fff3cd', color: '#d48806', border: '1px solid #ffe58f', padding: '2px 8px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 'bold', display: 'inline-block', whiteSpace: 'nowrap' }} title={adminRole === 'vendor' ? "المنتج بانتظار موافقة الإدارة لنشره" : "منتج من تاجر، بانتظار موافقتك لنشره"}>
                              بانتظار الموافقة ⏳
                          </span>
                      )}
                  </div>
              </td>
              <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                      {(() => {
                          let cats = [];
                          if (Array.isArray(product.category)) cats = product.category;
                          else if (typeof product.category === 'string') {
                              try { cats = product.category.startsWith('[') ? JSON.parse(product.category) : product.category.split(','); }
                              catch (e) { cats = [product.category]; }
                          }
                          return cats.map((c, idx) => (
                              <span key={idx} style={{ backgroundColor: 'var(--hover-bg)', padding: '3px 8px', borderRadius: '6px', fontSize: '0.85rem', border: '1px solid var(--border-color)', whiteSpace: 'nowrap', color: 'var(--text-main)' }}>{c.trim()}</span>
                          ));
                      })()}
                  </div>
              </td>
          <td>
              {(() => {
                  let settingsObj = product.settings;
                  if (typeof settingsObj === 'string') { try { settingsObj = JSON.parse(settingsObj); } catch(e) { settingsObj = {}; } }
                  return settingsObj?.warehouse ? (
                      <span style={{ backgroundColor: '#e8f4fd', color: '#2980b9', padding: '3px 8px', borderRadius: '6px', fontSize: '0.85rem', border: '1px solid #b6d4fe', whiteSpace: 'nowrap' }}>{settingsObj.warehouse}</span>
                  ) : <span style={{ color: '#999', fontSize: '0.85rem' }}>-</span>;
              })()}
          </td>
              <td>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                    <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>
                        {product.variants && product.variants.length > 0 ? Math.min(...product.variants.map(v => v.selling_price)).toLocaleString() : 0} د.ع
                    </span>
                    {(() => {
                        if (!product.variants || product.variants.length === 0) return null;
                        if (adminRole === 'vendor') return null;
                        let totalCost = 0;
                        let totalSell = 0;
                        let validVariants = 0;
                        product.variants.forEach(v => {
                            const c = parseFloat(v.cost_price) || 0;
                            const s = parseFloat(v.selling_price) || 0;
                            const sale = parseFloat(v.sale_price) || 0;
                            const activeSell = (sale > 0 && sale < s) ? sale : s;
                            if (c > 0 && activeSell > 0) {
                                totalCost += c;
                                totalSell += activeSell;
                                validVariants++;
                            }
                        });
                        if (validVariants > 0) {
                            const avgCost = totalCost / validVariants;
                            const avgSell = totalSell / validVariants;
                            const profit = avgSell - avgCost;
                            const percentage = Math.round((profit / avgCost) * 100);
                            
                            let config = { color: '#e74c3c', bg: '#fdedec', label: 'خسارة أو بدون ربح' };
                            if (percentage >= 50) config = { color: '#27ae60', bg: '#eafaf1', label: 'ربح ممتاز' };
                            else if (percentage >= 35) config = { color: '#e67e22', bg: '#fdf2e9', label: 'ربح جيد' };
                            else if (percentage >= 20) config = { color: '#d4ac0d', bg: '#fef9e7', label: 'ربح متوسط' };
                            else if (percentage >= 10) config = { color: '#7f8c8d', bg: '#f8f9fa', label: 'ربح منخفض' };
                            else if (percentage > 0) config = { color: '#e74c3c', bg: '#fdedec', label: 'ربح ضعيف جداً' };
                            
                            return (
                                <span style={{ 
                                    fontSize: '0.75rem', 
                                    backgroundColor: config.bg, 
                                    color: config.color, 
                                    padding: '2px 6px', 
                                    borderRadius: '4px', 
                                    border: `1px solid ${config.color}40`,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    whiteSpace: 'nowrap'
                                }} title={`متوسط هامش الربح: ${percentage}% (${config.label})`}>
                                    <FontAwesomeIcon icon={percentage >= 50 ? faCheckCircle : (percentage > 0 ? faCheck : faExclamationTriangle)} style={{ fontSize: '0.7rem' }} />
                                    {percentage}%
                                </span>
                            );
                        }
                        return null;
                    })()}
                </div>
              </td>
              <td>{totalStock === 0 ? <span style={{color: '#c0392b', fontWeight: 'bold'}}>0 (نفذ)</span> : totalStock}</td>
              {adminRole === 'vendor' && (
                  <td>
                      <span style={{ fontWeight: 'bold', color: '#27ae60', padding: '4px 10px', backgroundColor: '#eafaf1', borderRadius: '8px', border: '1px solid #a9dfbf' }}>
                          {product.sales_count || 0}
                      </span>
                  </td>
              )}
              <td>
                  {adminRole !== 'vendor' && (
                      <button 
                          onClick={() => handleToggleActive(product)}
                          className={`status-toggle ${Number(product.is_active) !== 0 ? 'active' : 'inactive'}`}
                          style={{ minWidth: '70px' }}
                      >
                          {Number(product.is_active) !== 0 ? 'نشط' : 'مخفي'}
                      </button>
                  )}
              </td>

              <td>
                <div className="product-actions-container">
                {viewMode === 'active' ? (
                <>
                {adminRole !== 'vendor' && (
                    <>
                <SyncToMetaButton 
                    productId={product.id} 
                    isSynced={syncedIds.includes(product.id)}
                    onSyncSuccess={() => setSyncedIds(prev => [...prev, product.id])}
                />
                <SyncStoryButton productId={product.id} platform="instagram" />
                <SyncStoryButton productId={product.id} platform="facebook" />
                                        <SyncToTikTokButton productId={product.id} />
                <button onClick={() => copyProductLink(product.slug, product.id)} className="action-btn-icon read" data-tooltip="نسخ الرابط للمشاركة" style={{color: '#3498db', borderColor: '#3498db', backgroundColor: 'rgba(52, 152, 219, 0.1)'}}><FontAwesomeIcon icon={faLink} /></button>
                <button 
                    onClick={() => handleTogglePin(product)} 
                    className="action-btn-icon" 
                    style={{ color: (() => { let s = product.settings; if (typeof s === 'string') { try { s = JSON.parse(s); } catch(e) { s = {}; } } return s?.is_pinned ? '#f1c40f' : '#bdc3c7'; })(), backgroundColor: (() => { let s = product.settings; if (typeof s === 'string') { try { s = JSON.parse(s); } catch(e) { s = {}; } } return s?.is_pinned ? 'rgba(241, 196, 15, 0.15)' : 'rgba(189, 195, 199, 0.15)'; })(), border: 'none' }}
                    data-tooltip={(() => { let s = product.settings; if (typeof s === 'string') { try { s = JSON.parse(s); } catch(e) { s = {}; } } return s?.is_pinned ? 'إلغاء التثبيت من المقدمة' : 'تثبيت في المقدمة'; })()}
                >
                    <FontAwesomeIcon icon={faStar} />
                </button>
                <button onClick={() => handleQuickEdit(product)} className="action-btn-icon view" data-tooltip="تعديل المخزون"><FontAwesomeIcon icon={faBoxes} /></button>
                <button onClick={() => handleQuickPriceEdit(product)} className="action-btn-icon duplicate" data-tooltip="تعديل الأسعار" style={{color: '#e67e22', borderColor: '#e67e22', backgroundColor: 'rgba(230, 126, 34, 0.1)'}}><FontAwesomeIcon icon={faTag} /></button>
                    </>
                )}
                <Link to={adminRole === 'vendor' ? `/vendor-products/edit/${product.id}` : `/kida-secure-panel/products/edit/${product.id}`} className="action-btn-icon edit" data-tooltip="تعديل شامل"><FontAwesomeIcon icon={faEdit} /></Link>
                <button 
                    onClick={() => handleShowStats(product)} 
                    className="action-btn-icon" 
                    data-tooltip="إحصائيات المبيعات والأرباح" 
                    style={{color: '#8e44ad', borderColor: '#8e44ad', backgroundColor: 'rgba(142, 68, 173, 0.1)'}}
                >
                    <FontAwesomeIcon icon={faChartLine} />
                </button>
                {adminRole !== 'vendor' && (
                    <>
                <button 
                    onClick={() => {
                        const reviewUrl = `${window.location.origin}/product/${product.slug || product.id}?review=true`;
                        navigator.clipboard.writeText(reviewUrl)
                            .then(() => toast.success('تم نسخ رابط التقييم المباشر 🔗'))
                            .catch(() => toast.error('فشل نسخ الرابط'));
                    }}
                    className="action-btn-icon review"
                    data-tooltip="نسخ رابط التقييم"
                >
                    <FontAwesomeIcon icon={faCommentDots} />
                </button>
                <button onClick={() => handleDuplicate(product.id)} className="action-btn-icon duplicate" data-tooltip="تكرار المنتج"><FontAwesomeIcon icon={faCopy} /></button>
                    </>
                )}
                </>
                ) : (
                <>
                    <button onClick={() => handleRestore(product.id)} className="action-btn-icon view" data-tooltip="استعادة" style={{color: '#27ae60', borderColor: '#27ae60', backgroundColor: '#eafaf1'}}><FontAwesomeIcon icon={faTrashRestore} /></button>
                </>
                )}
                </div>
              </td>
            </tr>
          )})}
          {currentItems.length === 0 && (
              <tr>
                  <td colSpan={adminRole === 'vendor' ? "9" : "8"} style={{textAlign: 'center', padding: '20px'}}>لا توجد منتجات مطابقة.</td>
              </tr>
          )}
        </tbody>
      </table>
      </div>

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
  );
}

export default AdminProductList;