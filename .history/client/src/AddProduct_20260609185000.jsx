// t:\KIDA\client\src\AddProduct.jsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCloudUploadAlt, faPlus, faTable, faMagic, faCopy, faExclamationTriangle, faChevronDown, faChevronUp, faStar, faStore, faArrowRight, faTimes, faImages, faSpinner, faCheck, faBarcode, faBoxes, faMoneyBillWave, faSearch, faGlobe, faTrash, faGripLines, faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import { toast } from 'react-toastify';
import KidaModal from './components/KidaModal.jsx';
import { compressImage, autoTranslate, sanitizeUrl } from './helpers.js';

// دالة مساعدة لتوليد Slug صديق للسيو بناءً على قاموس مصغر وترجمة حرفية
const generateSlug = (text) => {
    if (!text) return '';
    
    // قاموس للكلمات الشائعة في متجر ملابس أطفال لترجمتها فوراً
    const dictionary = {
        'فستان': 'dress', 'بناتي': 'girls', 'ولادي': 'boys', 'اطفال': 'kids', 'أطفال': 'kids',
        'صيفي': 'summer', 'شتوي': 'winter', 'ربيعي': 'spring', 'خريفي': 'autumn',
        'احمر': 'red', 'أحمر': 'red', 'ازرق': 'blue', 'أزرق': 'blue', 'اخضر': 'green', 'أخضر': 'green',
        'اصفر': 'yellow', 'أصفر': 'yellow', 'اسود': 'black', 'أسود': 'black', 'ابيض': 'white', 'أبيض': 'white',
        'وردي': 'pink', 'زهري': 'pink', 'طقم': 'set', 'بذلة': 'suit', 'بدلة': 'suit',
        'حذاء': 'shoes', 'قميص': 'shirt', 'بنطلون': 'pants', 'شورت': 'shorts', 'تنورة': 'skirt',
        'جاكيت': 'jacket', 'معطف': 'coat', 'قطن': 'cotton', 'حفلات': 'party', 'زفاف': 'wedding',
        'انيق': 'elegant', 'أنيق': 'elegant', 'كيدا': 'kida'
    };

    let translatedText = text.split(' ').map(word => {
        // تنظيف الكلمة من التشكيل لتطابق القاموس
        let cleanWord = word.replace(/[\u064B-\u065F]/g, '');
        return dictionary[cleanWord] || cleanWord;
    }).join(' ');

    // قاموس تحويل الحروف العربية المتبقية إلى إنجليزية
    const arabicToEnglishMap = {
        'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh',
        'د': 'd', 'ذ': 'th', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z',
        'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w',
        'ي': 'y', 'ة': 'h', 'ى': 'a', 'ئ': 'e', 'ء': 'a', 'ؤ': 'o'
    };

    let slug = translatedText.split('').map(char => arabicToEnglishMap[char] || char).join('');

    return slug
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '') // إزالة الحروف غير الإنجليزية والأرقام
        .trim()
        .replace(/\s+/g, '-') // استبدال المسافات بفواصل
        .replace(/-+/g, '-'); // إزالة الفواصل المتكررة
};

// مكون إدخال سريع ذكي لتحسين الأداء (FastInput)
const FastInput = ({ value, onChange, type = 'text', as: Component = 'input', debounceTime = 500, ...props }) => {
    const [localValue, setLocalValue] = useState(value ?? '');
    const isFocused = useRef(false);
    const onChangeRef = useRef(onChange);

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    useEffect(() => {
        if (!isFocused.current) {
            setLocalValue(value ?? '');
        }
    }, [value]);

    useEffect(() => {
        if (isFocused.current && localValue !== (value ?? '')) {
            const handler = setTimeout(() => {
                if (onChangeRef.current) {
                    onChangeRef.current({ target: { name: props.name, value: localValue, type, checked: props.checked } });
                }
            }, debounceTime);
            return () => clearTimeout(handler);
        }
    }, [localValue, value, debounceTime, props.name, type, props.checked]);

    const handleChange = (e) => setLocalValue(e.target.value);

    const handleFocus = (e) => {
        isFocused.current = true;
        if (props.onFocus) props.onFocus(e);
    };

    const handleBlur = (e) => {
        isFocused.current = false;
        if (localValue !== (value ?? '')) {
            if (onChangeRef.current) {
                onChangeRef.current({ target: { name: props.name, value: localValue, type, checked: props.checked } });
            }
        }
        if (props.onBlur) props.onBlur(e);
    };

    const componentProps = { ...props, value: localValue, onChange: handleChange, onFocus: handleFocus, onBlur: handleBlur };
    if (Component === 'input') componentProps.type = type;
    return <Component {...componentProps} />;
};

const AddProduct = () => {
    const { id } = useParams(); // جلب معرف المنتج من الرابط (للتعديل)
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isUploading, setIsUploading] = useState(false); // حالة لرفع الصور
    const [uploadProgress, setUploadProgress] = useState(0); // حالة لتتبع نسبة الرفع المئوية
    const [activeLang, setActiveLang] = useState('ar');
    const [isTranslating, setIsTranslating] = useState(false);
    const [adminRole, setAdminRole] = useState('admin');

    // حالة بيانات المنتج مع الحقول الجديدة
    const [formData, setFormData] = useState({
        name: '',
        name_en: '',
        name_ku: '',
        description: '',
        description_en: '',
        description_ku: '',
        image_url:'',
        slug: '', // استبدال product_link بـ slug
        seo_title: '',
        seo_title_en: '',
        seo_title_ku: '',
        seo_description: '',
        seo_description_en: '',
        seo_description_ku: '',
        category: [], // سيتم تخزين الأقسام المختارة هنا كمصفوفة
        sub_category: '', // قسم فرعي
        brand: '',        // العلامة التجارية
        warehouse: '',    // المخزن (اختياري للجرد)
        collections: [],  // التصنيفات (مصفوفة)
        related_products: [], // قائمة المنتجات المرتبطة يدوياً (أكملي الأناقة)
        is_active: true,
        show_price: true,    // إعداد: إظهار السعر
        hide_stock: false,   // إعداد: إخفاء الكمية المتوفرة للمنتج
        free_shipping: false,// إعداد: توصيل مجاني
        custom_shipping_cost: '', // إعداد: تكلفة توصيل مخصصة
        is_new: false,       // إعداد: علامة جديد
        allow_reviews: true,  // إعداد: السماح بالتقييمات
        product_type: 'simple' // نوع المنتج: بسيط أو متعدد
    });

    // حالة المتغيرات (المقاسات والألوان)
    const [variants, setVariants] = useState([
        { sku: '', cost_price: '', selling_price: '', sale_price: '', stock_quantity: '', attributes: {}, image_url: '', is_default: false, _uid: Math.random().toString(36).substr(2, 9) }
    ]);

    // حالة دليل المقاسات
    const [sizeChartRows, setSizeChartRows] = useState([
        { size: '2 - 3 سنوات', chest: '54', waist: '52', length: '50' },
        { size: '4 - 5 سنوات', chest: '58', waist: '54', length: '56' },
        { size: '6 - 7 سنوات', chest: '62', waist: '56', length: '62' },
        { size: '8 - 9 سنوات', chest: '66', waist: '58', length: '68' },
        { size: '10 - 11 سنة', chest: '70', waist: '60', length: '74' },
        { size: '12 - 14 سنة', chest: '76', waist: '64', length: '82' }
    ]);

    // حالة جدول المواصفات (3 صفوف افتراضية)
    const [specifications, setSpecifications] = useState([
        { key: '', value: '' },
        { key: '', value: '' },
        { key: '', value: '' }
    ]);

    // حالة موحدة لجميع الصور (الموجودة والجديدة) لتمكين الترتيب
    const [galleryItems, setGalleryItems] = useState([]);
    const dragItem = useRef(null);
    const dragOverItem = useRef(null);

    const [allProducts, setAllProducts] = useState([]); // لتخزين جميع المنتجات للاختيار منها
    const [relatedSearchTerm, setRelatedSearchTerm] = useState(''); // للبحث داخل قائمة المنتجات المرتبطة

    const [warehousesList, setWarehousesList] = useState([]); // قائمة المخازن من الإعدادات
    // حالة لتخزين التصنيفات المتاحة من الخادم
    const [availableCollections, setAvailableCollections] = useState([]);
    
    // حالة لتخزين الخصائص المتاحة (مثل الألوان والمقاسات)
    const [properties, setProperties] = useState([]);

    // حالة لتخزين الأقسام المتاحة
    const [availableCategories, setAvailableCategories] = useState([]);

    // حالة تتبع المتغيرات المطوية (تخزن أرقام الـ index)
    const [collapsedVariants, setCollapsedVariants] = useState([]);
    
    // حالة تتبع الأقسام المطوية (تم إغلاق قسم السيو، التنظيم، وأكملي الأناقة افتراضياً)
    const [collapsedSections, setCollapsedSections] = useState({
        basic: false,
        media: false,
        pricing: false,
        seo: true,
        status: false,
        category: false, // إضافة حالة القسم الجديد
        organization: true,
        related: true
    });

    const toggleSection = (section) => {
        if (['__proto__', 'constructor', 'prototype'].includes(section)) return;
        setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const [existingSlugs, setExistingSlugs] = useState([]); // لتخزين الروابط الحالية للتحقق من التكرار
    const [isSizeChartModalOpen, setIsSizeChartModalOpen] = useState(false); // حالة نافذة المقاسات المنبثقة
    const [draggingIndex, setDraggingIndex] = useState(null); // تتبع الصورة المسحوبة
    const [dragOverIndex, setDragOverIndex] = useState(null); // تتبع مكان الإفلات

    // حالات السحب والإفلات للمتغيرات
    const dragVariantItem = useRef(null);
    const dragOverVariantItem = useRef(null);
    const [draggingVariantIndex, setDraggingVariantIndex] = useState(null);
    const [dragOverVariantIndex, setDragOverVariantIndex] = useState(null);

    // حالات السحب والإفلات لجدول دليل المقاسات
    const dragSizeChartItem = useRef(null);
    const dragOverSizeChartItem = useRef(null);
    const [draggingSizeChartIndex, setDraggingSizeChartIndex] = useState(null);
    const [dragOverSizeChartIndex, setDragOverSizeChartIndex] = useState(null);

    // دالة الترجمة التلقائية الذكية للحقول
    const handleAutoTranslate = async () => {
        setIsTranslating(true);
        const toastId = toast.loading('جاري الترجمة التلقائية... 🌐');
        try {
            const updates = { ...formData };
            
            if (updates.name) {
                updates.name_en = await autoTranslate(updates.name, 'en');
                updates.name_ku = await autoTranslate(updates.name, 'ku');
            }
            if (updates.description) {
                updates.description_en = await autoTranslate(updates.description, 'en');
                updates.description_ku = await autoTranslate(updates.description, 'ku');
            }
            if (updates.seo_title) {
                updates.seo_title_en = await autoTranslate(updates.seo_title, 'en');
                updates.seo_title_ku = await autoTranslate(updates.seo_title, 'ku');
            }
            if (updates.seo_description) {
                updates.seo_description_en = await autoTranslate(updates.seo_description, 'en');
                updates.seo_description_ku = await autoTranslate(updates.seo_description, 'ku');
            }

            setFormData(updates);
            toast.update(toastId, { render: 'تمت الترجمة بنجاح ✅', type: "success", isLoading: false, autoClose: 3000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة، يرجى المحاولة لاحقاً ❌', type: "error", isLoading: false, autoClose: 3000 });
        } finally {
            setIsTranslating(false);
        }
    };

    // 1. استعادة المسودة التلقائية عند الدخول لصفحة "إضافة منتج جديد"
    useEffect(() => {
        if (!id) {
            const savedDraft = localStorage.getItem('addProductDraft');
            if (savedDraft) {
                try {
                    const parsed = JSON.parse(savedDraft);
                    if (parsed.formData && (parsed.formData.name || parsed.formData.description)) {
                        setFormData(parsed.formData);
                        if (parsed.variants) setVariants(parsed.variants);
                        if (parsed.sizeChartRows) setSizeChartRows(parsed.sizeChartRows);
                        if (parsed.specifications) setSpecifications(parsed.specifications);
                        toast.info('تم استعادة البيانات غير المحفوظة 📝', { autoClose: 3000 });
                    }
                } catch (e) {
                    console.error('Error parsing draft', e);
                }
            }
        }
    }, [id]);

    // 1.5. منع المدير من إغلاق الصفحة بالخطأ وفقدان البيانات المكتوبة
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (formData.name || formData.description) {
                e.preventDefault();
                e.returnValue = ''; // يظهر تحذير المتصفح الافتراضي للمغادرة
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [formData.name, formData.description]);

    // 2. حفظ المسودة تلقائياً في الخلفية عند أي تغيير
    useEffect(() => {
        if (!id) {
            // نستخدم setTimeout لتقليل الضغط (Debounce) أثناء الحفظ في LocalStorage
            const handler = setTimeout(() => {
                const draft = { formData, variants, sizeChartRows, specifications };
                localStorage.setItem('addProductDraft', JSON.stringify(draft));
            }, 1000);
            return () => clearTimeout(handler);
        }
    }, [formData, variants, sizeChartRows, id]);

    // 3. دالة لمسح المسودة والبدء من جديد
    const clearDraft = async () => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: 'مسح البيانات؟',
            text: 'هل أنت متأكد من مسح جميع البيانات المدخلة والبدء من جديد؟',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، امسح',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            // تنظيف الروابط المؤقتة من الذاكرة العشوائية لتفادي الاستنزاف
            galleryItems.forEach(item => {
                if (item.type === 'new') URL.revokeObjectURL(item.url);
            });
            localStorage.removeItem('addProductDraft');
            setFormData({
                name: '', name_en: '', name_ku: '',
                description: '', description_en: '', description_ku: '',
                image_url: '', slug: '', 
                seo_title: '', seo_title_en: '', seo_title_ku: '',
                seo_description: '', seo_description_en: '', seo_description_ku: '',
                category: [], sub_category: '', brand: '', warehouse: '', collections: [], related_products: [], is_active: true,
                show_price: true, hide_stock: false, free_shipping: false, allow_reviews: true, product_type: 'simple',
                is_new: false
            });
            setVariants([{ sku: '', cost_price: '', selling_price: '', sale_price: '', stock_quantity: '', attributes: {}, image_url: '', is_default: false, _uid: Math.random().toString(36).substr(2, 9) }]);
            setSizeChartRows([
                { size: '2 - 3 سنوات', chest: '54', waist: '52', length: '50' },
                { size: '4 - 5 سنوات', chest: '58', waist: '54', length: '56' },
                { size: '6 - 7 سنوات', chest: '62', waist: '56', length: '62' },
                { size: '8 - 9 سنوات', chest: '66', waist: '58', length: '68' },
                { size: '10 - 11 سنة', chest: '70', waist: '60', length: '74' },
                { size: '12 - 14 سنة', chest: '76', waist: '64', length: '82' }
            ]);
            setSpecifications([
                { key: '', value: '' },
                { key: '', value: '' },
                { key: '', value: '' }
            ]);
            setGalleryItems([]);
            toast.success('تم مسح المسودة والبدء من جديد ✨');
        }
    };

    const toggleCollapse = (key) => {
        setCollapsedVariants(prev => 
            prev.includes(key) ? prev.filter(i => i !== key) : [...prev, key]
        );
    };

    // دالة لتحريك صفوف جدول المواصفات (أعلى/أسفل)
    const moveSpecification = (index, direction) => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= specifications.length) return;
        const newSpecs = [...specifications];
        [newSpecs[index], newSpecs[targetIndex]] = [newSpecs[targetIndex], newSpecs[index]];
        setSpecifications(newSpecs);
    };

    // حالة نتائج تحليل SEO
    const [seoAnalysis, setSeoAnalysis] = useState(null);

    // حالات معرض الصور الخارجي
    const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);
    const [serverGalleryImages, setServerGalleryImages] = useState([]);
    const [loadingGallery, setLoadingGallery] = useState(false);

    useEffect(() => {
        // جلب دور المستخدم لإخفاء ميزات الإدارة عن التاجر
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

        // جلب التصنيفات عند تحميل الصفحة
        const fetchCollections = async () => {
            try {
                const res = await fetch('/api/collections');
                const data = await res.json();
                setAvailableCollections(data);
            } catch (err) {
                console.error('Error fetching collections:', err);
            }
        };

        // جلب الخصائص
        const fetchProperties = async () => {
            try {
                const res = await fetch('/api/properties');
                const data = await res.json();
                setProperties(data);
            } catch (err) {
                console.error('Error fetching properties:', err);
            }
        };

        // جلب الأقسام
        const fetchCategories = async () => {
            try {
                const res = await fetch('/api/categories');
                const data = await res.json();
                setAvailableCategories(data);
            } catch (err) {
                console.error('Error fetching categories:', err);
            }
        };

        // جلب جميع المنتجات لاستخراج الروابط (Slugs) والتحقق من عدم تكرارها
        const fetchExistingSlugs = async () => {
            try {
                const res = await fetch('/api/products?all=true');
                const data = await res.json();
                let productsList = [];
                if (data.products && Array.isArray(data.products)) {
                    productsList = data.products;
                } else if (Array.isArray(data)) {
                    productsList = data;
                }
                const slugs = productsList.map(p => ({ id: p.id, slug: p.slug }));
                setExistingSlugs(slugs);
                setAllProducts(productsList); // حفظ المنتجات لاستخدامها في قائمة الاختيار
            } catch (err) {
                console.error('Error fetching slugs:', err);
            }
        };
        
        // جلب قائمة المخازن من الإعدادات
        const fetchWarehouses = async () => {
            try {
                const res = await fetch('/api/settings');
                const data = await res.json();
                if (data.warehouses_list) setWarehousesList(JSON.parse(data.warehouses_list));
            } catch (err) { console.error('Error fetching warehouses:', err); }
        };

        fetchUserRole();
        fetchCollections();
        fetchProperties();
        fetchCategories();
        fetchExistingSlugs();
        fetchWarehouses();
    }, []);

    // جلب بيانات المنتج عند التعديل
    useEffect(() => {
        if (id) {
            const fetchProduct = async () => {
                try {
                    setLoading(true);
                    const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
                    const res = await fetch(`/api/products/${id}?admin=true`, {
                        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
                    });
                    if (!res.ok) throw new Error('فشل جلب بيانات المنتج');
                    const data = await res.json();

                    // جلب سعر التكلفة المفقود من مسار الإدارة الآمن لضمان عدم حذفه
                    if (token) {
                        try {
                            let adminRes = await fetch('/api/products/admin/all?all=true', {
                                headers: { 'Authorization': `Bearer ${token}` }
                            });
                            if (adminRes.status === 403 || adminRes.status === 404) {
                                adminRes = await fetch('/api/products/vendor?all=true', {
                                    headers: { 'Authorization': `Bearer ${token}` }
                                });
                            }
                            if (adminRes.ok) {
                                const adminData = await adminRes.json();
                                const adminProducts = Array.isArray(adminData.products) ? adminData.products : (Array.isArray(adminData) ? adminData : []);
                                const adminProduct = adminProducts.find(p => String(p.id) === String(id));
                                if (adminProduct && adminProduct.variants) {
                                    data.variants = data.variants.map(v => {
                                        const adminVariant = adminProduct.variants.find(av => String(av.id) === String(v.id));
                                        if (adminVariant && adminVariant.cost_price !== undefined) {
                                            v.cost_price = adminVariant.cost_price;
                                        }
                                        return v;
                                    });
                                }
                            }
                        } catch (adminErr) {
                            console.error('Error fetching admin details:', adminErr);
                        }
                    }

                    // تعبئة البيانات الأساسية
                    setFormData({
                        name: data.name,
                        name_en: data.name_en || '',
                        name_ku: data.name_ku || '',
                        description: data.description || '',
                        description_en: data.description_en || '',
                        description_ku: data.description_ku || '',
                        image_url: data.image_url || '',
                        slug: data.slug || '', // تعبئة الـ slug عند التعديل
                        seo_title: data.seo_title || '',
                        seo_title_en: data.seo_title_en || '',
                        seo_title_ku: data.seo_title_ku || '',
                        seo_description: data.seo_description || '',
                        seo_description_en: data.seo_description_en || '',
                        seo_description_ku: data.seo_description_ku || '',
                        category: typeof data.category === 'string' && data.category.startsWith('[') ? JSON.parse(data.category) : (Array.isArray(data.category) ? data.category : [data.category]),
                        sub_category: data.sub_category || '',
                        brand: data.brand || '',
                        warehouse: data.settings?.warehouse || '',
                        collections: data.collections || [],
                        related_products: data.settings?.related_products || [], // استرجاع المنتجات المرتبطة
                        is_active: !!data.is_active,
                        show_price: data.settings?.show_price ?? true,
                        hide_stock: data.settings?.hide_stock ?? false,
                        free_shipping: data.settings?.free_shipping ?? false,
                        custom_shipping_cost: data.settings?.custom_shipping_cost || '',
                        is_new: data.settings?.is_new === true || data.settings?.is_new === 'true',
                        allow_reviews: data.settings?.allow_reviews ?? true
                    });

                    // تعبئة المتغيرات
                    const formattedVariants = data.variants.map(v => {
                        const attributes = {};
                        if (v.attributes) {
                            v.attributes.forEach(attr => {
                                if (attr.id) {
                                    if (!attributes[attr.property_id]) {
                                        attributes[attr.property_id] = [];
                                    }
                                    attributes[attr.property_id].push(attr.id);
                                }
                            });
                        }
                        return { ...v, attributes, _uid: Math.random().toString(36).substr(2, 9) };
                    });
                    setVariants(formattedVariants);
                    
                    setFormData(prev => ({ ...prev, is_default: data.variants.find(v => v.is_default === 1)?.id }));

                    if (data.settings?.size_chart && Array.isArray(data.settings.size_chart)) {
                        setSizeChartRows(data.settings.size_chart);
                    }

                    if (data.settings?.specifications && Array.isArray(data.settings.specifications)) {
                        setSpecifications(data.settings.specifications.length > 0 ? data.settings.specifications : [
                            { key: '', value: '' },
                            { key: '', value: '' },
                            { key: '', value: '' }
                        ]);
                    }

                    // تجميع جميع الصور (الرئيسية والإضافية) لعرضها في معرض السحب والإفلات
                    const allProductUrls = [];
                    if (data.image_url && typeof data.image_url === 'string' && data.image_url.trim() !== '') {
                        allProductUrls.push(data.image_url);
                    }
                    if (data.images && Array.isArray(data.images)) {
                        data.images.forEach(img => {
                            if (!allProductUrls.includes(img) && img.trim() !== '') {
                                allProductUrls.push(img);
                            }
                        });
                    }
                    
                    setGalleryItems(allProductUrls.map((url, index) => ({
                        id: `existing-${index}`,
                        type: 'existing',
                        url: url
                    })));
                } catch (err) {
                    setError(err.message);
                } finally {
                    setLoading(false);
                }
            };
            fetchProduct();
        }
    }, [id]);

    // دالة مساعدة لضمان عدم تكرار الرابط (إضافة رقم في النهاية إذا كان موجوداً)
    const getUniqueSlug = (baseSlug) => {
        if (!baseSlug) return '';
        let uniqueSlug = baseSlug;
        let counter = 1;
        while (existingSlugs.some(s => s.slug === uniqueSlug && String(s.id) !== String(id))) {
            uniqueSlug = `${baseSlug}-${counter}`;
            counter++;
        }
        return uniqueSlug;
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        
        if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
        
        setFormData(prev => {
            const newData = {
                ...prev,
                [name]: type === 'checkbox' ? checked : value
            };

            if (name === 'name' || name === 'name_en' || name === 'name_ku') {
                const targetSeoTitle = name === 'name' ? 'seo_title' : name === 'name_en' ? 'seo_title_en' : 'seo_title_ku';
                newData[targetSeoTitle] = value;
                if (name === 'name' && !id) {
                    const baseSlug = generateSlug(value);
                    newData.slug = getUniqueSlug(baseSlug);
                }
            }

            if (name === 'description' || name === 'description_en' || name === 'description_ku') {
                const targetSeoDesc = name === 'description' ? 'seo_description' : name === 'description_en' ? 'seo_description_en' : 'seo_description_ku';
                const parser = new DOMParser();
                const doc = parser.parseFromString(value, 'text/html');
                const plainText = doc.body.textContent || '';
                newData[targetSeoDesc] = plainText.substring(0, 160);
            }

            return newData;
        });
    };

    const handleCollectionChange = (e) => {
        const { value, checked } = e.target;
        setFormData(prev => {
            const newCollections = checked
                ? [...prev.collections, value]
                : prev.collections.filter(c => c !== value);
            return { ...prev, collections: newCollections };
        });
    };

    const handleCategoryChange = (e) => {
        const { value, checked } = e.target;
        setFormData(prev => {
            const newCategories = checked
                ? [...prev.category, value]
                : prev.category.filter(c => c !== value);
            return { ...prev, category: newCategories };
        });
    };

    const handleVariantChange = (index, e) => {
        const { name, value } = e.target;
        if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
        
        const newVariants = [...variants];
        
        // تحويل القيمة إلى رقم لضمان عدم إرسال نصوص للـ Database للحقول الرقمية
        const numericFields = ['cost_price', 'selling_price', 'sale_price', 'stock_quantity'];
        const finalValue = numericFields.includes(name) && value !== '' ? parseFloat(value) : value;
        
        newVariants[index] = { ...newVariants[index], [name]: finalValue };
        setVariants(newVariants);
    };

    const generateAutoSKU = (index) => {
        const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
        const newVariants = [...variants];
        newVariants[index] = { ...newVariants[index], sku: `KD-${randomStr}` };
        setVariants(newVariants);
    };

    const generateAllSKUs = () => {
        const newVariants = variants.map((v) => {
            if (!v.sku) {
                return { ...v, sku: `KD-${Math.random().toString(36).substring(2, 8).toUpperCase()}` };
            }
            return v;
        });
        setVariants(newVariants);
        toast.success('تم توليد رموز SKU المفقودة بنجاح 🪄');
    };

    const addAttributeToVariant = (index, propertyId, value) => {
        if (!value) return;
        if (['__proto__', 'constructor', 'prototype'].includes(String(propertyId))) return;
        
        // تحويل القيمة إلى رقم إذا كانت معرفاً (للتوافق مع القيم الافتراضية وقاعدة البيانات)
        const val = !isNaN(value) ? parseInt(value) : value;

        const newVariants = [...variants];
        const currentAttributes = newVariants[index].attributes ? { ...newVariants[index].attributes } : {};

        if (formData.product_type === 'simple') {
            // في المنتج البسيط، نختار قيمة واحدة فقط لكل سمة (استبدال القيمة الحالية)
            currentAttributes[propertyId] = [val];
        } else {
            // في المنتج المتعدد، يمكن اختيار قيم متعددة لنفس السمة
            const currentValues = Array.isArray(currentAttributes[propertyId]) 
                ? currentAttributes[propertyId] 
                : (currentAttributes[propertyId] ? [currentAttributes[propertyId]] : []);
                
            if (!currentValues.includes(val)) {
                currentAttributes[propertyId] = [...currentValues, val];
            }
        }
        newVariants[index] = { ...newVariants[index], attributes: currentAttributes };
        setVariants(newVariants);
    };

    const removeAttributeFromVariant = (index, propertyId, valueToRemove) => {
        if (['__proto__', 'constructor', 'prototype'].includes(String(propertyId))) return;
        
        const newVariants = [...variants];
        if (newVariants[index].attributes && newVariants[index].attributes[propertyId]) {
             const currentAttributes = { ...newVariants[index].attributes };
             const currentValues = Array.isArray(currentAttributes[propertyId]) 
                ? currentAttributes[propertyId] 
                : [currentAttributes[propertyId]];
            
             currentAttributes[propertyId] = currentValues.filter(v => v !== valueToRemove);
             newVariants[index] = { ...newVariants[index], attributes: currentAttributes };
        }
        setVariants(newVariants);
    };

    const setVariantAsDefault = (index) => {
        setVariants(prev => prev.map((v, i) => ({
            ...v,
            is_default: i === index
        })));
    };

    // نسخ بيانات المتغير (الكمية، السعر، والصورة) لباقي المتغيرات
    const copyVariantDataToAll = async (index) => {
        const KidaSwal = (await import('./swalUtils.js')).default;
        const result = await KidaSwal.fire({
            title: 'تأكيد النسخ',
            text: 'هل أنت متأكد من نسخ (الكمية، السعر، والصورة) من هذا المتغير إلى جميع المتغيرات الأخرى؟',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، انسخ',
            cancelButtonText: 'إلغاء'
        });
        if (!result.isConfirmed) return;
        
        const source = variants[index];
        setVariants(prev => prev.map((v, i) => {
            if (i === index) return v;
            return {
                ...v,
                stock_quantity: source.stock_quantity,
                selling_price: source.selling_price,
                sale_price: source.sale_price,
                cost_price: source.cost_price,
                image_url: source.image_url || v.image_url // نسخ الصورة إذا وجدت
            };
        }));
    };

    const addVariant = () => {
        const baseVariant = variants.length > 0 ? variants[0] : {};
        
        // نسخ خصائص اللون فقط من المتغير الأول
        const copiedAttributes = {};
        if (baseVariant.attributes) {
            Object.keys(baseVariant.attributes).forEach(key => {
                if (['__proto__', 'constructor', 'prototype'].includes(key)) return;
                const prop = properties.find(p => String(p.id) === String(key));
                if (prop && (prop.type === 'color' || prop.name === 'اللون')) {
                    copiedAttributes[key] = baseVariant.attributes[key];
                }
            });
        }

        setVariants([...variants, { 
            sku: baseVariant.sku || '', 
            cost_price: baseVariant.cost_price ?? '', 
            selling_price: baseVariant.selling_price ?? '', 
            sale_price: baseVariant.sale_price ?? '', 
            stock_quantity: baseVariant.stock_quantity ?? '', 
            attributes: copiedAttributes, image_url: baseVariant.image_url || '',
            is_default: false,
            _uid: Math.random().toString(36).substr(2, 9)
        }]);
    };

    const removeVariant = (index) => {
        const newVariants = variants.filter((_, i) => i !== index);
        setVariants(newVariants);
    };

    const handleSizeChartChange = (index, field, value) => {
        if (['__proto__', 'constructor', 'prototype'].includes(field)) return;
        
        const newRows = [...sizeChartRows];
        newRows[index] = { ...newRows[index], [field]: value };
        setSizeChartRows(newRows);
    };

    const addSizeChartRow = () => {
        setSizeChartRows([...sizeChartRows, { size: '', chest: '', waist: '', length: '' }]);
    };

    const toggleSizeChartRowVisibility = (index) => {
        const newRows = [...sizeChartRows];
        newRows[index] = { ...newRows[index], is_hidden: !newRows[index].is_hidden };
        setSizeChartRows(newRows);
    };

    const removeSizeChartRow = (index) => {
        setSizeChartRows(sizeChartRows.filter((_, i) => i !== index));
    };

    // التعامل مع اختيار الملفات
    const handleFileSelect = async (e) => {
        if (e.target.files) {
            let incomingFiles = Array.from(e.target.files);
            
            // تقييد التاجر بـ 6 صور كحد أقصى
            if (adminRole === 'vendor') {
                const availableSlots = 6 - galleryItems.length;
                if (availableSlots <= 0) return toast.error('عذراً، لا يمكنك رفع أكثر من 6 صور للمنتج.');
                if (incomingFiles.length > availableSlots) {
                    toast.warning(`تم اختيار أول ${availableSlots} صور فقط لتطابق الحد الأقصى المسموح به.`);
                    incomingFiles = incomingFiles.slice(0, availableSlots);
                }
            }

            const compressedFiles = await Promise.all(
                incomingFiles.map(async (file) => {
                    try {
                        return await compressImage(file);
                    } catch (err) {
                        console.warn(`فشل ضغط الصورة ${file.name}`, err);
                        return file;
                    }
                })
            );
            const newItems = compressedFiles.map((file, index) => ({
                id: `new-${Date.now()}-${index}`,
                type: 'new',
                url: URL.createObjectURL(file),
                file: file
            }));
            setGalleryItems(prev => [...prev, ...newItems]);
        }
    };

    // التعامل مع السحب والإفلات
    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleDrop = async (e) => {
        e.preventDefault();
        if (e.dataTransfer.files) {
            let incomingFiles = Array.from(e.dataTransfer.files);
            
            // تقييد التاجر بـ 6 صور كحد أقصى
            if (adminRole === 'vendor') {
                const availableSlots = 6 - galleryItems.length;
                if (availableSlots <= 0) return toast.error('عذراً، لا يمكنك رفع أكثر من 6 صور للمنتج.');
                if (incomingFiles.length > availableSlots) {
                    toast.warning(`تم اختيار أول ${availableSlots} صور فقط لتطابق الحد الأقصى المسموح به.`);
                    incomingFiles = incomingFiles.slice(0, availableSlots);
                }
            }

            const compressedFiles = await Promise.all(
                incomingFiles.map(async (file) => {
                    try {
                        return await compressImage(file);
                    } catch (err) {
                        console.warn(`فشل ضغط الصورة ${file.name}`, err);
                        return file;
                    }
                })
            );
            const newItems = compressedFiles.map((file, index) => ({
                id: `new-${Date.now()}-${index}`,
                type: 'new',
                url: URL.createObjectURL(file),
                file: file
            }));
            setGalleryItems(prev => [...prev, ...newItems]);
        }
    };

    // حذف صورة من المعرض
    const removeGalleryItem = (index) => {
        setGalleryItems(prev => {
            const item = prev[index];
            if (item && item.type === 'new') URL.revokeObjectURL(item.url);
            return prev.filter((_, i) => i !== index);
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

    const handleDragEnd = () => {
        setDraggingIndex(null);
        setDragOverIndex(null);

        if (dragItem.current === null || dragOverItem.current === null) return;
        if (dragItem.current === dragOverItem.current) return;

        const _galleryItems = [...galleryItems];
        const draggedItemContent = _galleryItems.splice(dragItem.current, 1)[0];
        _galleryItems.splice(dragOverItem.current, 0, draggedItemContent);
        dragItem.current = null;
        dragOverItem.current = null;
        setGalleryItems(_galleryItems);
    };

    // دوال السحب والإفلات للمتغيرات (Variants)
    const handleVariantDragStart = (e, index) => {
        dragVariantItem.current = index;
        setDraggingVariantIndex(index);
        e.dataTransfer.effectAllowed = "move";
    };

    const handleVariantDragEnter = (e, index) => {
        dragOverVariantItem.current = index;
        setDragOverVariantIndex(index);
    };

    const handleVariantDragEnd = () => {
        setDraggingVariantIndex(null);
        setDragOverVariantIndex(null);

        if (dragVariantItem.current === null || dragOverVariantItem.current === null) return;
        if (dragVariantItem.current === dragOverVariantItem.current) return;

        const _variants = [...variants];
        const draggedItemContent = _variants.splice(dragVariantItem.current, 1)[0];
        _variants.splice(dragOverVariantItem.current, 0, draggedItemContent);
        dragVariantItem.current = null;
        dragOverVariantItem.current = null;
        setVariants(_variants);
    };

    // دوال السحب والإفلات لدليل المقاسات
    const handleSizeChartDragStart = (e, index) => {
        dragSizeChartItem.current = index;
        setDraggingSizeChartIndex(index);
        e.dataTransfer.effectAllowed = "move";
    };

    const handleSizeChartDragEnter = (e, index) => {
        dragOverSizeChartItem.current = index;
        setDragOverSizeChartIndex(index);
    };

    const handleSizeChartDragEnd = () => {
        setDraggingSizeChartIndex(null);
        setDragOverSizeChartIndex(null);

        if (dragSizeChartItem.current === null || dragOverSizeChartItem.current === null) return;
        if (dragSizeChartItem.current === dragOverSizeChartItem.current) return;

        const _rows = [...sizeChartRows];
        const draggedItemContent = _rows.splice(dragSizeChartItem.current, 1)[0];
        _rows.splice(dragOverSizeChartItem.current, 0, draggedItemContent);
        dragSizeChartItem.current = null;
        dragOverSizeChartItem.current = null;
        setSizeChartRows(_rows);
    };

    // دالة تحريك المتغيرات (مخصصة للأجهزة اللمسية مثل الآيباد والموبايل)
    const moveVariant = (index, direction) => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= variants.length) return;
        const newVariants = [...variants];
        [newVariants[index], newVariants[targetIndex]] = [newVariants[targetIndex], newVariants[index]];
        setVariants(newVariants);
    };

    const getVariantTitle = (variant, index) => {
        const ageProp = properties.find(p => p.name === 'العمر' || p.name === 'المقاس' || p.name === 'سنة');
        if (ageProp && variant.attributes && variant.attributes[ageProp.id]) {
            const attrVal = Array.isArray(variant.attributes[ageProp.id]) 
                ? variant.attributes[ageProp.id][0] 
                : variant.attributes[ageProp.id];
            const attr = ageProp.attributes.find(a => String(a.id) === String(attrVal));
            if (attr) {
                return `(${attr.value})`;
            }
        }
        return `#${index + 1}`;
    };

    // تعيين صورة كصورة رئيسية (نقلها للأول)
    const setAsMain = (index) => {
        if (index === 0) return;
        const newItems = [...galleryItems];
        const [item] = newItems.splice(index, 1);
        newItems.unshift(item);
        setGalleryItems(newItems);
        // تفريغ حقل الرابط اليدوي لضمان استخدام الصورة الأولى من المعرض كصورة رئيسية
        setFormData(prev => ({ ...prev, image_url: '' }));
    };

    // رفع صورة لمتغير محدد
    const handleVariantImageUpload = async (index, e) => {
        let file = e.target.files[0];
        if (!file) return;

        file = await compressImage(file);

        const uploadData = new FormData();
        uploadData.append('images', file);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch('/api/upload', { 
                method: 'POST', 
                headers: { 'Authorization': `Bearer ${token}` },
                body: uploadData 
            });
            const data = await res.json();
            if (data.urls && data.urls.length > 0) {
                const newVariants = [...variants];
                newVariants[index] = { ...newVariants[index], image_url: data.urls[0] };
                setVariants(newVariants);
            }
        } catch (error) { alert('فشل رفع صورة المتغير'); }
    };

    // اختيار صورة للمتغير من معرض الصور
    const handleSelectVariantImage = (index, imageUrl) => {
        const newVariants = [...variants];
        newVariants[index] = {
            ...newVariants[index],
            image_url: newVariants[index].image_url === imageUrl ? '' : imageUrl // إلغاء التحديد أو تعيين صورة جديدة
        };
        setVariants(newVariants);
    };

    // دالة تحليل SEO
    const analyzeSEO = () => {
        const tips = [];
        const title = formData.seo_title || '';
        const desc = formData.seo_description || '';
        const name = formData.name || '';

        // تحليل العنوان
        if (title.length === 0) {
            tips.push({ type: 'error', msg: '❌ عنوان SEO مفقود.' });
        } else if (title.length < 30) {
            tips.push({ type: 'warning', msg: '⚠️ عنوان SEO قصير جداً. يفضل أن يكون بين 50-60 حرفاً.' });
        } else if (title.length > 60) {
            tips.push({ type: 'warning', msg: '⚠️ عنوان SEO طويل جداً. قد يتم قصه في نتائج البحث.' });
        } else {
            tips.push({ type: 'success', msg: '✅ طول عنوان SEO ممتاز.' });
        }

        if (name && !title.includes(name)) {
             tips.push({ type: 'warning', msg: '⚠️ يفضل أن يحتوي عنوان SEO على اسم المنتج.' });
        }

        // تحليل الوصف
        if (desc.length === 0) {
            tips.push({ type: 'error', msg: '❌ وصف SEO مفقود.' });
        } else if (desc.length < 120) {
            tips.push({ type: 'warning', msg: '⚠️ وصف SEO قصير. يفضل أن يكون بين 150-160 حرفاً لاستغلال المساحة.' });
        } else if (desc.length > 160) {
            tips.push({ type: 'warning', msg: '⚠️ وصف SEO طويل جداً. قد يتم قصه.' });
        } else {
            tips.push({ type: 'success', msg: '✅ طول وصف SEO ممتاز.' });
        }

        if (name && !desc.includes(name)) {
             tips.push({ type: 'warning', msg: '⚠️ يفضل أن يحتوي وصف SEO على اسم المنتج.' });
        }

        setSeoAnalysis(tips);
    };

    // فتح معرض الصور لجلب الصور القديمة
    const openGalleryModal = async () => {
        setIsGalleryModalOpen(true);
        if (serverGalleryImages.length === 0) {
            setLoadingGallery(true);
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            try {
                const res = await fetch('/api/gallery', { headers: { 'Authorization': `Bearer ${token}` } });
                if (res.ok) {
                    const data = await res.json();
                    setServerGalleryImages(data.files || []);
                }
            } catch (err) { console.error('Error fetching gallery:', err); }
            finally { setLoadingGallery(false); }
        }
    };

    // اختيار صورة من المعرض وإضافتها لصور المنتج
    const handleSelectFromGallery = (url) => {
        if (!galleryItems.some(item => item.url === url)) {
            setGalleryItems(prev => [...prev, { id: `gallery-${Date.now()}-${Math.random()}`, type: 'existing', url: url }]);
        }
    };

    // تحديث الأسعار لجميع المتغيرات دفعة واحدة (من تبويب السعر)
    const handleGlobalPriceChange = (e) => {
        const { name, value } = e.target;
        if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
        
        // تحويل القيمة إلى رقم لضمان تخزينها بشكل صحيح في قاعدة البيانات
        const numericFields = ['cost_price', 'selling_price', 'sale_price'];
        const finalValue = numericFields.includes(name) && value !== '' ? parseFloat(value) : value;
        setVariants(prev => prev.map(v => ({ ...v, [name]: finalValue })));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        // دالة لتجريد الدومين من روابط الصور لمنع الباك إند من تحميلها كصور خارجية مراراً وتكراراً
        const stripDomain = (url) => {
            if (!url) return url;
            try {
                if (url.startsWith('http')) {
                    const urlObj = new URL(url);
                    if (urlObj.pathname.startsWith('/uploads/')) {
                        return urlObj.pathname;
                    }
                }
            } catch (e) {}
            return url;
        };

        // التحقق من وجود خيار افتراضي واحد على الأقل (إذا نسي المدير تعيينه، نختار الأول تلقائياً)
        if (variants.length > 0 && !variants.some(v => v.is_default)) {
            variants[0].is_default = true; // التعيين التلقائي لتسهيل العمل وتوفير وقت المدير
        }

        // التحقق من صحة الأسعار لتجنب الخسارة أو إدخال بيانات خاطئة
        for (let i = 0; i < variants.length; i++) {
            const v = variants[i];
            const cost = parseFloat(v.cost_price) || 0;
            const selling = parseFloat(v.selling_price) || 0;
            const sale = v.sale_price ? parseFloat(v.sale_price) : 0;

            if (cost > 0) {
                if (selling > 0 && selling < cost) {
                    setError(`خطأ في التسعير (المتغير #${i + 1}): سعر البيع (${selling}) لا يمكن أن يكون أقل من سعر التكلفة (${cost}).`);
                    setLoading(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                }
                if (sale > 0 && sale < cost) {
                    setError(`خطأ في التسعير (المتغير #${i + 1}): سعر التخفيض (${sale}) لا يمكن أن يكون أقل من سعر التكلفة (${cost}).`);
                    setLoading(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                }
            }
            if (sale > 0 && sale >= selling) {
                setError(`خطأ في التسعير (المتغير #${i + 1}): سعر التخفيض (${sale}) يجب أن يكون أقل من سعر البيع (${selling}).`);
                setLoading(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
        }

               const attributesOrder = {};
        variants.forEach(v => {
            if (v.attributes) {
                Object.keys(v.attributes).forEach(propId => {
                    const prop = properties.find(p => String(p.id) === String(propId));
                    if (prop && !['__proto__', 'constructor', 'prototype'].includes(prop.name)) {
                        if (!attributesOrder[prop.name]) attributesOrder[prop.name] = [];
                        const valArray = Array.isArray(v.attributes[propId]) ? v.attributes[propId] : [v.attributes[propId]];
                        valArray.forEach(valId => {
                            const attrVal = prop.attributes.find(a => String(a.id) === String(valId));
                            if (attrVal && !attributesOrder[prop.name].includes(attrVal.value)) {
                                attributesOrder[prop.name].push(attrVal.value);
                            }
                        });
                    }
                });
            }
        });

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        let uploadedImageUrls = [];

        // 1. رفع الصور أولاً إذا وجدت
        const newFiles = galleryItems.filter(item => item.type === 'new').map(item => item.file);
        if (newFiles.length > 0) {
            setIsUploading(true);
            setUploadProgress(0);
            try {
                const uploadData = new FormData();
                newFiles.forEach(file => {
                    uploadData.append('images', file);
                });

                await new Promise((resolve, reject) => {
                    // جلب مسار الـ API الصحيح كما هو مطبق في الـ fetch interceptor
                    let API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
                    if (API_BASE_URL.endsWith('/')) API_BASE_URL = API_BASE_URL.slice(0, -1);
                    const activeBaseUrl = API_BASE_URL || (window.Capacitor?.isNativePlatform?.() ? 'https://api.kida-iq.app' : '');

                    const xhr = new XMLHttpRequest();
                    xhr.open('POST', `${activeBaseUrl}/api/upload`);
                    xhr.withCredentials = true; // 🛡️ ضروري جداً لإرسال الـ HttpOnly Cookies
                    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
                    
                    xhr.upload.onprogress = (event) => {
                        if (event.lengthComputable) {
                            const percentComplete = Math.round((event.loaded / event.total) * 100);
                            setUploadProgress(percentComplete);
                        }
                    };

                    xhr.onload = () => {
                        if (xhr.status >= 200 && xhr.status < 300) {
                            try {
                                const data = JSON.parse(xhr.responseText);
                                if (data.urls) {
                                    uploadedImageUrls = data.urls;
                                    resolve();
                                } else {
                                    reject(new Error(data.error || data.message || 'فشل رفع الصور'));
                                }
                            } catch (err) { reject(err); }
                        } else { reject(new Error('فشل الرفع من السيرفر')); }
                    };

                    xhr.onerror = () => reject(new Error('حدث خطأ في الشبكة أثناء الرفع'));
                    xhr.send(uploadData);
                });
            } catch (uploadError) {
                setError(uploadError.message);
                setLoading(false);
                setIsUploading(false);
                setUploadProgress(0);
                return; // إيقاف العملية إذا فشل الرفع
            } finally {
                setIsUploading(false);
                setUploadProgress(0);
            }
        }

        try {
            // إعادة بناء مصفوفة الصور النهائية بالترتيب الصحيح
            // وإنشاء خريطة لربط الروابط المؤقتة بالروابط النهائية للمتغيرات
            const urlMap = {};
            let uploadIndex = 0;
            const finalImages = galleryItems.map(item => {
                const finalUrl = item.type === 'existing' ? item.url : uploadedImageUrls[uploadIndex++];
                if (!['__proto__', 'constructor', 'prototype'].includes(item.url)) {
                    urlMap[item.url] = finalUrl;
                }
                return finalUrl;
            });

        // توسيع المتغيرات (Generating Variants from Multi-select)
        const expandedVariants = [];
        let globalSortOrder = 0;
        variants.forEach(v => {
            const attrKeys = Object.keys(v.attributes || {});
            
            const variantGeneratingKeys = [];
            const staticAttributes = [];

            // فصل السمات التي تولد متغيرات (مثل اللون والمقاس) عن السمات الثابتة (مثل الخامة)
            attrKeys.forEach(key => {
                const prop = properties.find(p => p.id == key);
                const val = v.attributes[key];
                const valArray = Array.isArray(val) ? val : [val];
                
                if (prop && (prop.name === 'الخامة' || prop.name === 'المادة' || prop.name === 'نوع القماش')) {
                    staticAttributes.push(...valArray);
                } else {
                    variantGeneratingKeys.push(valArray);
                }
            });

            const arraysToCombine = variantGeneratingKeys.filter(arr => arr.length > 0);

            if (arraysToCombine.length === 0) {
                // إذا لم يتم اختيار أي سمات، أضف المتغير كما هو (بدون سمات)
                expandedVariants.push({
                    ...v,
                    cost_price: parseFloat(v.cost_price) || 0,
                    selling_price: parseFloat(v.selling_price) || 0,
                    sale_price: v.sale_price ? parseFloat(v.sale_price) : null,
                    stock_quantity: parseInt(v.stock_quantity) || 0,
                    attribute_ids: staticAttributes,
                        image_url: stripDomain(v.image_url),
                        is_default: v.is_default ? 1 : 0,
                        sort_order: globalSortOrder++
                });
            } else {
                // دالة لعمل Cartesian Product (ضرب ديكارتي) لجميع الاحتمالات
                const combine = (acc, curr) => acc.flatMap(a => curr.map(c => [...a, c]));
                const combinations = arraysToCombine.reduce(combine, [[]]);
                
                combinations.forEach((combo, idx) => {
                    // عند توسيع صف واحد إلى عدة متغيرات (مثل اختيار لونين لنفس المقاس)،
                    // يجب أن يحتفظ المتغير الأول فقط بالمعرف (ID) الأصلي ليتم تحديثه،
                    // بينما تُعامل المتغيرات الأخرى كجديدة (بدون ID) ليتم إضافتها.
                    const variantId = idx === 0 ? v.id : undefined;
                    
                    // إضافة رقم تسلسلي للـ SKU في حال تم توليد متغيرات متعددة لمنع تكرار نفس الرمز
                    const finalSku = idx === 0 ? v.sku : (v.sku ? `${v.sku}-${idx}` : '');

                    expandedVariants.push({
                        ...v,
                        id: variantId,
                        sku: adminRole === 'vendor' && !finalSku ? `KD-${Math.random().toString(36).substring(2, 8).toUpperCase()}` : finalSku,
                        cost_price: adminRole === 'vendor' ? 0 : (parseFloat(v.cost_price) || 0),
                        selling_price: parseFloat(v.selling_price) || 0,
                        sale_price: adminRole === 'vendor' ? null : (v.sale_price ? parseFloat(v.sale_price) : null),
                        stock_quantity: parseInt(v.stock_quantity) || 0,
                        attribute_ids: [...combo, ...staticAttributes],
                            is_default: (idx === 0 && v.is_default) ? 1 : 0,
                        // استخدام الرابط النهائي من الخريطة إذا كان من المعرض، أو الرابط المباشر
                        image_url: stripDomain(urlMap[v.image_url] || v.image_url),
                        sort_order: globalSortOrder++
                    });
                });
            }
        });

        // تجهيز البيانات للإرسال
        const payload = {
            ...formData,
            is_active: adminRole === 'vendor' ? 0 : (formData.is_active ? 1 : 0),
            // استخدام الصورة الأولى كصورة رئيسية إذا لم يتم إدخال رابط يدوي
            image_url: stripDomain(formData.image_url || (finalImages.length > 0 ? finalImages[0] : '')),
            // إرسال جميع الصور للمعرض
            images: finalImages.map(img => stripDomain(img)),
            // التصنيفات هي بالفعل مصفوفة الآن
            collections: formData.collections,
            // تجميع الإعدادات في كائن واحد
            settings: {
                show_price: formData.show_price,
                hide_stock: formData.hide_stock,
                free_shipping: formData.free_shipping,
                custom_shipping_cost: formData.custom_shipping_cost ? parseInt(formData.custom_shipping_cost) : null,
                is_new: formData.is_new,
                allow_reviews: formData.allow_reviews,
                size_chart: sizeChartRows,
                specifications: specifications.filter(s => s.key.trim() || s.value.trim()),
                related_products: formData.related_products,
                attributes_order: attributesOrder,
                warehouse: formData.warehouse
            },
            // تحويل الأرقام في المتغيرات
            variants: expandedVariants
        };

            const url = id ? `/api/products/${id}` : '/api/products';
            const method = id ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method: method,
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const data = await response.json();
                const message = data.message || data.error || 'فشل حفظ المنتج';
                const details = data.details ? `\nالتفاصيل التقنية: ${data.details}` : '';
                throw new Error(message + details);
            }

            toast.success(id ? 'تم تحديث المنتج بنجاح!' : 'تم إضافة المنتج بنجاح!');
            if (!id) {
                localStorage.removeItem('addProductDraft'); // مسح المسودة بعد نجاح الإضافة
            }
            // navigate('/'); // تم إيقاف الانتقال لتبقى في نفس الصفحة
        } catch (err) {
            setError(err.message);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } finally {
            setLoading(false);
        }
    };

    const isSlugTaken = formData.slug && existingSlugs.some(s => s.slug === formData.slug && String(s.id) !== String(id));

    return (
        <div className="add-product-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
https://www.kida-iq.app/kida-secure-panel/vendor-stats                    <Link to={adminRole === 'vendor' ? "/vendor-products" : "/kida-secure-panel/products"} className="back-button" style={{ backgroundColor: 'var(--text-secondary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}>
                        <FontAwesomeIcon icon={faArrowRight} />
                        <span>إدارة المنتجات</span>
                    </Link>
                    <Link to="/" target="_blank" rel="noopener noreferrer" className="back-button" style={{ backgroundColor: '#27ae60', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', fontWeight: 'bold', boxShadow: '0 4px 12px rgba(39, 174, 96, 0.3)' }}>
                        <FontAwesomeIcon icon={faStore} />
                        <span>عرض المتجر</span>
                    </Link>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <h1 style={{ margin: 0, fontSize: '1.8rem' }}>{id ? 'تعديل المنتج' : 'إضافة منتج جديد'}</h1>
                    {!id && (
                        <button type="button" onClick={clearDraft} className="action-button delete" style={{ margin: 0, padding: '8px 15px', fontSize: '0.9rem', borderRadius: '8px' }} title="مسح المسودة والبدء من جديد">
                            <FontAwesomeIcon icon={faTrash} /> مسح
                        </button>
                    )}
                </div>
            </div>
            {error && (
                <div style={{
                    backgroundColor: '#fee2e2',
                    border: '1px solid #ef4444',
                    color: '#b91c1c',
                    padding: '15px',
                    borderRadius: '8px',
                    marginBottom: '20px',
                    textAlign: 'right',
                    direction: 'rtl',
                    whiteSpace: 'pre-wrap'
                }}>
                    <strong><FontAwesomeIcon icon={faExclamationTriangle} /> تنبيه:</strong> {error}
                </div>
            )}
            <form onSubmit={handleSubmit} className="product-form" style={{ paddingBottom: '100px' }}>
                {adminRole !== 'vendor' && (
                    <div className="tabs-container" style={{ marginBottom: '25px', justifyContent: 'center' }}>
                        <button type="button" onClick={() => setActiveLang('ar')} className={`tab-btn ${activeLang === 'ar' ? 'active' : ''}`}>العربية (الافتراضية)</button>
                        <button type="button" onClick={() => setActiveLang('en')} className={`tab-btn ${activeLang === 'en' ? 'active' : ''}`} dir="ltr">English</button>
                        <button type="button" onClick={() => setActiveLang('ku')} className={`tab-btn ${activeLang === 'ku' ? 'active' : ''}`}>كوردی</button>
                        <button type="button" onClick={handleAutoTranslate} disabled={isTranslating} className="tab-btn" style={{backgroundColor: 'var(--primary-color)', color: 'white', marginRight: 'auto'}}>
                            <FontAwesomeIcon icon={faMagic} /> {isTranslating ? 'جاري الترجمة...' : 'ترجمة تلقائية 🌐'}
                        </button>
                    </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '25px', alignItems: 'flex-start' }}>
                    
                    {/* ================= العمود الأيمن (المحتوى الرئيسي) ================= */}
                    <div style={{ flex: '1 1 65%', minWidth: '300px', display: 'flex', flexDirection: 'column', gap: '25px' }}>
                        
                        {/* 1. المعلومات الأساسية */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('basic')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.basic ? '0' : '20px', borderBottom: collapsedSections.basic ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.basic ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>المعلومات الأساسية</h3>
                                <FontAwesomeIcon icon={collapsedSections.basic ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.basic && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            
                            <div className="form-group">
                                <label>{adminRole === 'vendor' ? 'اسم المنتج' : `اسم المنتج ${activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}`}</label>
                                {activeLang === 'ar' && <FastInput type="text" name="name" value={formData.name} onChange={handleChange} required />}
                                {activeLang === 'en' && <FastInput type="text" name="name_en" value={formData.name_en} onChange={handleChange} dir="ltr" />}
                                {activeLang === 'ku' && <FastInput type="text" name="name_ku" value={formData.name_ku} onChange={handleChange} />}
                            </div>
                            
                            {adminRole !== 'vendor' && (
                            <div className="form-group">
                                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px'}}>
                                    <label style={{marginBottom: 0}}>رابط المنتج (Slug) المتوافق مع السيو</label>
                                    {id && (
                                        <button type="button" onClick={() => setFormData(prev => ({...prev, slug: getUniqueSlug(generateSlug(prev.name))}))} className="small-button" style={{fontSize: '0.8rem', backgroundColor: '#3498db', color: 'white'}}>
                                            <FontAwesomeIcon icon={faMagic} /> إعادة التوليد
                                        </button>
                                    )}
                                </div>
                                <FastInput type="text" name="slug" value={formData.slug} onChange={handleChange} placeholder="مثال: elegant-girls-party-dress (يتولد تلقائياً أثناء كتابة الاسم)" style={{direction: 'ltr', textAlign: 'left', borderColor: isSlugTaken ? '#e74c3c' : 'var(--border-color)', boxShadow: isSlugTaken ? '0 0 0 2px rgba(231, 76, 60, 0.2)' : 'none'}} />
                                {isSlugTaken ? (
                                    <p className="help-text" style={{fontSize: '0.85rem', color: '#e74c3c', marginTop: '5px', fontWeight: 'bold'}}>
                                        ⚠️ هذا الرابط (Slug) مستخدم بالفعل لمنتج آخر. يرجى تغييره لضمان عمل المتجر بشكل صحيح.
                                    </p>
                                ) : (
                                    <p className="help-text" style={{fontSize: '0.8rem', color: '#666', marginTop: '5px'}}>يظهر هذا الرابط في الـ URL الخاص بالمنتج، يفضل أن يكون باللغة الإنجليزية لنتائج بحث أفضل في جوجل.</p>
                                )}
                            </div>
                            )}
                            
                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <label>{adminRole === 'vendor' ? 'وصف المنتج' : `الوصف ${activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}`}</label>
                                {activeLang === 'ar' && <FastInput as="textarea" name="description" value={formData.description} onChange={handleChange} placeholder="اكتب وصفاً جذاباً لمنتجك يوضح مميزاته..." style={{minHeight: '150px', direction: 'rtl', fontFamily: 'inherit'}} />}
                                {activeLang === 'en' && <FastInput as="textarea" name="description_en" value={formData.description_en} onChange={handleChange} style={{minHeight: '150px', direction: 'ltr', fontFamily: 'inherit'}} />}
                                {activeLang === 'ku' && <FastInput as="textarea" name="description_ku" value={formData.description_ku} onChange={handleChange} style={{minHeight: '150px', direction: 'rtl', fontFamily: 'inherit'}} />}
                            </div>

                            {adminRole !== 'vendor' && (
                            <div className="form-group" style={{ marginTop: '20px', padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                <label style={{ fontWeight: 'bold', marginBottom: '10px', display: 'block' }}>جدول المواصفات (يظهر أسفل الوصف للزبون)</label>
                                {specifications.map((spec, idx) => (
                                <div key={idx} style={{ display: 'flex', gap: '10px', marginBottom: '10px', alignItems: 'center' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                        <button type="button" onClick={() => moveSpecification(idx, 'up')} disabled={idx === 0} style={{ background: 'none', border: 'none', color: idx === 0 ? '#ccc' : 'var(--text-secondary)', cursor: idx === 0 ? 'not-allowed' : 'pointer', padding: '2px', fontSize: '0.85rem', lineHeight: 1 }} title="تحريك للأعلى">▲</button>
                                        <button type="button" onClick={() => moveSpecification(idx, 'down')} disabled={idx === specifications.length - 1} style={{ background: 'none', border: 'none', color: idx === specifications.length - 1 ? '#ccc' : 'var(--text-secondary)', cursor: idx === specifications.length - 1 ? 'not-allowed' : 'pointer', padding: '2px', fontSize: '0.85rem', lineHeight: 1 }} title="تحريك للأسفل">▼</button>
                                    </div>
                                        <FastInput 
                                            type="text" 
                                            debounceTime={300}
                                            placeholder="الخاصية (مثال: المادة)" 
                                            value={spec.key}
                                            onChange={(e) => { const newSpecs = [...specifications]; newSpecs[idx].key = e.target.value; setSpecifications(newSpecs); }}
                                            style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                                        />
                                        <FastInput 
                                            type="text" 
                                            debounceTime={300}
                                            placeholder="القيمة (مثال: قطن 100%)" 
                                            value={spec.value}
                                            onChange={(e) => { const newSpecs = [...specifications]; newSpecs[idx].value = e.target.value; setSpecifications(newSpecs); }}
                                            style={{ flex: 2, padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                                        />
                                        <button 
                                            type="button" 
                                            onClick={() => setSpecifications(specifications.filter((_, i) => i !== idx))} 
                                            className="action-btn-icon delete" 
                                            style={{ margin: 0, width: '42px', height: '42px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }} 
                                            title="حذف الصف"
                                        >
                                            <FontAwesomeIcon icon={faTrash} />
                                        </button>
                                    </div>
                                ))}
                                <div style={{ marginTop: '10px' }}>
                                    <button 
                                        type="button" 
                                        onClick={() => setSpecifications([...specifications, { key: '', value: '' }])} 
                                        className="small-button" 
                                        style={{ backgroundColor: 'transparent', color: 'var(--primary-color)', border: '1px dashed var(--primary-color)', padding: '8px 15px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                                    >
                                        <FontAwesomeIcon icon={faPlus} /> إضافة صف آخر
                                    </button>
                                </div>
                            </div>
                            )}
                            </div>
                            )}
                        </div>

                        {/* 2. الصور والوسائط */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('media')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.media ? '0' : '20px', borderBottom: collapsedSections.media ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.media ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>الصور والوسائط</h3>
                                <FontAwesomeIcon icon={collapsedSections.media ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.media && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            
                            <div style={{ display: 'flex', gap: '15px', marginBottom: '15px', flexWrap: 'wrap' }}>
                                <div 
                                    className="drop-zone"
                                    onDragOver={handleDragOver}
                                    onDrop={handleDrop}
                                    onClick={() => document.getElementById('fileInput').click()}
                                    style={{ 
                                        flex: 1, minWidth: '250px', marginBottom: 0, display: 'flex', flexDirection: 'column',
                                        alignItems: 'center', justifyContent: 'center', padding: '20px 15px', backgroundColor: 'var(--bg-card)',
                                        color: adminRole === 'vendor' && galleryItems.length >= 6 ? '#e74c3c' : 'var(--text-secondary)', border: `2px dashed ${adminRole === 'vendor' && galleryItems.length >= 6 ? '#e74c3c' : 'var(--border-color)'}`, borderRadius: '12px',
                                        cursor: adminRole === 'vendor' && galleryItems.length >= 6 ? 'not-allowed' : 'pointer', transition: 'all 0.3s ease', textAlign: 'center',
                                        pointerEvents: adminRole === 'vendor' && galleryItems.length >= 6 ? 'none' : 'auto'
                                    }}
                                    onMouseEnter={(e) => { if(adminRole !== 'vendor' || galleryItems.length < 6) { e.currentTarget.style.borderColor = 'var(--primary-color)'; e.currentTarget.style.backgroundColor = 'var(--hover-bg)'; e.currentTarget.style.color = 'var(--primary-color)'; } }}
                                    onMouseLeave={(e) => { if(adminRole !== 'vendor' || galleryItems.length < 6) { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.backgroundColor = 'var(--bg-card)'; e.currentTarget.style.color = 'var(--text-secondary)'; } }}
                                >
                                    <FontAwesomeIcon icon={faCloudUploadAlt} style={{ fontSize: '2.5rem', marginBottom: '10px', color: 'var(--primary-color)' }} />
                                    <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold' }}>{adminRole === 'vendor' && galleryItems.length >= 6 ? 'تم بلوغ الحد الأقصى للصور' : 'اسحب الصور وأفلتها هنا، أو اضغط للرفع'}</p>
                                    <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', opacity: 0.8 }}>{adminRole === 'vendor' ? 'الحد الأقصى 6 صور للمنتج الواحد' : 'يدعم رفع صور متعددة دفعة واحدة'}</p>
                                    <input type="file" id="fileInput" multiple accept="image/*" onChange={handleFileSelect} style={{ display: 'none' }} />
                                </div>
                                {adminRole !== 'vendor' && (
                                    <button 
                                        type="button" onClick={openGalleryModal}
                                        style={{ flex: '0 0 200px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', backgroundColor: 'var(--hover-bg)', color: 'var(--primary-color)', border: '2px dashed var(--primary-color)', borderRadius: '10px', cursor: 'pointer', transition: 'all 0.3s ease' }}
                                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--primary-color)'; e.currentTarget.style.color = 'white'; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--hover-bg)'; e.currentTarget.style.color = 'var(--primary-color)'; }}
                                    >
                                        <FontAwesomeIcon icon={faImages} style={{ fontSize: '2rem', marginBottom: '8px' }} />
                                        <strong>اختر من المعرض</strong>
                                    </button>
                                )}
                            </div>

                            {isUploading && (
                                <div style={{ marginBottom: '20px', backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--primary-color)', animation: 'fadeInUp 0.3s ease' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', marginBottom: '10px', fontWeight: 'bold' }}>
                                        <span style={{ color: 'var(--primary-color)' }}>جاري رفع الصور للسيرفر...</span>
                                        <span>{uploadProgress}%</span>
                                    </div>
                                    <div style={{ width: '100%', height: '10px', backgroundColor: 'var(--hover-bg)', borderRadius: '5px', overflow: 'hidden', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)' }}>
                                        <div style={{ width: `${uploadProgress}%`, height: '100%', backgroundColor: 'var(--primary-color)', transition: 'width 0.3s ease' }}></div>
                                    </div>
                                </div>
                            )}

                            {galleryItems.length > 0 && (
                                <div style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', marginBottom: '20px', border: '1px solid var(--border-color)' }}>
                                    <h4 style={{ margin: '0 0 10px 0', fontSize: '1rem', color: 'var(--text-main)' }}>الصور المحددة (اسحب للترتيب أو اضغط لتعيين كصورة رئيسية):</h4>
                                    <div className="preview-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                                        {galleryItems.map((item, index) => (
                                            <div 
                                                key={item.id} className={`preview-image-wrapper draggable`} draggable
                                                onDragStart={(e) => handleDragStart(e, index)} onDragEnter={(e) => handleDragEnter(e, index)}
                                                onDragOver={(e) => e.preventDefault()} onDragEnd={handleDragEnd} onClick={() => setAsMain(index)}
                                                title={index === 0 ? "الصورة الرئيسية" : "اسحب للترتيب أو اضغط للتعيين كصورة رئيسية"}
                                                style={{ 
                                                    position: 'relative', width: '90px', height: '90px', 
                                                    border: index === 0 ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', 
                                                    borderRadius: '8px', overflow: 'hidden', cursor: 'grab',
                                                    opacity: draggingIndex === index ? 0.5 : 1,
                                                    transform: dragOverIndex === index && draggingIndex !== index ? 'scale(1.05)' : 'scale(1)',
                                                    boxShadow: dragOverIndex === index && draggingIndex !== index ? '0 0 0 2px var(--primary-color)' : '0 2px 5px rgba(0,0,0,0.1)',
                                                    transition: 'all 0.2s ease', backgroundColor: '#fff'
                                                }}
                                            >
                                            <img src={sanitizeUrl(item.url)} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                {index === 0 && <span style={{ position: 'absolute', bottom: '0', left: '0', right: '0', backgroundColor: 'var(--primary-color)', color: '#fff', fontSize: '0.7rem', textAlign: 'center', padding: '3px 0', fontWeight: 'bold' }}>رئيسية</span>}
                                                <button type="button" onClick={(e) => { e.stopPropagation(); removeGalleryItem(index); }} style={{ position: 'absolute', top: '4px', right: '4px', background: 'rgba(220, 20, 60, 0.85)', color: 'white', border: 'none', borderRadius: '50%', width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: '0.75rem', padding: 0, boxShadow: '0 2px 4px rgba(0,0,0,0.2)', zIndex: 10 }} title="حذف الصورة"><FontAwesomeIcon icon={faTimes} /></button>
                                                <div style={{ position: 'absolute', top: '4px', left: '4px', backgroundColor: 'rgba(0,0,0,0.6)', color: 'white', borderRadius: '4px', padding: '2px 5px', fontSize: '0.65rem', pointerEvents: 'none' }}>{index + 1}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {adminRole !== 'vendor' && (
                            <div className="form-group" style={{ marginBottom: '20px' }}>
                                <label>رابط الصورة المباشر (اختياري)</label>
                                <FastInput type="text" name="image_url" value={formData.image_url} onChange={handleChange} placeholder="أدخل رابطاً أو استخدم الرفع بالأعلى" />
                            </div>
                            )}

                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <button 
                                    type="button" onClick={() => setIsSizeChartModalOpen(true)} 
                                    style={{ 
                                        width: '100%', padding: '10px 15px', fontSize: '1rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', 
                                        border: '1px dashed var(--border-color)', borderRadius: '8px', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', transition: 'all 0.3s ease'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(229, 142, 79, 0.1)'; e.currentTarget.style.borderColor = 'var(--primary-color)'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--hover-bg)'; e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                                >
                                    <FontAwesomeIcon icon={faTable} style={{ color: 'var(--primary-color)' }} /> 
                                    <strong>إدارة دليل المقاسات المخصص لهذا المنتج</strong>
                                </button>
                            </div>
                            </div>
                            )}
                        </div>

                        {/* 3. التسعير والمخزون والمتغيرات */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('pricing')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.pricing ? '0' : '20px', borderBottom: collapsedSections.pricing ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.pricing ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>التسعير والمخزون</h3>
                                <FontAwesomeIcon icon={collapsedSections.pricing ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.pricing && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            
                            {adminRole !== 'vendor' && (
                            <div className="form-group" style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', marginBottom: '20px', border: '1px solid var(--border-color)' }}>
                                <label style={{ marginBottom: '10px', display: 'block' }}>نوع المنتج</label>
                                <div style={{ display: 'flex', gap: '30px' }}>
                                    <label style={{ fontWeight: 'normal', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <input type="radio" name="product_type" value="simple" checked={formData.product_type === 'simple'} onChange={handleChange} /> منتج بسيط (خيار واحد لكل سمة)
                                    </label>
                                    <label style={{ fontWeight: 'normal', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <input type="radio" name="product_type" value="variable" checked={formData.product_type === 'variable'} onChange={handleChange} /> منتج متعدد (خيارات متعددة)
                                    </label>
                                </div>
                            </div>
                            )}

                            {adminRole !== 'vendor' && (
                            <div className="form-group" style={{ marginBottom: '20px' }}>
                                <label>تسعير المنتج (سيتم تطبيقه سريعاً على جميع المتغيرات)</label>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '15px' }}>
                                    <div>
                                        <label style={{fontSize: '0.9em'}}>سعر التكلفة (د.ع)</label>
                                        <FastInput type="number" name="cost_price" value={variants[0]?.cost_price ?? ''} onChange={handleGlobalPriceChange} required />
                                    </div>
                                    <div>
                                        <label style={{fontSize: '0.9em'}}>سعر البيع (د.ع)</label>
                                        <FastInput type="number" name="selling_price" value={variants[0]?.selling_price ?? ''} onChange={handleGlobalPriceChange} required />
                                    </div>
                                    <div>
                                        <label style={{fontSize: '0.9em'}}>سعر التخفيض (اختياري)</label>
                                        <FastInput type="number" name="sale_price" value={variants[0]?.sale_price ?? ''} onChange={handleGlobalPriceChange} />
                                    </div>
                                </div>
                                {/* مؤشر الربح الشامل الذكي */}
                                {(() => {
                                    const c = parseFloat(variants[0]?.cost_price);
                                    const s = parseFloat(variants[0]?.selling_price);
                                    const sale = parseFloat(variants[0]?.sale_price);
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
                                            <div style={{ marginTop: '15px', padding: '12px 15px', backgroundColor: config.bg, border: `1px solid ${config.color}`, borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', animation: 'fadeInUp 0.3s ease' }}>
                                                <span style={{ color: finalColor, fontWeight: 'bold', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <FontAwesomeIcon icon={percentage >= 50 ? faCheck : faExclamationTriangle} />
                                                    {config.label}
                                                </span>
                                                <div style={{ display: 'flex', gap: '20px' }}>
                                                    <span style={{ color: finalColor, fontSize: '0.95rem' }}>هامش الربح: <strong style={{fontSize: '1.1rem'}}>{percentage}%</strong></span>
                                                    <span style={{ color: finalColor, fontSize: '0.95rem' }}>الصافي: <strong>{profit.toLocaleString()} د.ع</strong></span>
                                                </div>
                                            </div>
                                        );
                                    }
                                    return null;
                                })()}
                            </div>
                            )}

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                                <h4 style={{ margin: 0, color: 'var(--text-main)' }}>{adminRole === 'vendor' ? 'المقاسات والألوان المتوفرة' : 'المتغيرات والخيارات (Variants)'}</h4>
                                {variants.length > 1 && adminRole !== 'vendor' && (
                                    <button type="button" onClick={generateAllSKUs} className="small-button" style={{ backgroundColor: '#eafaf1', color: '#27ae60', border: '1px solid #27ae60', borderRadius: '6px' }}>
                                        <FontAwesomeIcon icon={faMagic} /> توليد SKU للكل
                                    </button>
                                )}
                            </div>
                            {variants.map((variant, index) => {
                                const vKey = variant.id || variant._uid || index;
                                return (
                                <div 
                                    key={vKey} 
                                    className={`variant-group ${draggingVariantIndex === index ? 'dragging' : ''}`}
                                    draggable
                                    onDragStart={(e) => handleVariantDragStart(e, index)}
                                    onDragEnter={(e) => handleVariantDragEnter(e, index)}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDragEnd={handleVariantDragEnd}
                                    style={{
                                        transform: dragOverVariantIndex === index && draggingVariantIndex !== index ? 'scale(1.02)' : 'scale(1)',
                                        transition: 'transform 0.2s ease',
                                        border: dragOverVariantIndex === index && draggingVariantIndex !== index ? '2px dashed var(--primary-color)' : ''
                                    }}
                                >
                                    <div style={{ 
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                                        marginBottom: collapsedVariants.includes(vKey) ? '0' : '20px', 
                                        backgroundColor: 'var(--hover-bg)', padding: '12px 15px', borderRadius: '8px',
                                        borderBottom: collapsedVariants.includes(vKey) ? 'none' : '2px solid var(--primary-color)'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                {/* أزرار الترتيب للأجهزة اللمسية (الآيباد والموبايل) */}
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); moveVariant(index, 'up'); }} disabled={index === 0} style={{ background: 'none', border: 'none', color: index === 0 ? '#ccc' : 'var(--text-secondary)', cursor: index === 0 ? 'not-allowed' : 'pointer', padding: '2px', fontSize: '0.75rem', lineHeight: 1 }}>▲</button>
                                                    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); moveVariant(index, 'down'); }} disabled={index === variants.length - 1} style={{ background: 'none', border: 'none', color: index === variants.length - 1 ? '#ccc' : 'var(--text-secondary)', cursor: index === variants.length - 1 ? 'not-allowed' : 'pointer', padding: '2px', fontSize: '0.75rem', lineHeight: 1 }}>▼</button>
                                                </div>
                                                <div className="variant-drag-handle" title="اسحب للترتيب (للكمبيوتر)" style={{ cursor: 'grab', margin: 0 }}>
                                                    <FontAwesomeIcon icon={faGripLines} />
                                                </div>
                                            </div>
                                            <button type="button" onClick={() => toggleCollapse(vKey)} className="small-button" style={{ backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', width: '30px', height: '30px', padding: 0, borderRadius: '50%', border: '1px solid var(--border-color)' }}>
                                                <FontAwesomeIcon icon={collapsedVariants.includes(vKey) ? faChevronDown : faChevronUp} />
                                            </button>
                                            <h4 style={{ margin: 0, color: 'var(--primary-color)', fontSize: '1.1rem' }}>
                                                المتغير {getVariantTitle(variant, index)} 
                                                {collapsedVariants.includes(vKey) && variant.sku && <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginRight: '10px' }}>({variant.sku})</span>}
                                            </h4>
                                        </div>
                                        <div style={{ display: 'flex', gap: '10px' }}>
                                            <button 
                                                type="button" onClick={() => setVariantAsDefault(index)} 
                                                className={`action-btn-icon ${variant.is_default ? 'view' : 'read'}`}
                                                style={{ width: 'auto', padding: '5px 10px', fontSize: '0.85rem', gap: '5px', display: 'flex', alignItems: 'center' }}
                                                title="تعيين كخيار افتراضي"
                                            >
                                                <FontAwesomeIcon icon={faStar} style={{ color: variant.is_default ? '#f1c40f' : '#ccc', marginLeft: '5px' }} />
                                                {variant.is_default ? 'الخيار الافتراضي' : 'تعيين كافتراضي'}
                                            </button>
                                            {variants.length > 1 && (
                                                <button type="button" onClick={() => removeVariant(index)} className="remove-btn" style={{ width: 'auto', padding: '5px 15px', margin: 0 }}>حذف</button>
                                            )}
                                        </div>
                                    </div>
                                    
                                    {!collapsedVariants.includes(vKey) && (
                                        <>
                                        <div className="form-group" style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', backgroundColor: 'var(--bg-body)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                            {properties.map(prop => (
                                                // فلترة للتاجر لعرض المقاس واللون فقط
                                                (adminRole !== 'vendor' || prop.name === 'اللون' || prop.type === 'color' || prop.name === 'المقاس' || prop.name === 'العمر') && (
                                                <div key={prop.id} style={{ marginBottom: '10px', flex: 1, minWidth: '200px' }}>
                                                    <label style={{ display: 'block', fontSize: '0.9em', marginBottom: '5px' }}>{prop.name}</label>
                                                    <div className="multi-select-container">
                                                        <div className="selected-attributes">
                                                            {variant.attributes && variant.attributes[prop.id] && (Array.isArray(variant.attributes[prop.id]) ? variant.attributes[prop.id] : [variant.attributes[prop.id]]).map(attrId => {
                                                                const attr = prop.attributes.find(a => a.id == attrId);
                                                                return attr ? (
                                                                    <span key={attrId} className="attribute-chip">
                                                                        {attr.value}
                                                                        <button type="button" onClick={() => removeAttributeFromVariant(index, prop.id, attrId)}>×</button>
                                                                    </span>
                                                                ) : null;
                                                            })}
                                                        </div>
                                                        <select 
                                                            value="" onChange={(e) => addAttributeToVariant(index, prop.id, e.target.value)} className="attribute-select"
                                                        >
                                                            <option value="">اختر {prop.name}...</option>
                                                            {prop.attributes.map(attr => (
                                                                <option key={attr.id} value={attr.id}>{attr.value}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </div>
                                                )
                                            ))}
                                        </div>
                                        <div className="form-group" style={{ display: 'grid', gridTemplateColumns: adminRole === 'vendor' ? '1fr 1fr' : 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px' }}>
                                            {adminRole !== 'vendor' && (
                                            <div style={{ flex: 1 }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                                                    <label style={{ fontSize: '0.95em', margin: 0, display: 'block', fontWeight: 'bold' }}><FontAwesomeIcon icon={faBarcode} style={{ color: 'var(--text-secondary)', marginLeft: '5px' }} /> SKU</label>
                                                    <button type="button" onClick={() => generateAutoSKU(index)} style={{ background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontSize: '0.85rem', padding: 0 }}><FontAwesomeIcon icon={faMagic} /> توليد</button>
                                                </div>
                                                <FastInput type="text" name="sku" placeholder="SKU" value={variant.sku} onChange={(e) => handleVariantChange(index, e)} required style={{ padding: '8px 10px', fontSize: '0.9rem' }} />
                                            </div>
                                            )}
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.95em', marginBottom: '5px', display: 'block', fontWeight: 'bold' }}><FontAwesomeIcon icon={faBoxes} style={{ color: 'var(--text-secondary)', marginLeft: '5px' }} /> الكمية</label>
                                                <FastInput type="number" name="stock_quantity" placeholder="الكمية" value={variant.stock_quantity} onChange={(e) => handleVariantChange(index, e)} required min="0" style={{ padding: '8px 10px', fontSize: '0.9rem' }} />
                                            </div>
                                            {adminRole !== 'vendor' && (
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.95em', marginBottom: '5px', display: 'block', fontWeight: 'bold' }}><FontAwesomeIcon icon={faMoneyBillWave} style={{ color: 'var(--text-secondary)', marginLeft: '5px' }} /> التكلفة (د.ع)</label>
                                                <FastInput type="number" name="cost_price" placeholder="سعر التكلفة" value={variant.cost_price} onChange={(e) => handleVariantChange(index, e)} required min="0" style={{ padding: '8px 10px', fontSize: '0.9rem' }} />
                                            </div>
                                            )}
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.95em', marginBottom: '5px', display: 'block', fontWeight: 'bold' }}><FontAwesomeIcon icon={faMoneyBillWave} style={{ color: 'var(--text-secondary)', marginLeft: '5px' }} /> السعر (د.ع)</label>
                                                <FastInput type="number" name="selling_price" placeholder={variants[0]?.selling_price ? `الافتراضي: ${variants[0].selling_price}` : "سعر البيع"} value={variant.selling_price} onChange={(e) => handleVariantChange(index, e)} required min="0" style={{ padding: '8px 10px', fontSize: '0.9rem' }} />
                                            </div>
                                            {adminRole !== 'vendor' && (
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.95em', marginBottom: '5px', display: 'block', fontWeight: 'bold', color: '#e74c3c' }}><FontAwesomeIcon icon={faMoneyBillWave} style={{ color: '#e74c3c', marginLeft: '5px' }} /> تخفيض </label>
                                                <FastInput type="number" name="sale_price" placeholder="تخفيض" value={variant.sale_price} onChange={(e) => handleVariantChange(index, e)} min="0" style={{ borderColor: '#ffb3b3', backgroundColor: '#fff5f5', color: '#e74c3c', padding: '8px 10px', fontSize: '0.9rem' }} />
                                            </div>
                                            )}
                                        </div>
                                        {/* مؤشر الربح الخاص بكل متغير */}
                                        {(() => {
                                            const c = parseFloat(variant.cost_price);
                                            const s = parseFloat(variant.selling_price);
                                            const sale = parseFloat(variant.sale_price);
                                            const activeSell = (sale > 0 && sale < s) ? sale : s;
                                            
                                            if (c > 0 && activeSell > 0 && adminRole !== 'vendor') {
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
                                        <div className="form-group" style={{ padding: '10px 15px', border: '1px dashed var(--border-color)', borderRadius: '8px', backgroundColor: 'var(--bg-body)', display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
                                            <label style={{fontSize: '0.95em', fontWeight: 'bold', display: 'block', marginBottom: '10px'}}>
                                                <FontAwesomeIcon icon={faImages} style={{ color: 'var(--text-secondary)', marginLeft: '5px' }} /> صورة مخصصة:
                                            </label>
                                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                {galleryItems.length > 0 && (
                                                    <div className="variant-image-selector" style={{display: 'flex', gap: '5px', flexWrap: 'wrap'}}>
                                                        {galleryItems.map((item) => (
                                                            <img 
                                                            key={item.id} src={sanitizeUrl(item.url)} alt="Select" 
                                                                style={{
                                                                    width: '40px', height: '40px', objectFit: 'cover', cursor: 'pointer',
                                                                    border: variant.image_url === item.url ? '3px solid var(--primary-color)' : '1px solid var(--border-color)',
                                                                    borderRadius: '8px', opacity: variant.image_url === item.url ? 1 : 0.6,
                                                                    transform: variant.image_url === item.url ? 'scale(1.05)' : 'scale(1)'
                                                                }}
                                                                onClick={() => handleSelectVariantImage(index, item.url)}
                                                                title="استخدم هذه الصورة"
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                                <input type="file" accept="image/*" onChange={(e) => handleVariantImageUpload(index, e)} style={{ maxWidth: '200px', fontSize: '0.85rem' }} />
                                                {variant.image_url && <img src={sanitizeUrl(variant.image_url)} alt="Variant Preview" style={{width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px'}} />}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                            {variants.length > 1 && (
                                                <button type="button" onClick={() => copyVariantDataToAll(index)} className="small-button" style={{backgroundColor: '#3498db', color: 'white', display: 'flex', alignItems: 'center', gap: '5px'}}>
                                                    <FontAwesomeIcon icon={faCopy} /> نسخ {adminRole === 'vendor' ? 'الكمية والسعر للكل' : 'للباقي'}
                                                </button>
                                            )}
                                        </div>
                                        </>
                                    )}
                                </div>
                            )})}
                            <button type="button" onClick={addVariant} className="add-variant-button" style={{ padding: '15px', borderStyle: 'dashed', borderWidth: '2px', backgroundColor: 'transparent' }}><FontAwesomeIcon icon={faPlus} /> إضافة مقاس/لون آخر</button>
                            </div>
                            )}
                        </div>
                    </div>

                    {/* ================= العمود الأيسر (الجانبي) ================= */}
                    <div style={{ flex: '1 1 30%', minWidth: '300px', display: 'flex', flexDirection: 'column', gap: '25px', position: 'sticky', top: '90px' }}>
                        
                        {/* الأقسام الرئيسية (مستقلة ومفتوحة دائماً) */}
                        {adminRole !== 'vendor' && (
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('category')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.category ? '0' : '20px', borderBottom: collapsedSections.category ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.category ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>الأقسام الرئيسية</h3>
                                <FontAwesomeIcon icon={collapsedSections.category ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.category && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <div className="checkbox-group-vertical" style={{ border: '1px solid var(--border-color)', padding: '10px', borderRadius: '8px', backgroundColor: 'var(--hover-bg)' }}>
                                        {availableCategories.map(cat => (
                                            <label key={cat.id} className="checkbox-label" style={{ margin: 0, padding: '5px 0' }}>
                                                <input type="checkbox" value={cat.name} checked={formData.category.includes(cat.name)} onChange={handleCategoryChange} />
                                                {cat.name}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            )}
                        </div>
                        )}

                        {/* 5. حالة المنتج */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('status')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.status ? '0' : '20px', borderBottom: collapsedSections.status ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.status ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>حالة المنتج والتوصيل</h3>
                                <FontAwesomeIcon icon={collapsedSections.status ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.status && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            <div className="form-group checkbox-group" style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start', margin: 0 }}>
                                {adminRole === 'vendor' && (
                                    <div style={{ padding: '15px', backgroundColor: '#fff9c4', borderRadius: '8px', border: '1px dashed #f1c40f', color: '#856404', width: '100%', fontSize: '0.95rem', marginBottom: '10px', lineHeight: '1.5' }}><strong>⚠️ ملاحظة هامة:</strong> سيتم حفظ منتجك وإرساله للإدارة كمسودة. ولن يظهر في المتجر للزبائن حتى تتم مراجعته والموافقة عليه.</div>
                                )}
                                {adminRole !== 'vendor' && (
                                    <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                        <input type="checkbox" name="is_active" checked={formData.is_active} onChange={handleChange} style={{ transform: 'scale(1.2)' }} />
                                        <strong>المنتج نشط (يظهر في المتجر)</strong>
                                    </label>
                                )}
                                {adminRole !== 'vendor' && (
                                <>
                                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                    <input type="checkbox" name="show_price" checked={formData.show_price} onChange={handleChange} style={{ transform: 'scale(1.2)' }} />
                                    إظهار السعر للعملاء
                                </label>
                                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                    <input type="checkbox" name="hide_stock" checked={formData.hide_stock} onChange={handleChange} style={{ transform: 'scale(1.2)' }} />
                                    إخفاء الكمية المتوفرة لهذا المنتج
                                </label>
                                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                    <input type="checkbox" name="free_shipping" checked={formData.free_shipping} onChange={handleChange} style={{ transform: 'scale(1.2)' }} />
                                    تفعيل التوصيل المجاني
                                </label>
                                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                    <input type="checkbox" name="is_new" checked={formData.is_new} onChange={handleChange} style={{ transform: 'scale(1.2)' }} />
                                    إظهار علامة "جديد ✨" على صورة المنتج
                                </label>
                                </>
                                )}
                                
                                <div className="form-group" style={{ marginTop: '15px', width: '100%', borderTop: '1px dashed var(--border-color)', paddingTop: '15px' }}>
                                    <label>تكلفة توصيل مخصصة لهذا المنتج (اختياري)</label>
                                    <input 
                                        type="number" 
                                        name="custom_shipping_cost" 
                                        value={formData.custom_shipping_cost} 
                                        onChange={handleChange} 
                                        placeholder="مثال: 3000" 
                                        style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', boxSizing: 'border-box' }}
                                    />
                                    <p className="help-text" style={{ fontSize: '0.8rem', color: '#666', marginTop: '5px' }}>
                                        إذا حددت تكلفة هنا، سيتم اعتمادها لتوصيل هذا المنتج. اتركها فارغة لاستخدام تكلفة الشحن الرئيسية للمتجر.
                                    </p>
                                </div>
                            </div>
                            </div>
                            )}
                        </div>

                        {adminRole !== 'vendor' && (
                        <>
                        {/* 6. التنظيم */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('organization')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.organization ? '0' : '20px', borderBottom: collapsedSections.organization ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.organization ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>التنظيم والتصنيفات</h3>
                                <FontAwesomeIcon icon={collapsedSections.organization ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.organization && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            <div className="form-group" style={{ marginBottom: '15px' }}>
                                <label>القسم الفرعي (Sub-category)</label>
                                <FastInput type="text" name="sub_category" value={formData.sub_category} onChange={handleChange} placeholder="مثال: صيفي" />
                            </div>
                            <div className="form-group" style={{ marginBottom: '15px' }}>
                                <label>العلامة التجارية (Brand)</label>
                                <FastInput type="text" name="brand" value={formData.brand} onChange={handleChange} placeholder="مثال: Chicco" />
                            </div>
                            <div className="form-group" style={{ marginBottom: '20px' }}>
                                <label>المخزن (Warehouse) - اختياري</label>
                                <select name="warehouse" value={formData.warehouse} onChange={handleChange} style={{ padding: '16px 20px', width: '100%', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)' }}>
                                    <option value="">-- بدون مخزن --</option>
                                    {warehousesList.map((w, idx) => (
                                        <option key={idx} value={w}>{w}</option>
                                    ))}
                                </select>
                                <p className="help-text" style={{fontSize: '0.8rem', color: '#666', marginTop: '5px'}}>يتم إدارة قائمة المخازن من (إدارة التصنيفات).</p>
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <label>التصنيفات التسويقية (Collections)</label>
                                <div className="checkbox-group-vertical" style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--border-color)', padding: '10px', borderRadius: '8px', backgroundColor: 'var(--hover-bg)' }}>
                                    {availableCollections.map(col => (
                                        <label key={col.id} className="checkbox-label" style={{ margin: 0, padding: '5px 0' }}>
                                            <input type="checkbox" value={col.name} checked={formData.collections.includes(col.name)} onChange={handleCollectionChange} />
                                            {col.name}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            </div>
                            )}
                        </div>

                        {/* 7. المنتجات المرتبطة */}
                        <div className="settings-card" style={{ margin: 0, padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                            <div onClick={() => toggleSection('related')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.related ? '0' : '20px', borderBottom: collapsedSections.related ? 'none' : '1px dashed var(--border-color)', paddingBottom: collapsedSections.related ? '0' : '10px' }}>
                                <h3 style={{ margin: 0, color: 'var(--text-main)' }}>أكملي الأناقة 🎀</h3>
                                <FontAwesomeIcon icon={collapsedSections.related ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)', transition: 'transform 0.3s' }} />
                            </div>
                            {!collapsedSections.related && (
                            <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                            <p style={{ fontSize: '0.85rem', color: '#666', marginBottom: '10px', marginTop: 0 }}>اختر منتجات إضافية (مثل الإكسسوارات) لتظهر للزبون عند تصفح هذا المنتج.</p>
                            <div className="search-input-wrapper" style={{ marginBottom: '10px', maxWidth: '100%' }}>
                                <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ left: '10px', right: 'auto', fontSize: '1rem' }} />
                                <input type="text" placeholder="ابحث عن منتج لإضافته..." value={relatedSearchTerm} onChange={(e) => setRelatedSearchTerm(e.target.value)} style={{ padding: '8px 10px 8px 35px', fontSize: '0.9rem', borderRadius: '8px' }} />
                            </div>
                            <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px', backgroundColor: 'var(--bg-body)' }}>
                                {allProducts.filter(p => String(p.id) !== String(id) && p.name.toLowerCase().includes(relatedSearchTerm.toLowerCase())).map(p => (
                                    <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px', borderBottom: '1px solid #eee', cursor: 'pointer', backgroundColor: formData.related_products.includes(p.id) ? 'rgba(229, 142, 79, 0.1)' : 'transparent', borderRadius: '6px' }}>
                                        <input type="checkbox" checked={formData.related_products.includes(p.id)} onChange={(e) => { const isChecked = e.target.checked; setFormData(prev => ({ ...prev, related_products: isChecked ? [...prev.related_products, p.id] : prev.related_products.filter(relId => relId !== p.id) })); }} style={{ transform: 'scale(1.2)' }} />
                                    <img src={sanitizeUrl(p.image_url) || 'https://placehold.co/40x40'} alt="" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #ddd' }} />
                                        <span style={{ fontSize: '0.95rem', fontWeight: formData.related_products.includes(p.id) ? 'bold' : 'normal' }}>{p.name}</span>
                                    </label>
                                ))}
                            </div>
                            </div>
                            )}
                        </div>
                        </>
                        )}

                    </div>
                </div>

                {/* 4. السيو (SEO) - تم نقله لأسفل الصفحة */}
                {adminRole !== 'vendor' && (
                <div className="settings-card" style={{ margin: '25px 0 0 0', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', border: '1px solid var(--border-color)' }}>
                    <div onClick={() => toggleSection('seo')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: collapsedSections.seo ? '0' : '20px', paddingBottom: collapsedSections.seo ? '0' : '15px', borderBottom: collapsedSections.seo ? 'none' : '1px dashed var(--border-color)' }}>
                        <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <FontAwesomeIcon icon={faSearch} style={{ color: 'var(--primary-color)' }} /> تحسين محركات البحث (SEO)
                        </h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                            {!collapsedSections.seo && <button type="button" onClick={(e) => { e.stopPropagation(); analyzeSEO(); }} className="action-button" style={{ backgroundColor: '#9b59b6', color: 'white', padding: '8px 15px', margin: 0 }}><FontAwesomeIcon icon={faMagic} /> تحليل السيو</button>}
                            <FontAwesomeIcon icon={collapsedSections.seo ? faChevronDown : faChevronUp} style={{ color: 'var(--text-secondary)' }} />
                        </div>
                    </div>
                    {!collapsedSections.seo && (
                    <div style={{ animation: 'fadeInUp 0.3s ease-out' }}>

                    {seoAnalysis && (
                        <div className="seo-analysis-results" style={{ marginBottom: '15px', padding: '12px', backgroundColor: 'var(--bg-body)', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <h4 style={{ marginTop: 0, marginBottom: '10px', fontSize: '1rem' }}>نتائج التحليل:</h4>
                            <ul style={{ margin: 0, paddingRight: '20px', fontSize: '0.9rem', listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {seoAnalysis.map((tip, idx) => (
                                    <li key={idx} style={{ color: tip.type === 'error' ? '#e74c3c' : tip.type === 'warning' ? '#f39c12' : '#27ae60' }}>{tip.msg}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="form-group" style={{ marginBottom: '20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label style={{ marginBottom: 0, fontWeight: 'bold' }}>عنوان SEO (Meta Title) {activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}</label>
                            <span style={{ fontSize: '0.85rem', padding: '2px 8px', borderRadius: '12px', backgroundColor: (formData[activeLang === 'ar' ? 'seo_title' : `seo_title_${activeLang}`] || '').length > 60 ? '#fee2e2' : 'var(--hover-bg)', color: (formData[activeLang === 'ar' ? 'seo_title' : `seo_title_${activeLang}`] || '').length > 60 ? '#e74c3c' : '#666' }}>
                                {60 - (formData[activeLang === 'ar' ? 'seo_title' : `seo_title_${activeLang}`] || '').length} حرف متبقي
                            </span>
                        </div>
                        {activeLang === 'ar' && <FastInput type="text" name="seo_title" value={formData.seo_title} onChange={handleChange} placeholder="عنوان يظهر في نتائج البحث" style={{ fontSize: '0.95rem', padding: '10px 12px' }} />}
                        {activeLang === 'en' && <FastInput type="text" name="seo_title_en" value={formData.seo_title_en} onChange={handleChange} placeholder="Title in search results" dir="ltr" style={{ fontSize: '0.95rem', padding: '10px 12px' }} />}
                        {activeLang === 'ku' && <FastInput type="text" name="seo_title_ku" value={formData.seo_title_ku} onChange={handleChange} placeholder="عنوان يظهر في نتائج البحث" style={{ fontSize: '0.95rem', padding: '10px 12px' }} />}
                    </div>

                    <div className="form-group" style={{ marginBottom: '20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label style={{ marginBottom: 0, fontWeight: 'bold' }}>وصف SEO (Meta Description) {activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}</label>
                            <span style={{ fontSize: '0.85rem', padding: '2px 8px', borderRadius: '12px', backgroundColor: (formData[activeLang === 'ar' ? 'seo_description' : `seo_description_${activeLang}`] || '').length > 160 ? '#fee2e2' : 'var(--hover-bg)', color: (formData[activeLang === 'ar' ? 'seo_description' : `seo_description_${activeLang}`] || '').length > 160 ? '#e74c3c' : '#666' }}>
                                {160 - (formData[activeLang === 'ar' ? 'seo_description' : `seo_description_${activeLang}`] || '').length} حرف متبقي
                            </span>
                        </div>
                        {activeLang === 'ar' && <FastInput as="textarea" name="seo_description" value={formData.seo_description} onChange={handleChange} placeholder="وصف مختصر يظهر في جوجل" style={{ minHeight: '80px', fontSize: '0.95rem', padding: '10px 12px' }} />}
                        {activeLang === 'en' && <FastInput as="textarea" name="seo_description_en" value={formData.seo_description_en} onChange={handleChange} placeholder="Short description for Google" dir="ltr" style={{ minHeight: '80px', fontSize: '0.95rem', padding: '10px 12px' }} />}
                        {activeLang === 'ku' && <FastInput as="textarea" name="seo_description_ku" value={formData.seo_description_ku} onChange={handleChange} placeholder="وصف مختصر يظهر في جوجل" style={{ minHeight: '80px', fontSize: '0.95rem', padding: '10px 12px' }} />}
                    </div>
                    
                    {/* معاينة جوجل */}
                    <div style={{ backgroundColor: '#f8f9fa', padding: '20px', borderRadius: '12px', border: '1px solid #e9ecef' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.05rem', fontWeight: 'bold', marginBottom: '15px', color: '#4a5568' }}><FontAwesomeIcon icon={faGlobe} style={{ color: '#4285f4' }} /> معاينة في جوجل</label>
                        <div className="seo-preview-card" style={{ margin: 0, padding: '20px', backgroundColor: '#fff', borderRadius: '10px', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
                            <div className="seo-preview-url" style={{ color: '#202124', fontSize: '14px', marginBottom: '5px' }}><span style={{ backgroundColor: '#f1f3f4', padding: '2px 6px', borderRadius: '10px' }}>https://kida-iq.app</span> <span style={{ color: '#5f6368' }}>› product › {formData.slug || 'slug'}</span></div>
                            <div className="seo-preview-title" style={{ color: '#1a0dab', fontSize: '20px', marginBottom: '5px' }}>{formData[activeLang === 'ar' ? 'seo_title' : `seo_title_${activeLang}`] || formData[activeLang === 'ar' ? 'name' : `name_${activeLang}`] || 'عنوان المنتج'}</div>
                            <div className="seo-preview-desc" style={{ color: '#4d5156', fontSize: '14px' }}>{formData[activeLang === 'ar' ? 'seo_description' : `seo_description_${activeLang}`] || 'وصف المنتج يظهر هنا...'}</div>
                        </div>
                    </div>
                    </div>
                    )}
                </div>
                )}

                {/* الشريط العائم للحفظ */}
                <div style={{ position: 'fixed', bottom: '30px', left: '30px', zIndex: 1000, width: 'auto' }}>
                    <button type="submit" className="checkout-btn" disabled={loading || isSlugTaken} style={{ margin: 0, padding: '14px 45px', borderRadius: '50px', fontSize: '1.1rem', width: 'auto', boxShadow: '0 8px 25px rgba(39,174,96,.35)' }}>
                        {loading ? 'جاري الحفظ...' : (id ? 'تحديث ✅' : 'حفظ ✅')}
                    </button>
                </div>
            </form>

            {/* نافذة دليل المقاسات المنبثقة (Modal) */}
            <KidaModal
                isOpen={isSizeChartModalOpen}
                onClose={() => setIsSizeChartModalOpen(false)}
                title="دليل المقاسات"
                maxWidth="600px"
            >
                        <p style={{ fontSize: '0.85rem', color: '#666', marginBottom: '15px' }}>يمكنك تعديل الجدول أو إضافة مقاسات جديدة لتظهر للزبون عند طلب هذا المنتج.</p>

                        {sizeChartRows.length > 0 ? (
                            <div style={{ width: '100%', overflowX: 'hidden' }}>
                                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 8px', marginBottom: '20px' }}>
                                    <thead>
                                        <tr>
                                            <th style={{ width: '25px' }}></th>
                                            <th style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', textAlign: 'right', paddingBottom: '5px' }}>المقاس</th>
                                            <th style={{ width: '55px', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', paddingBottom: '5px' }}>الصدر<br/>(سم)</th>
                                            <th style={{ width: '55px', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', paddingBottom: '5px' }}>الخصر<br/>(سم)</th>
                                            <th style={{ width: '55px', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', paddingBottom: '5px' }}>الطول<br/>(سم)</th>
                                            <th style={{ width: '75px', fontSize: '0.85rem', color: 'var(--text-secondary)', textAlign: 'center', paddingBottom: '5px' }}>إجراءات</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sizeChartRows.map((row, index) => (
                                            <tr 
                                                key={index}
                                                draggable
                                                onDragStart={(e) => handleSizeChartDragStart(e, index)}
                                                onDragEnter={(e) => handleSizeChartDragEnter(e, index)}
                                                onDragOver={(e) => e.preventDefault()}
                                                onDragEnd={handleSizeChartDragEnd}
                                                style={{
                                                    cursor: 'grab',
                                                    backgroundColor: draggingSizeChartIndex === index ? 'var(--hover-bg)' : 'var(--bg-body)',
                                                    boxShadow: dragOverSizeChartIndex === index && draggingSizeChartIndex !== index ? 'inset 0 2px 0 var(--primary-color)' : '0 2px 4px rgba(0,0,0,0.02)',
                                                transition: 'all 0.2s ease',
                                                    opacity: row.is_hidden ? 0.5 : 1,
                                                    borderRadius: '8px'
                                                }}
                                            >
                                                <td style={{ padding: '10px 5px', textAlign: 'center', color: 'var(--text-secondary)', cursor: 'grab', borderRadius: '0 8px 8px 0' }} title="اسحب للترتيب">
                                                    <FontAwesomeIcon icon={faGripLines} />
                                                </td>
                                                <td style={{ padding: '10px 5px' }}><FastInput type="text" value={row.size} onChange={(e) => handleSizeChartChange(index, 'size', e.target.value)} placeholder="مثال: 2-3 سنوات" style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%', borderRadius: '6px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)' }} /></td>
                                                <td style={{ padding: '10px 2px' }}><FastInput type="text" maxLength="3" value={row.chest} onChange={(e) => handleSizeChartChange(index, 'chest', e.target.value.replace(/[^0-9]/g, ''))} placeholder="-" style={{ padding: '8px 2px', fontSize: '0.9rem', textAlign: 'center', width: '55px', borderRadius: '6px', border: '1px solid var(--border-color)', margin: '0 auto', display: 'block', backgroundColor: 'var(--bg-card)', fontWeight: 'bold' }} /></td>
                                                <td style={{ padding: '10px 2px' }}><FastInput type="text" maxLength="3" value={row.waist || ''} onChange={(e) => handleSizeChartChange(index, 'waist', e.target.value.replace(/[^0-9]/g, ''))} placeholder="-" style={{ padding: '8px 2px', fontSize: '0.9rem', textAlign: 'center', width: '55px', borderRadius: '6px', border: '1px solid var(--border-color)', margin: '0 auto', display: 'block', backgroundColor: 'var(--bg-card)', fontWeight: 'bold' }} /></td>
                                                <td style={{ padding: '10px 2px' }}><FastInput type="text" maxLength="3" value={row.length} onChange={(e) => handleSizeChartChange(index, 'length', e.target.value.replace(/[^0-9]/g, ''))} placeholder="-" style={{ padding: '8px 2px', fontSize: '0.9rem', textAlign: 'center', width: '55px', borderRadius: '6px', border: '1px solid var(--border-color)', margin: '0 auto', display: 'block', backgroundColor: 'var(--bg-card)', fontWeight: 'bold' }} /></td>
                                                <td style={{ padding: '10px 5px', textAlign: 'center', borderRadius: '8px 0 0 8px' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'center', gap: '6px' }}>
                                                        <button type="button" onClick={() => toggleSizeChartRowVisibility(index)} className={`action-btn-icon ${row.is_hidden ? 'read' : 'view'}`} style={{ width: '30px', height: '30px', fontSize: '0.85rem', margin: 0, borderRadius: '6px' }} title={row.is_hidden ? "إظهار المقاس للزبائن" : "إخفاء المقاس مؤقتاً"}>
                                                            <FontAwesomeIcon icon={row.is_hidden ? faEyeSlash : faEye} />
                                                        </button>
                                                        <button type="button" onClick={() => removeSizeChartRow(index)} className="action-btn-icon delete" style={{ width: '30px', height: '30px', fontSize: '0.85rem', margin: 0, borderRadius: '6px' }} title="حذف نهائي">
                                                            <FontAwesomeIcon icon={faTimes} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p style={{ fontSize: '0.9rem', color: '#666', textAlign: 'center', padding: '20px' }}>لم يتم إضافة أي مقاسات.</p>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px', borderTop: '1px dashed var(--border-color)', paddingTop: '15px' }}>
                            <button type="button" onClick={addSizeChartRow} className="action-button" style={{ backgroundColor: 'transparent', color: 'var(--primary-color)', border: '2px dashed var(--primary-color)', padding: '10px 20px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, boxShadow: 'none' }}>
                                <FontAwesomeIcon icon={faPlus} /> إضافة مقاس جديد
                            </button>
                            <button type="button" onClick={() => setIsSizeChartModalOpen(false)} className="submit-button" style={{ width: 'auto', padding: '10px 25px', margin: 0 }}>
                                تم / إغلاق
                            </button>
                        </div>
            </KidaModal>

            {/* نافذة معرض الصور المنبثقة لاختيار الصور القديمة */}
            <KidaModal
                isOpen={isGalleryModalOpen}
                onClose={() => setIsGalleryModalOpen(false)}
                title="اختر صوراً من المعرض"
                icon={faImages}
                maxWidth="800px"
            >
                        
                        {loadingGallery ? (
                            <div style={{ textAlign: 'center', padding: '40px' }}>
                                <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{color: 'var(--primary-color)'}}/>
                                <p style={{marginTop: '10px', color: '#666'}}>جاري تحميل الصور...</p>
                            </div>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '15px' }}>
                                {serverGalleryImages.map(img => {
                                    const isSelected = galleryItems.some(item => item.url === img.url);
                                    return (
                                        <div 
                                            key={img.key} 
                                            onClick={() => handleSelectFromGallery(img.url)}
                                            style={{ cursor: 'pointer', borderRadius: '8px', overflow: 'hidden', border: isSelected ? '3px solid var(--primary-color)' : '1px solid var(--border-color)', opacity: isSelected ? 0.6 : 1, position: 'relative', paddingTop: '100%', transition: 'all 0.2s ease' }}
                                        >
                                        <img src={sanitizeUrl(img.url)} alt={img.key} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                            {isSelected && (
                                                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: 'var(--primary-color)', fontSize: '2rem', backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <FontAwesomeIcon icon={faCheck} />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
            </KidaModal>
        </div>
    );
};

export default AddProduct;
