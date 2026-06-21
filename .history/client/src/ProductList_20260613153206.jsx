import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import './App.css';
import { useCart } from './context/CartContext.jsx';
import { useWishlist } from './context/WishlistContext.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilter, faTimes, faFire, faChevronRight, faChevronLeft, faStar, faTags, faBoxOpen, faThLarge, faList, faPercent, faSpinner, faEye, faBan, faShoppingBag } from '@fortawesome/free-solid-svg-icons';
import ProductSkeleton from './ProductSkeleton.jsx';
import { toast } from 'react-toastify';
import useProducts from './hooks/useProducts.js';
import { getLocalizedField as helperGetLocalizedField } from './helpers.js';
import ProductCard from './components/ProductCard.jsx';
import ProductFilters from './components/ProductFilters.jsx';
import { useSettingsQuery, useCategoriesQuery } from './hooks/useGlobalData.js';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { LazyMotion, m, AnimatePresence, domAnimation } from 'framer-motion';
import KidaModal from './components/KidaModal.jsx';
import DOMPurify from 'dompurify';

// دالة لتوليد معرف فريد للحدث (لإلغاء التكرار مع CAPI)

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // إزالة النطاق القديم لضمان عمل الصور من الخادم الحالي
    let cleanUrl = url.replace('https://kidapro-backend.krar-allateef.workers.dev', '');
    // السماح فقط بالروابط الآمنة (http, https, مسار نسبي، blob، و data:image)
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(cleanUrl) ? cleanUrl : '#';
};

// دالة لتأمين المسارات لمنع هجمات Open Redirect
const getSafePath = (path) => {
    if (path && path.startsWith('/') && !path.startsWith('//')) {
        return path;
    }
    return '/';
};

// دالة لتحويل العمر/المقاس العربي إلى Slug إنجليزي نظيف لمحركات البحث
const generateSizeSlug = (size) => {
    if (!size) return '';
    let slug = size.toString().trim().toLowerCase();
    const map = {
        'حديث الولادة': 'newborn',
        'سنتين': '2-years',
        'شهرين': '2-months',
        'سنوات': 'years',
        'سنة': 'years',
        'شهور': 'months',
        'أشهر': 'months',
        'شهر': 'months'
    };
    for (const [ar, en] of Object.entries(map)) {
        slug = slug.replace(new RegExp(ar, 'g'), `-${en}-`);
    }
    return slug.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
};

// دالة لتحويل اللون العربي إلى Slug إنجليزي نظيف لمحركات البحث
const generateColorSlug = (color) => {
    if (!color) return '';
    let slug = color.toString().trim().toLowerCase();
    const map = {
        'أحمر': 'red',
        'احمر': 'red',
        'أزرق': 'blue',
        'ازرق': 'blue',
        'أخضر': 'green',
        'اخضر': 'green',
        'أصفر': 'yellow',
        'اصفر': 'yellow',
        'أسود': 'black',
        'اسود': 'black',
        'أبيض': 'white',
        'ابيض': 'white',
        'وردي': 'pink',
        'زهري': 'pink',
        'بنفسجي': 'purple',
        'برتقالي': 'orange',
        'بني': 'brown',
        'رصاصي': 'grey',
        'رمادي': 'grey',
        'ذهبي': 'gold',
        'فضي': 'silver',
        'بيجي': 'beige',
        'بيج': 'beige',
        'كحلي': 'navy',
        'نيلي': 'navy',
        'ماروني': 'maroon',
        'خردلي': 'mustard',
        'زيتوني': 'olive',
        'مشمشي': 'apricot',
        'فيروزي': 'turquoise',
        'تركوازي': 'turquoise'
    };
    for (const [ar, en] of Object.entries(map)) {
        slug = slug.replace(new RegExp(ar, 'g'), `-${en}-`);
    }
    return slug.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
};

function ProductList({ categories: propCategories = [], showArchived = false }) {
  const { categoryName } = useParams();
  const { t, i18n } = useTranslation();
  const { products, loading, error, minMaxPrice } = useProducts(showArchived);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [categories, setCategories] = useState(propCategories);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedSize, setSelectedSize] = useState(null);
  const [priceRange, setPriceRange] = useState([0, 10000000]);
  const [appliedPriceRange, setAppliedPriceRange] = useState([0, 10000000]);
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [activeImage, setActiveImage] = useState({});
  const [isFiltersOpen, setIsFiltersOpen] = useState(window.innerWidth > 900);
  const [addedProductId, setAddedProductId] = useState(null);
  const [isResetting, setIsResetting] = useState(false);
  const [slides, setSlides] = useState([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [hasInitializedStockFilter, setHasInitializedStockFilter] = useState(false);
  const [isSliderPaused, setIsSliderPaused] = useState(false); // حالة لإيقاف السلايدر عند وضع الماوس
  const [displayCount, setDisplayCount] = useState(12); // حالة للتمرير اللانهائي
  const [isFetchingMore, setIsFetchingMore] = useState(false); // حالة لظهور السكيليتون أثناء التمرير
  const [isFiltering, setIsFiltering] = useState(false); // حالة لظهور السكيليتون عند تغيير الفلاتر
  const [showPopupAd, setShowPopupAd] = useState(false);
  const loaderRef = useRef(null); // عنصر المراقبة لجلب المزيد
  const isFetchingMoreRef = useRef(false); // مرجع لضمان عدم تكرار الاستدعاء في نفس اللحظة
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewActiveImage, setQuickViewActiveImage] = useState('');
  const [quickViewAttributes, setQuickViewAttributes] = useState({});

  // جلب جميع صور المنتج للنظرة السريعة (لتمكين السحب)
  const allQuickViewImages = useMemo(() => {
      if (!quickViewProduct) return [];
      const imgs = new Set();
      
      const addImg = (img) => {
          if (!img) return;
          if (typeof img === 'string') {
              if (img !== '[null]' && img.trim() !== '') imgs.add(img.trim());
          } else if (typeof img === 'object') {
              if (img.image_url) imgs.add(img.image_url.trim());
              else if (img.url) imgs.add(img.url.trim());
              else if (img.image) imgs.add(img.image.trim());
              else if (img.src) imgs.add(img.src.trim());
          }
      };

      const processImagesField = (source) => {
          if (!source) return;
          if (Array.isArray(source)) {
              source.forEach(addImg);
          } else if (typeof source === 'string') {
              try {
                  const parsed = JSON.parse(source);
                  if (Array.isArray(parsed)) parsed.forEach(addImg);
                  else addImg(source);
              } catch(e) {
                  source.split(',').forEach(addImg);
              }
          } else {
              addImg(source);
          }
      };

      addImg(quickViewProduct?.image_url);
      processImagesField(quickViewProduct?.images);
      processImagesField(quickViewProduct?.gallery);

      if (Array.isArray(quickViewProduct?.variants)) {
          quickViewProduct.variants.forEach(v => {
              addImg(v.image_url);
              processImagesField(v.images);
              processImagesField(v.gallery);
          });
      }
      return Array.from(imgs);
  }, [quickViewProduct]);

  // إعدادات السحب لصور النظرة السريعة (Swipe to change image)
  const qvTouchStartX = useRef(null);
  const qvTouchEndX = useRef(null);
  const handleQvTouchStart = useCallback((e) => { qvTouchEndX.current = null; qvTouchStartX.current = e.targetTouches[0].clientX; }, []);
  const handleQvTouchMove = useCallback((e) => { qvTouchEndX.current = e.targetTouches[0].clientX; }, []);
  const handleQvTouchEnd = useCallback(() => {
      if (!qvTouchStartX.current || !qvTouchEndX.current || allQuickViewImages.length <= 1) return;
      const distance = qvTouchStartX.current - qvTouchEndX.current;
      const currentIndex = allQuickViewImages.indexOf(quickViewActiveImage) !== -1 ? allQuickViewImages.indexOf(quickViewActiveImage) : 0;
      if (distance > 40) { setQuickViewActiveImage(allQuickViewImages[(currentIndex + 1) % allQuickViewImages.length]); } 
      else if (distance < -40) { setQuickViewActiveImage(allQuickViewImages[(currentIndex - 1 + allQuickViewImages.length) % allQuickViewImages.length]); }
      qvTouchStartX.current = null; qvTouchEndX.current = null;
  }, [allQuickViewImages, quickViewActiveImage]);

  // حالة اختيار نمط العرض (شبكي أو قائمة) للموبايل وحفظ التفضيل
  const [layoutMode, setLayoutMode] = useState(() => {
      return localStorage.getItem('mobileLayoutMode') || 'grid';
  });

  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const urlSearchTerm = searchParams.get('search') || '';
  const urlSortOrder = searchParams.get('sort') || '';
  const urlBrand = searchParams.get('brand') || null;
  const urlColor = searchParams.get('color') || null;
  const urlSize = searchParams.get('size') || null;

  const { data: settingsData, isSuccess: isSettingsSuccess } = useSettingsQuery();
  const { data: categoriesData, isSuccess: isCategoriesSuccess } = useCategoriesQuery();

  // دالة ذكية لاختيار الحقل المناسب للغة الحالية
  const activeLang = (i18n.language || 'ar').split('-')[0];
  const getLocalizedField = (obj, field) => helperGetLocalizedField(obj, field, activeLang);

  const hasActiveFilters = 
      (searchTerm && searchTerm !== '') ||
      selectedColor !== null ||
      selectedSize !== null ||
      selectedBrand !== null ||
      hideOutOfStock === true ||
      (sortOrder && sortOrder !== '') ||
        (priceRange && minMaxPrice && (priceRange[0] !== minMaxPrice[0] || priceRange[1] !== minMaxPrice[1]));
  const isHomePage = !categoryName && !searchTerm && !selectedBrand && !selectedColor && !selectedSize;

  // تفعيل خيار إخفاء المنتجات النافذة تلقائياً بناءً على إعدادات المتجر
  useEffect(() => {
      if (isSettingsSuccess && settingsData && !hasInitializedStockFilter) {
          if (settingsData.auto_hide_out_of_stock === 'true') {
              setHideOutOfStock(true);
          }
          setHasInitializedStockFilter(true);
      }
  }, [isSettingsSuccess, settingsData, hasInitializedStockFilter]);

  // إظهار إعلان النافذة المنبثقة في الصفحة الرئيسية
  useEffect(() => {
      if (isSettingsSuccess && settingsData && isHomePage) {
          if (settingsData.popup_ad_active === 'true' && settingsData.popup_ad_image) {
              const hasSeenPopup = sessionStorage.getItem('hasSeenPopupAd');
              if (!hasSeenPopup) {
                  const timer = setTimeout(() => setShowPopupAd(true), 1500);
                  return () => clearTimeout(timer);
              }
          }
      }
  }, [isSettingsSuccess, settingsData, isHomePage]);

  const closePopupAd = () => {
      setShowPopupAd(false);
      sessionStorage.setItem('hasSeenPopupAd', 'true');
  };

  useEffect(() => {
      setSearchTerm(urlSearchTerm);
      setSortOrder(urlSortOrder);
      setSelectedBrand(urlBrand);
  }, [urlSearchTerm, urlSortOrder, urlBrand]);

  // جلب إعدادات السلايدر
  useEffect(() => {
      if (isSettingsSuccess && settingsData && settingsData.home_slider) {
          try {
              setSlides(JSON.parse(settingsData.home_slider).filter(s => s.image_url));
          } catch (err) {}
      }
  }, [isSettingsSuccess, settingsData]);

  // تشغيل السلايدر تلقائياً
  useEffect(() => {
      if (slides.length <= 1 || isSliderPaused) return; // توقف عن العمل إذا كان الماوس فوق السلايدر
      const timer = setInterval(() => {
          setCurrentSlide(prev => (prev + 1) % slides.length);
      }, 5000);
      return () => clearInterval(timer);
  }, [slides.length, currentSlide, isSliderPaused]);

  const toggleLayoutMode = () => {
      const newMode = layoutMode === 'grid' ? 'list' : 'grid';
      setLayoutMode(newMode);
      localStorage.setItem('mobileLayoutMode', newMode);
  };

  const nextSlide = () => setCurrentSlide(prev => (prev + 1) % slides.length);
  const prevSlide = () => setCurrentSlide(prev => (prev - 1 + slides.length) % slides.length);

  // إعدادات السحب والإفلات باللمس للسلايدر
  const touchStartX = useRef(null);
  const touchEndX = useRef(null);

  const handleTouchStart = (e) => {
      touchEndX.current = null;
      touchStartX.current = e.targetTouches[0].clientX;
      setIsSliderPaused(true); // إيقاف الحركة التلقائية مؤقتاً بمجرد وضع الإصبع
  };

  const handleTouchMove = (e) => {
      touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
      setIsSliderPaused(false); // إعادة تشغيل الحركة التلقائية بمجرد رفع الإصبع
      if (!touchStartX.current || !touchEndX.current) return;
      const distance = touchStartX.current - touchEndX.current;
      if (distance < -40) nextSlide(); // السحب لليمين يعرض التالي (تقليل الرقم لسرعة الاستجابة)
      if (distance > 40) prevSlide();  // السحب لليسار يعرض السابق
  };

  const updateURLParam = (key, value) => {
      const newParams = new URLSearchParams(location.search);
      if (value) newParams.set(key, value);
      else newParams.delete(key);
      navigate(`${getSafePath(location.pathname)}?${newParams.toString()}`, { replace: true });
  };

  const updateSearch = (term) => {
      setSearchTerm(term);
      updateURLParam('search', term);
  };

  const updateSortOrder = (sort) => { setSortOrder(sort); updateURLParam('sort', sort); };
  const updateBrand = (brand) => { setSelectedBrand(brand); updateURLParam('brand', brand); };
  const updateColor = (color) => { setSelectedColor(color); updateURLParam('color', color ? generateColorSlug(color) : null); };
  const updateSize = (size) => { setSelectedSize(size); updateURLParam('size', size ? generateSizeSlug(size) : null); };

  // تأخير استجابة فلتر السعر (Debounce)
  useEffect(() => {
    const handler = setTimeout(() => {
      setAppliedPriceRange(priceRange);
    }, 500);
    return () => clearTimeout(handler);
  }, [priceRange]);

  // إعادة تعيين العداد عند تغيير أي فلتر
  useEffect(() => {
    setDisplayCount(12);
  }, [searchTerm, sortOrder, selectedCategory, selectedBrand, selectedColor, selectedSize, appliedPriceRange, hideOutOfStock]);

  const resetFilters = () => {
    setSearchTerm('');
    navigate(getSafePath(location.pathname)); // مسح الرابط من كلمة البحث
    setSortOrder('');
    setSelectedCategory(null);
    setSelectedBrand(null);
    setSelectedColor(null);
    setSelectedSize(null);
    
    const defaultRange = (minMaxPrice && (minMaxPrice[0] !== 0 || minMaxPrice[1] !== 10000)) ? minMaxPrice : [0, 10000000];
    setPriceRange(defaultRange);
    setAppliedPriceRange(defaultRange);
    setHideOutOfStock(false);
    setIsResetting(true);
    setTimeout(() => setIsResetting(false), 500);
  };

  // تأثير لمراقبة تغييرات الفلاتر وتشغيل السكيليتون مؤقتاً لمحاكاة التحميل
  useEffect(() => {
      if (loading || products.length === 0) return; // تجاهل أثناء التحميل الأساسي الأول
      setIsFiltering(true);
      const timer = setTimeout(() => {
          setIsFiltering(false);
      }, 400); // مدة ظهور السكيليتون (400 مللي ثانية = أقل من نصف ثانية)
      return () => clearTimeout(timer);
  }, [selectedCategory, selectedBrand, selectedColor, selectedSize, appliedPriceRange, sortOrder, searchTerm, hideOutOfStock]);

  const showNotification = useCallback((message) => {
    toast.success(message);
  }, []);

  useEffect(() => {
    if (minMaxPrice && minMaxPrice.length === 2 && (minMaxPrice[0] !== 0 || minMaxPrice[1] !== 10000000)) {
        setPriceRange([...minMaxPrice]);
        setAppliedPriceRange([...minMaxPrice]);
    }
  }, [minMaxPrice]);

  useEffect(() => {
    if (categoryName) {
      const decodedName = decodeURIComponent(categoryName);
      if (categories && categories.length > 0) {
        const matchedCategory = categories.find(c => c.slug === decodedName || c.name === decodedName);
        setSelectedCategory(matchedCategory ? matchedCategory.name : decodedName);
      } else {
        setSelectedCategory(decodedName);
      }
    } else {
      setSelectedCategory(null);
    }
  }, [categoryName, categories]);

  useEffect(() => {
    if (propCategories && propCategories.length > 0) {
      setCategories(propCategories);
    }
  }, [propCategories]);

  useEffect(() => {
      if (isCategoriesSuccess && categoriesData) {
          setCategories(categoriesData);
      }
  }, [isCategoriesSuccess, categoriesData]);

  const getProductPrice = (product) => {
    if (product.variants && product.variants.length > 0) {
      return Math.min(...product.variants.map(v => {
          return (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price;
      }));
    }
    return Infinity;
  };

  const uniqueColors = useMemo(() => Array.isArray(products) ? [...new Map(products.flatMap(p =>
    Array.isArray(p.variants) ? p.variants.flatMap(v =>
      Array.isArray(v.attributes) ? v.attributes.filter(a => a.property_type === 'color').map(a => [a.value, a]) : []
    ) : []
  )).values()] : [], [products]);

  const uniqueSizes = useMemo(() => Array.isArray(products) ? [...new Map(products.flatMap(p =>
    Array.isArray(p.variants) ? p.variants.flatMap(v =>
      Array.isArray(v.attributes) ? v.attributes.filter(a => a.property_name === 'المقاس' || a.property_name === 'العمر').map(a => [a.value, a]) : []
    ) : []
  )).values()].sort((a, b) => String(a.value).localeCompare(String(b.value))) : [], [products]);

  // مطابقة الـ Slug الإنجليزي الموجود في الرابط مع القيمة العربية الأصلية (عند فتح الرابط مباشرة)
  useEffect(() => {
      if (urlSize && uniqueSizes.length > 0) {
          if (!selectedSize || generateSizeSlug(selectedSize) !== urlSize) {
              const matchedSize = uniqueSizes.find(s => generateSizeSlug(s) === urlSize);
              if (matchedSize) {
                  setSelectedSize(matchedSize);
              }
          }
      } else if (!urlSize && selectedSize !== null) {
          setSelectedSize(null);
      }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSize, products]);

  // مطابقة الـ Slug الإنجليزي الموجود في الرابط مع القيمة العربية الأصلية للون (عند فتح الرابط مباشرة)
  useEffect(() => {
      if (urlColor && uniqueColors.length > 0) {
          if (!selectedColor || generateColorSlug(selectedColor) !== urlColor) {
              const matchedColor = uniqueColors.find(c => generateColorSlug(c.value) === urlColor);
              if (matchedColor) {
                  setSelectedColor(matchedColor.value);
              }
          }
      } else if (!urlColor && selectedColor !== null) {
          setSelectedColor(null);
      }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlColor, products]);

  const getFilterCount = (type, value) => {
    if (!Array.isArray(products)) return 0;
    return products.filter(product => {
      const totalStock = product.variants ? product.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
      const hasLastPiece = product.variants ? product.variants.some(v => parseInt(v.stock_quantity) === 1) : false;
      let matchCat = selectedCategory ? (Array.isArray(product.category) ? product.category.includes(selectedCategory) : (product.category && typeof product.category === 'string' ? product.category.includes(selectedCategory) : product.category === selectedCategory)) : true;
      
      // التعديل الاحترافي: إدراج المنتج تلقائياً في القسم إذا كانت كميته 1
      if (selectedCategory && (selectedCategory.trim() === 'قطع اخيرة' || selectedCategory.trim() === 'قطع أخيرة' || selectedCategory.includes('قطع اخير')) && hasLastPiece) {
          matchCat = true;
      }

      const matchBrand = selectedBrand ? product.brand === selectedBrand : true;
      const searchName = getLocalizedField(product, 'name');
      const searchDesc = getLocalizedField(product, 'description');
      const matchSearch = searchName.toLowerCase().includes(searchTerm.toLowerCase()) || searchDesc.toLowerCase().includes(searchTerm.toLowerCase());
      const minP = appliedPriceRange[0] === '' || isNaN(appliedPriceRange[0]) ? 0 : Number(appliedPriceRange[0]);
      const maxP = appliedPriceRange[1] === '' || isNaN(appliedPriceRange[1]) ? Infinity : Number(appliedPriceRange[1]);
      const matchPrice = getProductPrice(product) >= minP && getProductPrice(product) <= maxP;
      
      let matchVariant = true;
      const testColor = type === 'color' ? value : selectedColor;
      const testSize = type === 'size' ? value : selectedSize;

      if (testColor || testSize || hideOutOfStock) {
          matchVariant = Array.isArray(product.variants) && product.variants.some(v => {
              let vMatchColor = testColor ? Array.isArray(v.attributes) && v.attributes.some(a => a.property_type === 'color' && a.value === testColor) : true;
              let vMatchSize = testSize ? Array.isArray(v.attributes) && v.attributes.some(a => (a.property_name === 'المقاس' || a.property_name === 'العمر') && a.value === testSize) : true;
              
              // التعديل الاحترافي الأول: إجبار الفلتر على إخفاء المتغير إذا كانت كميته صفر
              let vMatchStock = parseInt(v.stock_quantity) > 0;

              return vMatchColor && vMatchSize && vMatchStock;
          });
      }

      return matchCat && matchBrand && matchSearch && matchPrice && matchVariant;
    }).length;
  };

  const filteredProducts = useMemo(() => {
      return Array.isArray(products) ? products.filter(product => {
    const totalStock = product.variants ? product.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
    const hasLastPiece = product.variants ? product.variants.some(v => parseInt(v.stock_quantity) === 1) : false;
    let matchCat = selectedCategory ? (Array.isArray(product.category) ? product.category.includes(selectedCategory) : (product.category && typeof product.category === 'string' ? product.category.includes(selectedCategory) : product.category === selectedCategory)) : true;
    
    // التعديل الاحترافي: إدراج المنتج تلقائياً في القسم إذا كانت كميته 1
    if (selectedCategory && (selectedCategory.trim() === 'قطع اخيرة' || selectedCategory.trim() === 'قطع أخيرة' || selectedCategory.includes('قطع اخير')) && hasLastPiece) {
        matchCat = true;
    }

    const matchBrand = selectedBrand ? product.brand === selectedBrand : true;
    const searchName = getLocalizedField(product, 'name');
    const searchDesc = getLocalizedField(product, 'description');
    const matchSearch = searchName.toLowerCase().includes(searchTerm.toLowerCase()) || searchDesc.toLowerCase().includes(searchTerm.toLowerCase());
    const minP = appliedPriceRange[0] === '' || isNaN(appliedPriceRange[0]) ? 0 : Number(appliedPriceRange[0]);
    const maxP = appliedPriceRange[1] === '' || isNaN(appliedPriceRange[1]) ? Infinity : Number(appliedPriceRange[1]);
    const matchPrice = getProductPrice(product) >= minP && getProductPrice(product) <= maxP;

    let matchVariant = true;
    if (selectedColor || selectedSize || hideOutOfStock) {
        matchVariant = Array.isArray(product.variants) && product.variants.some(v => {
            let vMatchColor = selectedColor ? Array.isArray(v.attributes) && v.attributes.some(a => a.property_type === 'color' && a.value === selectedColor) : true;
            let vMatchSize = selectedSize ? Array.isArray(v.attributes) && v.attributes.some(a => (a.property_name === 'المقاس' || a.property_name === 'العمر') && a.value === selectedSize) : true;
            
            // التعديل الاحترافي الثاني: استبعاد المنتجات فوراً إذا كان المقاس/اللون المختار نافذ الكمية
            let vMatchStock = parseInt(v.stock_quantity) > 0;

            return vMatchColor && vMatchSize && vMatchStock;
        });
    }

    return matchCat && matchBrand && matchSearch && matchPrice && matchVariant;
  }).map(product => {
      // التعديل الذكي: تغيير الصورة الرئيسية للمنتج لتطابق اللون الذي فلتر به الزبون
      if (selectedColor) {
          const matchingVariantWithImage = product.variants?.find(v => 
              v.image_url && v.image_url.trim() !== '' && v.attributes?.some(a => 
                  (a.property_type === 'color' || a.property_name === 'اللون') && a.value === selectedColor
              )
          );
          if (matchingVariantWithImage) {
            return { ...product, image_url: matchingVariantWithImage.image_url, name: getLocalizedField(product, 'name') || product.name, description: getLocalizedField(product, 'description') || product.description };
          }
      }
    return { ...product, name: getLocalizedField(product, 'name') || product.name, description: getLocalizedField(product, 'description') || product.description };
  }).sort((a, b) => {
    const stockA = a.variants ? a.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;
    const stockB = b.variants ? b.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0) : 0;

    // 1. إرسال المنتجات التي نفدت كميتها إلى النهاية دائماً
    if (stockA === 0 && stockB > 0) return 1;
    if (stockB === 0 && stockA > 0) return -1;

    // 2. الأولوية للمنتجات المثبتة (المميزة)
    const isPinnedA = a.settings?.is_pinned ? 1 : 0;
    const isPinnedB = b.settings?.is_pinned ? 1 : 0;
    
    if (isPinnedA !== isPinnedB) {
        return isPinnedB - isPinnedA; // المثبت (1) يظهر قبل غير المثبت (0)
    }

    if (!sortOrder) {
        // ترتيب تلقائي: عرض المنتجات المتوفرة بكثرة في الأعلى
        return stockB - stockA; // فرز تنازلي حسب إجمالي الكمية
    }
    if (sortOrder === 'best-selling') return (b.sales_count || 0) - (a.sales_count || 0);
    const priceA = getProductPrice(a);
    const priceB = getProductPrice(b);
    return sortOrder === 'asc' ? priceA - priceB : priceB - priceA;
  }) : [];
  }, [products, selectedCategory, selectedBrand, searchTerm, appliedPriceRange, selectedColor, selectedSize, hideOutOfStock, sortOrder, activeLang]);

  const brands = useMemo(() => Array.isArray(products) ? [...new Set(products.map(p => p.brand).filter(Boolean))] : [], [products]);
  
  const newArrivals = useMemo(() => Array.isArray(products) ? [...products].sort((a, b) => b.id - a.id).slice(0, 10).map(p => ({
      ...p, name: getLocalizedField(p, 'name') || p.name, description: getLocalizedField(p, 'description') || p.description
  })) : [], [products, activeLang]);

  const bestSellers = useMemo(() => Array.isArray(products) ? [...products]
      .sort((a, b) => {
          const salesDiff = (b.sales_count || 0) - (a.sales_count || 0);
          return salesDiff !== 0 ? salesDiff : a.id - b.id; // عرض الأقدم كبديل لتمييزه عن وصل حديثاً إذا لم تكن هناك مبيعات
      })
      .slice(0, 5).map(p => ({
      ...p, name: getLocalizedField(p, 'name') || p.name, description: getLocalizedField(p, 'description') || p.description
  })) : [], [products, activeLang]);

  // المنتجات التي سيتم عرضها بناءً على التمرير
  const displayedProducts = useMemo(() => filteredProducts.slice(0, displayCount), [filteredProducts, displayCount]);

  // إعداد مراقب التمرير (Intersection Observer)
  const handleObserver = useCallback((entries) => {
      const target = entries[0];
      if (target.isIntersecting && !isFetchingMoreRef.current) {
          isFetchingMoreRef.current = true;
          setIsFetchingMore(true);
          
          // تأخير زمني بسيط لمحاكاة التحميل وإظهار تأثير السكيليتون بشكل أنيق
          setTimeout(() => {
              setDisplayCount(prev => prev + 12);
              setIsFetchingMore(false);
              isFetchingMoreRef.current = false;
          }, 600); // يمكنك تقليل أو زيادة المدة (600 = أكثر من نصف ثانية بقليل)
      }
  }, []);

  useEffect(() => {
      const observer = new IntersectionObserver(handleObserver, { root: null, rootMargin: "400px", threshold: 0.1 });
      if (loaderRef.current) {
          observer.observe(loaderRef.current);
      }
      return () => observer.disconnect();
  }, [handleObserver, loading, displayCount, filteredProducts.length, isFiltering]);

  const handlePriceChange = (e, type) => {
    const val = e.target.value;
    const value = val === '' ? '' : parseInt(val);
    
    // تطبيق القيود لمنع التداخل فقط عند السحب، للسماح بالكتابة اليدوية بحرية
    if (e.target.type === 'range') {
      if (type === 'min') {
        setPriceRange([Math.min(value, priceRange[1] - 500), priceRange[1]]);
      } else {
        setPriceRange([priceRange[0], Math.max(value, priceRange[0] + 500)]);
      }
    } else {
      if (type === 'min') {
        setPriceRange([value, priceRange[1]]);
      } else {
        setPriceRange([priceRange[0], value]);
      }
    }
  };

  const openQuickView = useCallback((product) => {
      setQuickViewProduct(product);
      setQuickViewActiveImage(product.image_url);
      
      if (product.variants && product.variants.length > 0) {
          let targetVariant = product.variants.find(v => v.is_default === 1);
          if (!targetVariant || targetVariant.stock_quantity <= 0) {
              targetVariant = product.variants.find(v => v.stock_quantity > 0) || product.variants[0];
          }

          // 📊 Meta Pixel Tracking (ViewContent) - لضمان مطابقة الكتالوج
          const contentId = `${product.id}_${targetVariant?.id}`;
          if (window.fbq) {
              window.fbq('track', 'ViewContent', {
                  content_ids: [contentId],
                  content_type: 'product',
                  content_name: product.name,
                  value: targetVariant?.sale_price || targetVariant?.selling_price,
                  currency: 'IQD'
              });
          }
          if (window.zaraz) {
              window.zaraz.track('ViewContent', {
                  content_ids: [contentId],
                  content_type: 'product',
                  content_name: product.name,
                  value: targetVariant?.sale_price || targetVariant?.selling_price,
                  currency: 'IQD'
              });
          }

          if (targetVariant && targetVariant.attributes) {
              const initialAttrs = {};
              targetVariant.attributes.forEach(attr => {
                  initialAttrs[attr.property_name] = attr.value;
              });
              setQuickViewAttributes(initialAttrs);
              
              const variantWithImage = product.variants.find(v => 
                  v.image_url && v.attributes.some(a => 
                      (a.property_name === 'اللون' || a.property_type === 'color') && a.value === initialAttrs[a.property_name]
                  )
              );
              if (variantWithImage) {
                  setQuickViewActiveImage(variantWithImage.image_url);
              } else if (targetVariant.image_url) {
                  setQuickViewActiveImage(targetVariant.image_url);
              }
          }
      } else {
          setQuickViewAttributes({});
      }
  }, []);

  const handleColorClick = useCallback((e, product, colorValue) => {
    e.preventDefault();
    e.stopPropagation();
    
    const variantWithImage = product.variants.find(v => 
        v.attributes.some(a => a.value === colorValue) && v.image_url
    );

    const imageToShow = variantWithImage ? variantWithImage.image_url : product.image_url;
    setActiveImage(prev => ({ ...prev, [product.id]: imageToShow }));
  }, []);

  const handleQuickAdd = useCallback((e, product) => {
    e.preventDefault();
    
    // استرجاع المنتج الأصلي الخام من الذاكرة لمنع تلوث السلة بالنسخة المترجمة
    const originalProduct = products.find(p => p.id === product.id) || product;

    if (originalProduct.variants && originalProduct.variants.length > 0) {
      if (originalProduct.variants.length === 1) {
        const variant = originalProduct.variants[0];
        addToCart(originalProduct, variant);

        // 📊 Meta Pixel Tracking (AddToCart) - لضمان مطابقة الكتالوج
        const contentId = `${originalProduct.id}_${variant.id}`;
        if (window.fbq) {
            window.fbq('track', 'AddToCart', {
                content_ids: [contentId],
                content_type: 'product',
                content_name: originalProduct.name,
                value: variant.sale_price || variant.selling_price,
                currency: 'IQD'
            });
        }
        if (window.zaraz) {
            window.zaraz.track('AddToCart', {
                content_ids: [contentId],
                content_type: 'product',
                content_name: originalProduct.name,
                value: variant.sale_price || variant.selling_price,
                currency: 'IQD'
            });
        }

        showNotification(t('store.added_to_cart_success', 'تمت الإضافة للسلة بنجاح 🛒'), product);
        setAddedProductId(originalProduct.id);
        setTimeout(() => setAddedProductId(null), 2000);
        return;

      } else {
        navigate(`/product/${originalProduct.slug || originalProduct.id}`);
      }
    }
  }, [addToCart, navigate, showNotification, t, products]);

  const discountedProducts = useMemo(() => Array.isArray(products) ? products.filter(product => 
    Array.isArray(product.variants) && product.variants.some(v => v.sale_price > 0 && v.sale_price < v.selling_price)
  ) : [], [products]);

  // إعداد Meta Tags ديناميكية للصفحة (أقسام، بحث، أو رئيسية)
  const currentCategoryObj = categories?.find(c => c.name === selectedCategory || c.slug === selectedCategory);
  const categoryLocalizedName = currentCategoryObj ? (getLocalizedField(currentCategoryObj, 'name') || currentCategoryObj.name) : selectedCategory;
  const categoryDesc = currentCategoryObj ? (getLocalizedField(currentCategoryObj, 'description') || currentCategoryObj.description) : null;
  
  const resolveImageUrl = (img) => {
      if (!img) return null;
      return img.startsWith('http') ? img : `https://kida-iq.app${img.startsWith('/') ? '' : '/'}${img}`;
  };
  
  const pageTitle = selectedCategory 
      ? `${categoryLocalizedName} | ${t('store_name', 'متجر كيدا شوب')}` 
      : searchTerm 
          ? `${t('nav.search', 'البحث')}: ${searchTerm} | ${t('store_name', 'متجر كيدا شوب')}`
          : `${t('nav.home', 'الرئيسية')} | ${t('store_name', 'متجر كيدا شوب')}`;

  const pageDescription = categoryDesc || (selectedCategory 
      ? t('seo.category_desc', `تصفح أحدث تشكيلة من {{category}} في {{store}}.`, { category: categoryLocalizedName, store: t('store_name', 'متجر كيدا شوب') })
      : t('seo.home_desc', `تسوق أحدث صيحات الموضة للأطفال من {{store}}.`, { store: t('store_name', 'متجر كيدا شوب') }));

  const pageImage = resolveImageUrl(currentCategoryObj?.image_url) || (slides.length > 0 ? resolveImageUrl(slides[0].image_url) : null);
  
  const pageUrl = selectedCategory 
      ? `https://kida-iq.app/category/${encodeURIComponent(currentCategoryObj?.slug || selectedCategory)}`
      : searchTerm 
          ? `https://kida-iq.app/?search=${encodeURIComponent(searchTerm)}`
          : `https://kida-iq.app/`;

  // إعداد ItemList Schema (البيانات المنظمة لقائمة المنتجات)
  const itemListSchema = filteredProducts.length > 0 ? {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "itemListElement": filteredProducts.map((p, index) => ({
          "@type": "ListItem",
          "position": index + 1,
          "url": `https://kida-iq.app/product/${p.slug || p.id}`,
          "name": p.name
      }))
  } : null;

  if (error) return <div className="container error">Error: {error}</div>;

  return (
    <>
        <Helmet>
            <title>{pageTitle}</title>
            <meta name="description" content={pageDescription} />
            <meta property="og:type" content="website" />
            <meta property="og:title" content={pageTitle} />
            <meta property="og:description" content={pageDescription} />
            {pageImage && <meta property="og:image" content={pageImage} />}
            <meta property="og:url" content={pageUrl} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={pageTitle} />
            <meta name="twitter:description" content={pageDescription} />
            {pageImage && <meta name="twitter:image" content={pageImage} />}
            <link rel="canonical" href={pageUrl} />
            {itemListSchema && (
                <script type="application/ld+json">
                    {JSON.stringify(itemListSchema).replace(/</g, '\\u003c')}
                </script>
            )}
        </Helmet>
    {/* ⚡ التحميل المسبق لصورة السلايدر الأولى لتسريع عرض الصفحة (LCP) */}
    {isHomePage && slides.length > 0 && slides[0].image_url && (
        <Helmet>
            <link rel="preload" as="image" href={sanitizeUrl(slides[0].image_url)} fetchpriority="high" />
        </Helmet>
    )}

    {/* نافذة الإعلان المنبثقة */}
    <LazyMotion features={domAnimation}>
        <>
            <AnimatePresence>
            {showPopupAd && settingsData?.popup_ad_image && (
                <m.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="lightbox-overlay" 
                    style={{ zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
                    onClick={closePopupAd}
                >
                    <m.div 
                        initial={{ scale: 0.8, opacity: 0, y: 50 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.8, opacity: 0, y: 50 }}
                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                        style={{ position: 'relative', maxWidth: '500px', width: '100%', backgroundColor: 'transparent' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button 
                            onClick={closePopupAd}
                            style={{ position: 'absolute', top: '-15px', right: '-15px', width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#fff', border: 'none', color: '#333', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10, boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}
                        >
                            <FontAwesomeIcon icon={faTimes} />
                        </button>
                        
                        {settingsData.popup_ad_link ? (
                            <a href={sanitizeUrl(settingsData.popup_ad_link)} target="_blank" rel="noopener noreferrer" onClick={closePopupAd} style={{ display: 'block' }}>
                                <img src={sanitizeUrl(settingsData.popup_ad_image)} alt="Special Offer" style={{ width: '100%', height: 'auto', borderRadius: '16px', boxShadow: '0 15px 40px rgba(0,0,0,0.3)', display: 'block' }} />
                            </a>
                        ) : (
                            <img src={sanitizeUrl(settingsData.popup_ad_image)} alt="Special Offer" style={{ width: '100%', height: 'auto', borderRadius: '16px', boxShadow: '0 15px 40px rgba(0,0,0,0.3)', display: 'block' }} />
                        )}
                    </m.div>
                </m.div>
            )}
            </AnimatePresence>

            <div className="container product-page-wrapper">
      
      {/* السلايدر الرئيسي */}
      {isHomePage && slides.length > 0 && (
        <div 
            className="hero-slider-container"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseEnter={() => setIsSliderPaused(true)} // إيقاف عند دخول الماوس
            onMouseLeave={() => setIsSliderPaused(false)} // تشغيل عند خروج الماوس
        >
            {slides.map((slide, index) => (
                <div key={slide.id} className={`hero-slide ${index === currentSlide ? 'active' : ''}`}>
                    {slide.link ? (
                        <Link to={sanitizeUrl(slide.link)} style={{ display: 'block', width: '100%', height: '100%' }}>
                            <img src={sanitizeUrl(slide.image_url)} alt={slide.title || 'Slide'} loading={index === 0 ? "eager" : "lazy"} fetchpriority={index === 0 ? "high" : "auto"} decoding="async" width="1200" height="450" />
                            {slide.title && (
                                <div className="slide-content">
                                    <h2>{slide.title}</h2>
                                    {slide.subtitle && <p>{slide.subtitle}</p>}
                                </div>
                            )}
                        </Link>
                    ) : (
                        <>
                            <img src={sanitizeUrl(slide.image_url)} alt={slide.title || 'Slide'} loading={index === 0 ? "eager" : "lazy"} fetchpriority={index === 0 ? "high" : "auto"} decoding="async" width="1200" height="450" />
                            {slide.title && (
                                <div className="slide-content">
                                    <h2>{slide.title}</h2>
                                    {slide.subtitle && <p>{slide.subtitle}</p>}
                                </div>
                            )}
                        </>
                    )}
                </div>
            ))}
            {slides.length > 1 && (
                <>
                    <div className="slider-dots">
                        {slides.map((_, idx) => (
                            <span key={idx} className={`slider-dot ${idx === currentSlide ? 'active' : ''}`} onClick={() => setCurrentSlide(idx)}></span>
                        ))}
                    </div>
                </>
            )}
        </div>
      )}

      {/* طبقة التظليل الخلفية عند فتح الفلاتر على الموبايل */}
      <div 
          className={`filters-overlay ${isFiltersOpen ? 'show' : ''}`} 
          onClick={() => setIsFiltersOpen(false)}
      ></div>

      <div className="product-layout">
        <ProductFilters
            isFiltersOpen={isFiltersOpen}
            setIsFiltersOpen={setIsFiltersOpen}
            searchTerm={searchTerm}
            setSearchTerm={updateSearch}
            isResetting={isResetting}
            resetFilters={resetFilters}
            uniqueColors={uniqueColors}
            selectedColor={selectedColor}
            setSelectedColor={updateColor}
            getFilterCount={getFilterCount}
            uniqueSizes={uniqueSizes}
            selectedSize={selectedSize}
            setSelectedSize={updateSize}
            priceRange={priceRange}
            minMaxPrice={minMaxPrice}
            handlePriceChange={handlePriceChange}
            sortOrder={sortOrder}
            setSortOrder={updateSortOrder}
            showArchived={showArchived}
            brands={brands}
            selectedBrand={selectedBrand}
            setSelectedBrand={updateBrand}
            hideOutOfStock={hideOutOfStock}
            setHideOutOfStock={setHideOutOfStock}
        />

        <main className="products-main">
          

          {/* قسم القوائم المميزة (وصل حديثاً + الأكثر مبيعاً) */}
          {isHomePage && !hasActiveFilters && (newArrivals.length > 0 || bestSellers.length > 0 || discountedProducts.length > 0) && (
              <>
              <style>{`
                  @keyframes pulse-glow-orange {
                      0%, 100% { border-color: rgba(230, 126, 34, 0.15); box-shadow: 0 10px 40px rgba(230, 126, 34, 0.08), 0 0 0 0 rgba(230, 126, 34, 0); }
                      50% { border-color: rgba(230, 126, 34, 0.5); box-shadow: 0 10px 40px rgba(230, 126, 34, 0.08), 0 0 15px 2px rgba(230, 126, 34, 0.25); }
                  }
                  @keyframes pulse-glow-green {
                      0%, 100% { border-color: rgba(39, 174, 96, 0.15); box-shadow: 0 10px 40px rgba(39, 174, 96, 0.08), 0 0 0 0 rgba(39, 174, 96, 0); }
                      50% { border-color: rgba(39, 174, 96, 0.5); box-shadow: 0 10px 40px rgba(39, 174, 96, 0.08), 0 0 15px 2px rgba(39, 174, 96, 0.25); }
                  }
                  @keyframes pulse-glow-red {
                      0%, 100% { border-color: rgba(220, 20, 60, 0.15); box-shadow: 0 10px 40px rgba(220, 20, 60, 0.08), 0 0 0 0 rgba(220, 20, 60, 0); }
                      50% { border-color: rgba(220, 20, 60, 0.5); box-shadow: 0 10px 40px rgba(220, 20, 60, 0.08), 0 0 15px 2px rgba(220, 20, 60, 0.25); }
                  }
                  .featured-lists-grid {
                  display: flex;
                  flex-wrap: wrap;
                      gap: 20px;
                      margin-bottom: 35px;
                      margin-top: 15px;
                  }
              .best-sellers-section, .new-arrivals-list-section, .discounted-list-section {
                  flex: 1 1 280px;
                  min-width: 0; /* يمنع تمدد العناصر خارج حاويتها */
                  display: flex;
                  flex-direction: column;
              }
              @media (min-width: 992px) {
                  .featured-lists-grid { flex-wrap: nowrap; /* إجبار العرض بجانب بعض في الشاشات الكبيرة */ }
              }
                  @media (max-width: 767px) {
                      .featured-lists-grid {
                          display: flex !important;
                          flex-wrap: nowrap;
                          overflow-x: auto;
                          scroll-snap-type: x mandatory;
                          gap: 15px;
                          padding-bottom: 10px;
                          scrollbar-width: none;
                          -ms-overflow-style: none;
                          margin-left: -10px;
                          margin-right: -10px;
                          padding-left: 10px;
                          padding-right: 10px;
                          /* إضافة تظليل (تلاشي) للحواف لإعطاء إيحاء بالتمرير */
                          -webkit-mask-image: linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%);
                          mask-image: linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%);
                          margin-bottom: 15px !important;
                      }
                      .featured-lists-grid::-webkit-scrollbar {
                          display: none;
                      }
                      .new-arrivals-list-section, .best-sellers-section, .discounted-list-section {
                          flex: 0 0 75vw;
                          scroll-snap-align: start;
                          padding: 10px !important;
                      }
                      .featured-list-title {
                          gap: 6px !important;
                          margin-bottom: 10px !important;
                      }
                      .featured-list-title h2 {
                          font-size: 1rem !important;
                      }
                      .featured-list-title .icon {
                          width: 28px !important;
                          height: 28px !important;
                          font-size: 0.85rem !important;
                          border-radius: 6px !important;
                      }
                      .featured-list-item {
                          padding: 5px 8px !important;
                      }
                      .featured-list-item > div {
                          gap: 8px !important;
                      }
                      .featured-list-item .rank-badge {
                          width: 20px !important;
                          height: 20px !important;
                          font-size: 0.75rem !important;
                      }
                      .featured-list-item .item-img {
                          width: 36px !important;
                          height: 36px !important;
                          border-radius: 6px !important;
                      }
                      .featured-list-item .item-title {
                          font-size: 0.75rem !important;
                      }
                      .featured-list-item .item-price {
                          font-size: 0.75rem !important;
                          margin-top: 0 !important;
                      }
                  }
              `}</style>
              <div className="featured-lists-grid">
                  
                  {/* قسم الأكثر مبيعاً */}
                  {bestSellers.length > 0 && (
                      <div className="best-sellers-section"
                          onMouseEnter={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(-5px)';
                                  e.currentTarget.style.boxShadow = '0 15px 50px rgba(230, 126, 34, 0.15)';
                              }
                          }}
                          onMouseLeave={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = '0 10px 40px rgba(230, 126, 34, 0.08)';
                              }
                          }}
                          style={{
                              order: 2, /* ترتيب العمود (2 يعني الثاني) */
                              background: 'linear-gradient(to bottom, rgba(230, 126, 34, 0.12) 0%, var(--bg-card) 70%)',
                              padding: '15px',
                              borderRadius: '24px',
                              boxShadow: '0 10px 40px rgba(230, 126, 34, 0.08)',
                              border: '1px solid rgba(230, 126, 34, 0.15)',
                              position: 'relative',
                              overflow: 'hidden',
                              transition: 'all 0.3s ease',
                              transform: 'translateY(0)',
                              animation: 'pulse-glow-orange 3s infinite ease-in-out'
                          }}>
                          {/* خلفية زينة خفيفة للقسم */}
                          <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(230,126,34,0.15) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%', zIndex: 0 }}></div>
                          
                          <div className="featured-list-title" style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                              <div className="icon" style={{ width: '45px', height: '45px', backgroundColor: 'rgba(230, 126, 34, 0.1)', color: '#e67e22', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                                  <FontAwesomeIcon icon={faFire} />
                              </div>
                              <h2 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1.5rem', fontWeight: 'bold' }}>
                                  {t('store.best_sellers', 'الأكثر مبيعاً 🔥')}
                              </h2>
                          </div>
                          
                          <div style={{ 
                              position: 'relative', zIndex: 1,
                              display: 'flex', 
                              flexDirection: 'column', 
                              flex: 1,
                              gap: '0',
                              backgroundColor: 'transparent',
                              borderRadius: '16px',
                              border: 'none',
                              boxShadow: 'none',
                              overflow: 'hidden'
                          }}>
                              {bestSellers.map((product, index) => {
                                  const price = getProductPrice(product);
                                  return (
                                  <Link 
                                      to={`/product/${product.slug || product.id}`} 
                                      key={product.id} 
                                      className="featured-list-item"
                                      style={{
                                          display: 'flex', 
                                          justifyContent: 'space-between', 
                                          alignItems: 'center', 
                                          padding: '8px 15px', 
                                          backgroundColor: 'transparent', 
                                          borderBottom: index < bestSellers.length - 1 ? '1px solid var(--border-color)' : 'none',
                                          borderRight: activeLang !== 'en' ? (index === 0 ? '4px solid #f1c40f' : (index === 1 ? '4px solid #bdc3c7' : (index === 2 ? '4px solid #cd7f32' : '4px solid transparent'))) : 'none',
                                          borderLeft: activeLang === 'en' ? (index === 0 ? '4px solid #f1c40f' : (index === 1 ? '4px solid #bdc3c7' : (index === 2 ? '4px solid #cd7f32' : '4px solid transparent'))) : 'none',
                                          textDecoration: 'none',
                                          transition: 'all 0.3s ease'
                                      }}
                                      onMouseEnter={(e) => {
                                          e.currentTarget.style.backgroundColor = 'var(--hover-bg)';
                                      }}
                                      onMouseLeave={(e) => {
                                          e.currentTarget.style.backgroundColor = 'transparent';
                                      }}
                                  >
                                      <div style={{display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0}}>
                                          <div className="rank-badge" style={{
                                              width: '24px', height: '24px', 
                                              backgroundColor: index < 3 ? '#fff9e6' : 'var(--hover-bg)', 
                                              color: index === 0 ? '#f1c40f' : (index === 1 ? '#bdc3c7' : (index === 2 ? '#cd7f32' : 'var(--text-secondary)')),
                                              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                                              fontWeight: 'bold', fontSize: '0.85rem', flexShrink: 0
                                          }}>
                                              {index + 1}
                                          </div>
                                          <img className="item-img" src={sanitizeUrl(activeImage[product.id] || product.image_url)} alt={product.name} loading="lazy" style={{width: '45px', height: '45px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0}} />
                                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, justifyContent: 'center', alignItems: 'flex-start', textAlign: activeLang === 'en' ? 'left' : 'right' }}>
                                              <span className="item-title" style={{fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', width: '100%'}} title={product.name}>{product.name}</span>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', overflow: 'hidden', width: '100%' }}>
                                                  <span className="item-price" style={{ color: 'var(--primary-color)', fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>{price.toLocaleString()} {t('cart.iqd', 'د.ع')}</span>
                                              </div>
                                          </div>
                                      </div>
                                  </Link>
                                  );
                              })}
                          </div>
                      </div>
                  )}

                  {/* قسم وصل حديثاً */}
                  {newArrivals.length > 0 && (
                      <div className="new-arrivals-list-section"
                          onMouseEnter={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(-5px)';
                                  e.currentTarget.style.boxShadow = '0 15px 50px rgba(39, 174, 96, 0.15)';
                              }
                          }}
                          onMouseLeave={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = '0 10px 40px rgba(39, 174, 96, 0.08)';
                              }
                          }}
                          style={{
                              order: 1, /* ترتيب العمود (1 يعني الأول) */
                              background: 'linear-gradient(to bottom, rgba(39, 174, 96, 0.12) 0%, var(--bg-card) 70%)',
                              padding: '15px',
                              borderRadius: '24px',
                              boxShadow: '0 10px 40px rgba(39, 174, 96, 0.08)',
                              border: '1px solid rgba(39, 174, 96, 0.15)',
                              position: 'relative',
                              overflow: 'hidden',
                              transition: 'all 0.3s ease',
                              transform: 'translateY(0)',
                              animation: 'pulse-glow-green 3s infinite ease-in-out'
                          }}>
                          {/* خلفية زينة خفيفة للقسم */}
                          <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(39,174,96,0.15) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%', zIndex: 0 }}></div>
                          
                          <div className="featured-list-title" style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                              <div className="icon" style={{ width: '45px', height: '45px', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                                  <FontAwesomeIcon icon={faStar} />
                              </div>
                              <h2 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1.5rem', fontWeight: 'bold' }}>
                                  {t('store.new_arrivals', 'وصل حديثاً ✨')}
                              </h2>
                          </div>
                          
                          <div style={{ 
                              position: 'relative', zIndex: 1,
                              display: 'flex', 
                              flexDirection: 'column', 
                              flex: 1,
                              gap: '0',
                              backgroundColor: 'transparent',
                              borderRadius: '16px',
                              border: 'none',
                              boxShadow: 'none',
                              overflow: 'hidden'
                          }}>
                              {newArrivals.slice(0, 5).map((product, index) => {
                                  const price = getProductPrice(product);
                                  return (
                                  <Link 
                                      to={`/product/${product.slug || product.id}`} 
                                      key={product.id} 
                                      className="featured-list-item"
                                      style={{
                                          display: 'flex', 
                                          justifyContent: 'space-between', 
                                          alignItems: 'center', 
                                          padding: '8px 15px', 
                                          backgroundColor: 'transparent', 
                                          borderBottom: index < Math.min(newArrivals.length, 5) - 1 ? '1px solid var(--border-color)' : 'none',
                                          borderRight: activeLang !== 'en' ? (index === 0 ? '4px solid #27ae60' : (index === 1 ? '4px solid #2ecc71' : (index === 2 ? '4px solid #1abc9c' : '4px solid transparent'))) : 'none',
                                          borderLeft: activeLang === 'en' ? (index === 0 ? '4px solid #27ae60' : (index === 1 ? '4px solid #2ecc71' : (index === 2 ? '4px solid #1abc9c' : '4px solid transparent'))) : 'none',
                                          textDecoration: 'none',
                                          transition: 'all 0.3s ease'
                                      }}
                                      onMouseEnter={(e) => {
                                          e.currentTarget.style.backgroundColor = 'var(--hover-bg)';
                                      }}
                                      onMouseLeave={(e) => {
                                          e.currentTarget.style.backgroundColor = 'transparent';
                                      }}
                                  >
                                      <div style={{display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0}}>
                                          <div className="rank-badge" style={{
                                              width: '24px', height: '24px', 
                                              backgroundColor: index < 3 ? '#eafaf1' : 'var(--hover-bg)', 
                                              color: index === 0 ? '#27ae60' : (index === 1 ? '#2ecc71' : (index === 2 ? '#1abc9c' : 'var(--text-secondary)')),
                                              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                                              fontWeight: 'bold', fontSize: '0.85rem', flexShrink: 0
                                          }}>
                                              {index + 1}
                                          </div>
                                          <img className="item-img" src={sanitizeUrl(activeImage[product.id] || product.image_url)} alt={product.name} loading="lazy" style={{width: '45px', height: '45px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0}} />
                                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, justifyContent: 'center', alignItems: 'flex-start', textAlign: activeLang === 'en' ? 'left' : 'right' }}>
                                              <span className="item-title" style={{fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', width: '100%'}} title={product.name}>{product.name}</span>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', overflow: 'hidden', width: '100%' }}>
                                                  <span className="item-price" style={{ color: '#27ae60', fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>{price.toLocaleString()} {t('cart.iqd', 'د.ع')}</span>
                                              </div>
                                          </div>
                                      </div>
                                  </Link>
                                  );
                              })}
                          </div>
                      </div>
                  )}

                  {/* قسم المنتجات المخفضة */}
                  {discountedProducts.length > 0 && (
                      <div className="discounted-list-section"
                          onMouseEnter={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(-5px)';
                                  e.currentTarget.style.boxShadow = '0 15px 50px rgba(220, 20, 60, 0.15)';
                              }
                          }}
                          onMouseLeave={(e) => {
                              if (window.innerWidth > 767) {
                                  e.currentTarget.style.transform = 'translateY(0)';
                                  e.currentTarget.style.boxShadow = '0 10px 40px rgba(220, 20, 60, 0.08)';
                              }
                          }}
                          style={{
                              order: 3, /* ترتيب العمود (3 يعني الثالث) */
                              background: 'linear-gradient(to bottom, rgba(220, 20, 60, 0.12) 0%, var(--bg-card) 70%)',
                              padding: '15px',
                              borderRadius: '24px',
                              boxShadow: '0 10px 40px rgba(220, 20, 60, 0.08)',
                              border: '1px solid rgba(220, 20, 60, 0.15)',
                              position: 'relative',
                              overflow: 'hidden',
                              transition: 'all 0.3s ease',
                              transform: 'translateY(0)',
                              animation: 'pulse-glow-red 3s infinite ease-in-out'
                          }}>
                          {/* خلفية زينة خفيفة للقسم */}
                          <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '150px', height: '150px', background: 'radial-gradient(circle, rgba(220,20,60,0.15) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%', zIndex: 0 }}></div>
                          
                          <div className="featured-list-title" style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                              <div className="icon" style={{ width: '45px', height: '45px', backgroundColor: 'rgba(220, 20, 60, 0.1)', color: '#DC143C', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                                  <FontAwesomeIcon icon={faPercent} />
                              </div>
                              <h2 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1.5rem', fontWeight: 'bold' }}>
                                  {t('store.discounts_label', 'تخفيضات')}
                              </h2>
                          </div>
                          
                          <div style={{ 
                              position: 'relative', zIndex: 1,
                              display: 'flex', 
                              flexDirection: 'column', 
                              flex: 1,
                              gap: '0',
                              backgroundColor: 'transparent',
                              borderRadius: '16px',
                              border: 'none',
                              boxShadow: 'none',
                              overflow: 'hidden'
                          }}>
                              {discountedProducts.slice(0, 5).map((product, index) => {
                                  const price = getProductPrice(product);
                                  const oldPrice = product.variants ? Math.max(...product.variants.map(v => v.selling_price)) : 0;
                                  return (
                                  <Link 
                                      to={`/product/${product.slug || product.id}`} 
                                      key={product.id} 
                                      className="featured-list-item"
                                      style={{
                                          display: 'flex', 
                                          justifyContent: 'space-between', 
                                          alignItems: 'center', 
                                          padding: '8px 15px', 
                                          backgroundColor: 'transparent', 
                                          borderBottom: index < Math.min(discountedProducts.length, 5) - 1 ? '1px solid var(--border-color)' : 'none',
                                          borderRight: activeLang !== 'en' ? (index === 0 ? '4px solid #e74c3c' : (index === 1 ? '4px solid #c0392b' : (index === 2 ? '4px solid #e67e22' : '4px solid transparent'))) : 'none',
                                          borderLeft: activeLang === 'en' ? (index === 0 ? '4px solid #e74c3c' : (index === 1 ? '4px solid #c0392b' : (index === 2 ? '4px solid #e67e22' : '4px solid transparent'))) : 'none',
                                          textDecoration: 'none',
                                          transition: 'all 0.3s ease'
                                      }}
                                      onMouseEnter={(e) => {
                                          e.currentTarget.style.backgroundColor = 'var(--hover-bg)';
                                      }}
                                      onMouseLeave={(e) => {
                                          e.currentTarget.style.backgroundColor = 'transparent';
                                      }}
                                  >
                                      <div style={{display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0}}>
                                          <div className="rank-badge" style={{
                                              width: '24px', height: '24px', 
                                              backgroundColor: index < 3 ? '#fdedec' : 'var(--hover-bg)', 
                                              color: index === 0 ? '#e74c3c' : (index === 1 ? '#c0392b' : (index === 2 ? '#e67e22' : 'var(--text-secondary)')),
                                              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                                              fontWeight: 'bold', fontSize: '0.85rem', flexShrink: 0
                                          }}>
                                              {index + 1}
                                          </div>
                                          <img className="item-img" src={sanitizeUrl(activeImage[product.id] || product.image_url)} alt={product.name} loading="lazy" style={{width: '45px', height: '45px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)', flexShrink: 0}} />
                                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, justifyContent: 'center', alignItems: 'flex-start', textAlign: activeLang === 'en' ? 'left' : 'right' }}>
                                              <span className="item-title" style={{fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', width: '100%'}} title={product.name}>{product.name}</span>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', overflow: 'hidden', width: '100%' }}>
                                                  <span className="item-price" style={{ color: '#DC143C', fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>{price.toLocaleString()} {t('cart.iqd', 'د.ع')}</span>
                                                  {oldPrice > price && <span style={{ textDecoration: 'line-through', color: '#999', fontSize: '0.65rem', whiteSpace: 'nowrap' }}>{oldPrice.toLocaleString()}</span>}
                                              </div>
                                          </div>
                                      </div>
                                  </Link>
                                  );
                              })}
                          </div>
                      </div>
                  )}

              </div>
              </>
          )}

          {isHomePage && !hasActiveFilters && (
              <h2 style={{ color: 'var(--text-main)', margin: '10px 0 20px 0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.5rem' }}>
                  <div style={{ width: '40px', height: '40px', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
                      <FontAwesomeIcon icon={faTags} />
                  </div>
                  {t('store.browse_all_products')}
              </h2>
          )}

          {/* شريط الفلاتر وترتيب العرض (بتصميم مضغوط واحترافي) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '15px', width: '100%', flexWrap: 'wrap', gap: '8px', backgroundColor: 'var(--bg-card)', padding: '6px 12px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button 
                  className={`filter-toggle-btn ${isFiltersOpen ? 'active' : ''}`} 
                  onClick={() => setIsFiltersOpen(!isFiltersOpen)}
                  style={{ marginBottom: 0, padding: '0 12px', borderRadius: '6px', fontSize: '0.85rem', height: '32px', display: 'flex', alignItems: 'center' }}
                >
                  <FontAwesomeIcon icon={isFiltersOpen ? faTimes : faFilter} /> {isFiltersOpen ? t('store.close_filters', 'إغلاق الفلاتر') : t('store.filter_sort', 'تصفية وفرز')}
                </button>
                {hasActiveFilters && (
                    <button 
                        className={`reset-filters-btn ${isResetting ? 'resetting' : ''}`}
                        onClick={resetFilters}
                        style={{ margin: 0, padding: '0 12px', borderRadius: '6px', height: '32px', display: 'flex', alignItems: 'center', fontSize: '0.85rem' }}
                    >
                        <FontAwesomeIcon icon={faTimes} /> {t('store.clear_filters', 'مسح الفلاتر')}
                    </button>
                )}
            </div>
            
            {/* أزرار تبديل العرض */}
            <div className="view-toggle-buttons-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginInlineStart: 'auto' }}>
                <style>{`@media (min-width: 768px) { .view-toggle-buttons-wrapper { display: none !important; } }`}</style>
                <div className="view-toggle-buttons" style={{ height: '32px', display: 'flex', alignItems: 'center' }}>
                    <button className={`view-toggle-btn ${layoutMode === 'grid' ? 'active' : ''}`} onClick={() => { setLayoutMode('grid'); localStorage.setItem('mobileLayoutMode', 'grid'); }} title={t('store.grid_view', 'شبكي')} style={{ padding: '0 10px', height: '100%', fontSize: '0.95rem', display: 'flex', alignItems: 'center' }}>
                        <FontAwesomeIcon icon={faThLarge} />
                    </button>
                    <button className={`view-toggle-btn ${layoutMode === 'list' ? 'active' : ''}`} onClick={() => { setLayoutMode('list'); localStorage.setItem('mobileLayoutMode', 'list'); }} title={t('store.list_view', 'قائمة')} style={{ padding: '0 10px', height: '100%', fontSize: '0.95rem', display: 'flex', alignItems: 'center' }}>
                        <FontAwesomeIcon icon={faList} />
                    </button>
                </div>
            </div>
          </div>

          {/* شريط الفلاتر النشطة (Active Filters) */}
          {hasActiveFilters && (
              <div className="active-filters-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px', alignItems: 'center', padding: '0 5px' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>الفلاتر النشطة:</span>
                  
                  {searchTerm && (
                      <div className="active-filter-chip">
                          البحث: {searchTerm}
                          <button onClick={() => updateSearch('')}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {selectedBrand && (
                      <div className="active-filter-chip">
                          الماركة: {selectedBrand}
                          <button onClick={() => updateBrand(null)}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {selectedColor && (
                      <div className="active-filter-chip">
                          اللون: {selectedColor}
                          <button onClick={() => updateColor(null)}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {selectedSize && (
                      <div className="active-filter-chip">
                          المقاس: {typeof selectedSize === 'object' ? selectedSize.value : selectedSize}
                          <button onClick={() => updateSize(null)}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {hideOutOfStock && (
                      <div className="active-filter-chip">
                          إخفاء النافذ
                          <button onClick={() => setHideOutOfStock(false)}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {sortOrder && (
                      <div className="active-filter-chip">
                          الترتيب: {sortOrder === 'desc' ? 'السعر (الأعلى للأدنى)' : sortOrder === 'asc' ? 'السعر (الأدنى للأعلى)' : sortOrder === 'best-selling' ? 'الأكثر مبيعاً' : sortOrder}
                          <button onClick={() => updateSortOrder('')}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
                  {priceRange && minMaxPrice && (priceRange[0] !== minMaxPrice[0] || priceRange[1] !== minMaxPrice[1]) && (
                      <div className="active-filter-chip">
                          السعر: {priceRange[0]} - {priceRange[1]} د.ع
                          <button onClick={() => { setPriceRange(minMaxPrice); setAppliedPriceRange(minMaxPrice); }}><FontAwesomeIcon icon={faTimes} /></button>
                      </div>
                  )}
              </div>
          )}

          <div className={`product-list ${layoutMode === 'list' ? 'list-view' : 'grid-view'}`}>
            {loading || isFiltering ? (
              Array.from({ length: 8 }).map((_, index) => (
                <ProductSkeleton key={index} />
              ))
            ) : (
          displayedProducts.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    isInWishlist={isInWishlist}
                    toggleWishlist={toggleWishlist}
                    showNotification={showNotification}
                    isAdded={addedProductId === product.id}
                    handleQuickAdd={handleQuickAdd}
                    activeImage={activeImage[product.id]}
                    handleColorClick={handleColorClick}
                    isPriority={!hasActiveFilters && isHomePage ? index < 6 : index < 4} // أول 6 منتجات في الرئيسية أو 4 في الفلاتر
                    onQuickView={() => openQuickView(product)}
                  />
              ))
            )}

            {/* عرض تأثير السكيليتون عند التمرير لأسفل داخل نفس الشبكة */}
            {isFetchingMore && (
                Array.from({ length: layoutMode === 'list' ? 2 : 4 }).map((_, index) => (
                    <ProductSkeleton key={`scroll-skeleton-${index}`} />
                ))
            )}

            {filteredProducts.length === 0 && !loading && !isFiltering && (
                <div className="no-products-message" style={{ textAlign: 'center', padding: '50px 20px' }}>
                    <FontAwesomeIcon icon={faBoxOpen} className="empty-box-icon" style={{ fontSize: '4rem', color: 'var(--primary-color)', marginBottom: '15px' }} />
                    <p style={{ fontSize: '1.2rem', color: 'var(--text-secondary)', margin: 0 }}>{t('store.no_products_found')}</p>
                </div>
            )}

          {/* نافذة النظرة السريعة (Quick View Modal) */}
          <KidaModal
              isOpen={!!quickViewProduct}
              onClose={() => setQuickViewProduct(null)}
              title={quickViewProduct ? (getLocalizedField(quickViewProduct, 'name') || quickViewProduct.name) : ''}
              icon={faEye}
              maxWidth="850px"
          >
              {quickViewProduct && (() => {
                  const product = quickViewProduct;
                  const variants = [...(product.variants || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
                  
                  const availableProperties = [];
                  if (variants.length > 0) {
                      const propsMap = new Map();
                      variants.forEach(v => {
                          if (v.attributes) {
                              v.attributes.forEach(attr => {
                                  if (!propsMap.has(attr.property_name)) {
                                      propsMap.set(attr.property_name, { id: attr.property_id, name: attr.property_name, type: attr.property_type, values: new Map() });
                                  }
                                  const prop = propsMap.get(attr.property_name);
                                  if (!prop.values.has(attr.value)) {
                                      prop.values.set(attr.value, { value: attr.value, display_value: attr.display_value });
                                  }
                              });
                          }
                      });
                      propsMap.forEach(prop => {
                          let valuesArray = Array.from(prop.values.values());
                          availableProperties.push({ ...prop, values: valuesArray });
                      });
                  }

                  const selectableProperties = availableProperties.filter(p => p.name !== 'الخامة' && p.name !== 'المادة' && p.name !== 'نوع القماش');

                  const currentVariant = variants.find(v => {
                      if (selectableProperties.length === 0) return true;
                      return selectableProperties.every(p => {
                          const selectedVal = quickViewAttributes[p.name];
                          return v.attributes.some(attr => attr.property_name === p.name && attr.value === selectedVal);
                      });
                  });

                  const isOptionAvailable = (propName, valValue) => {
                      if (!variants || variants.length === 0) return false;
                      return variants.some(v => {
                          if (v.stock_quantity <= 0) return false;
                          const hasTargetAttr = v.attributes && v.attributes.some(a => a.property_name === propName && a.value === valValue);
                          if (!hasTargetAttr) return false;
                          for (const [key, selectedVal] of Object.entries(quickViewAttributes)) {
                              if (key === propName) continue;
                              if (!selectedVal) continue;
                              const matchesSelected = v.attributes && v.attributes.some(a => a.property_name === key && a.value === selectedVal);
                              if (!matchesSelected) return false;
                          }
                          return true;
                      });
                  };

                  const isOutOfStock = currentVariant && currentVariant.stock_quantity <= 0;
                  const price = currentVariant ? (currentVariant.sale_price > 0 && currentVariant.sale_price < currentVariant.selling_price ? currentVariant.sale_price : currentVariant.selling_price) : (variants[0]?.selling_price || 0);
                  const oldPrice = currentVariant && currentVariant.sale_price > 0 && currentVariant.sale_price < currentVariant.selling_price ? currentVariant.selling_price : 0;

                  return (
                      <div className="quick-view-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '25px', direction: activeLang === 'en' ? 'ltr' : 'rtl' }}>
                          <div 
                              className="quick-view-image-wrapper" 
                              style={{ flex: '1 1 300px', position: 'relative' }}
                              onTouchStart={handleQvTouchStart}
                              onTouchMove={handleQvTouchMove}
                              onTouchEnd={handleQvTouchEnd}
                          >
                              <img 
                                  src={sanitizeUrl(quickViewActiveImage || currentVariant?.image_url || product.image_url) || 'https://placehold.co/400x600'} 
                                  alt={product.name}
                                  className="quick-view-image"
                                  style={{ width: '100%', borderRadius: '16px', objectFit: 'cover', aspectRatio: '2/3', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.05)' }}
                              />
                              
                              {allQuickViewImages.length > 1 && (
                                  <div style={{ position: 'absolute', bottom: '15px', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: '5px', zIndex: 12 }}>
                                      {allQuickViewImages.slice(0, 6).map((img, idx) => {
                                          const currentIdx = allQuickViewImages.indexOf(quickViewActiveImage);
                                          const isActive = quickViewActiveImage === img || (idx === 0 && currentIdx === -1) || (idx === 5 && currentIdx >= 5);
                                          return (
                                          <span 
                                              key={idx} 
                                              style={{ width: isActive ? '12px' : '6px', height: '6px', borderRadius: '10px', backgroundColor: isActive ? 'var(--primary-color)' : 'rgba(255,255,255,0.8)', transition: 'all 0.3s ease', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
                                          />
                                      )})}
                                  </div>
                              )}
                          </div>
                          <div className="quick-view-info-wrapper" style={{ flex: '1 1 350px', display: 'flex', flexDirection: 'column' }}>
                              <h2 className="quick-view-title" style={{ margin: '0 0 10px 0', fontSize: '1.6rem', color: 'var(--text-main)' }}>{getLocalizedField(product, 'name') || product.name}</h2>
                              
                              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--primary-color)', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  {price.toLocaleString()} {t('cart.iqd', 'د.ع')}
                                  {oldPrice > 0 && <span style={{ textDecoration: 'line-through', color: '#9ca3af', fontSize: '1.1rem' }}>{oldPrice.toLocaleString()}</span>}
                              </div>

                              <div className="product-description" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginBottom: '20px', maxHeight: '100px', overflowY: 'auto' }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((getLocalizedField(product, 'description') || product.description || '').replace(/<[^>]*>?/gm, '').substring(0, 150) + '...') }} />

                              <div className="selection-area" style={{ flexGrow: 1 }}>
                                  {selectableProperties.map(prop => (
                                      <div key={prop.id} className="property-selector" style={{ marginBottom: '15px' }}>
                                          <h4 style={{ margin: '0 0 10px 0', fontSize: '1rem', color: 'var(--text-main)' }}>{getLocalizedField(prop, 'name') || prop.name}:</h4>
                                          <div className="options-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                              {prop.values.map(val => {
                                                  const isSelected = quickViewAttributes[prop.name] === val.value;
                                                  const isAvailable = isOptionAvailable(prop.name, val.value);
                                                  return (
                                                      <button 
                                                          key={val.value}
                                                          className={`option-btn ${isSelected ? 'selected' : ''} ${prop.type === 'color' ? 'color-option' : ''} ${!isAvailable && !isSelected ? 'unavailable' : ''}`}
                                                          style={prop.type === 'color' ? { backgroundColor: val.display_value, width: '35px', height: '35px', borderRadius: '50%', border: isSelected ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', opacity: isAvailable || isSelected ? 1 : 0.4 } : { padding: '8px 15px', borderRadius: '8px', border: isSelected ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', backgroundColor: isSelected ? 'rgba(229,142,79,0.1)' : 'var(--bg-card)', color: isSelected ? 'var(--primary-color)' : 'var(--text-main)', cursor: isAvailable || isSelected ? 'pointer' : 'not-allowed', opacity: isAvailable || isSelected ? 1 : 0.5, fontWeight: isSelected ? 'bold' : 'normal' }}
                                                          onClick={() => {
                                                              if (!isAvailable && !isSelected) return;
                                                              setQuickViewAttributes(prev => ({ ...prev, [prop.name]: val.value }));
                                                              if (prop.type === 'color') {
                                                                  const variantWithImage = variants.find(v => v.attributes.some(a => a.value === val.value) && v.image_url);
                                                                  if (variantWithImage) setQuickViewActiveImage(variantWithImage.image_url);
                                                              }
                                                          }}
                                                          title={!isAvailable && !isSelected ? 'غير متوفر بهذه المواصفات' : val.value}
                                                      >
                                                          {prop.type !== 'color' && (getLocalizedField(val, 'value') || val.value)}
                                                      </button>
                                                  );
                                              })}
                                          </div>
                                      </div>
                                  ))}
                              </div>

                              <div style={{ marginTop: '20px', display: 'flex', gap: '10px', alignItems: 'center' }}>
                                  <button 
                                      className={`checkout-btn`}
                                      style={{ flex: 1, padding: '15px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', fontSize: '1.1rem', margin: 0 }}
                                      disabled={!currentVariant || isOutOfStock}
                                      onClick={(e) => {
                                          if (currentVariant && !isOutOfStock) {
                                              addToCart(product, currentVariant);

                                              // 📊 Meta Pixel Tracking (AddToCart) - من نافذة العرض السريع
                                              const contentId = `${product.id}_${currentVariant.id}`;
                                              if (window.fbq) {
                                                  window.fbq('track', 'AddToCart', {
                                                      content_ids: [contentId],
                                                      content_type: 'product',
                                                      content_name: product.name,
                                                      value: currentVariant.sale_price || currentVariant.selling_price,
                                                      currency: 'IQD'
                                                  });
                                              }
                                              if (window.zaraz) {
                                                  window.zaraz.track('AddToCart', {
                                                      content_ids: [contentId],
                                                      content_type: 'product',
                                                      content_name: product.name,
                                                      value: currentVariant.sale_price || currentVariant.selling_price,
                                                      currency: 'IQD'
                                                  });
                                              }

                                              toast.success('تمت الإضافة للسلة 🛒');
                                              setQuickViewProduct(null);
                                          }
                                      }}
                                  >
                                      {!currentVariant ? t('store.select_options', 'اختر الخيارات') : isOutOfStock ? <><FontAwesomeIcon icon={faBan} /> {t('store.out_of_stock', 'نفذت الكمية')}</> : <><FontAwesomeIcon icon={faShoppingBag} /> {t('store.add_to_cart', 'إضافة للسلة')}</>}
                                  </button>
                                  <Link 
                                      to={`/product/${product.slug || product.id}`}
                                      className="action-button"
                                      style={{ padding: '15px 20px', borderRadius: '12px', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: 0, fontWeight: 'bold', textDecoration: 'none', transition: 'all 0.2s' }}
                                      onClick={() => setQuickViewProduct(null)}
                                  >
                                      التفاصيل الكاملة
                                  </Link>
                              </div>
                          </div>
                      </div>
                  );
              })()}
          </KidaModal>

          </div>

      {/* عنصر المراقبة (مخفي) لجلب المزيد من المنتجات */}
      {displayCount < filteredProducts.length && !loading && !isFiltering && (
          <div ref={loaderRef} style={{ width: '100%', height: '20px' }}></div>
      )}
        </main>
      </div>
    </div>
        </>
    </LazyMotion>
    </>
  );
}

export default ProductList;
