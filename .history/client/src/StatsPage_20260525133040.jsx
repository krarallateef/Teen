import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell
} from 'recharts';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMoneyBillWave, faChartLine, faBoxOpen, faTrophy, faShoppingCart, faReceipt, faFilePdf, faClock, faTruck, faFileInvoiceDollar, faEye, faTrash, faFilter, faCheckCircle, faChartPie, faChevronDown, faChevronUp, faUserTag, faHashtag, faWeightHanging, faEdit } from '@fortawesome/free-solid-svg-icons';
import { useProductsDict } from './context/ProductsDictContext.jsx';
import { safeParseItems } from './helpers.js';
import './App.css';
import { toast } from 'react-toastify';
import KidaModal from './components/KidaModal.jsx';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const StatsPage = () => {
  const [loading, setLoading] = useState(true);
  const { productsDict } = useProductsDict();
  const [allOrders, setAllOrders] = useState([]);
  const [allExpenses, setAllExpenses] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [dateFilter, setDateFilter] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [chartType, setChartType] = useState('bar'); // إضافة حالة لنوع المخطط
  const [shipmentsReport, setShipmentsReport] = useState([]);
  const [activeReportTab, setActiveReportTab] = useState('main');
  const [selectedShipment, setSelectedShipment] = useState(null); // حالة نافذة التفاصيل
  const [hideCompletedShipments, setHideCompletedShipments] = useState(false); // حالة إخفاء الشحنات المكتملة
  const [showNoProfitShipmentsOnly, setShowNoProfitShipmentsOnly] = useState(false); // حالة إظهار الشحنات التي لم تحقق أرباحاً
  const [expandedShipmentId, setExpandedShipmentId] = useState(null); // حالة الشحنة المفتوحة
  const [enlargedImage, setEnlargedImage] = useState(null); // لتكبير الصورة عند الضغط

  // دالة لتعديل كمية دفعة في الشحنة وتصحيح المخزون
  const handleEditShipmentItem = async (item) => {
      const newQty = window.prompt(`تعديل الكمية للمنتج: ${item.product_name}`, item.quantity);
      if (newQty === null || isNaN(newQty) || newQty === item.quantity) return;

      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      try {
          const res = await fetch(`/api/products/shipment-items/${item.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ quantity: parseInt(newQty), cost_price: item.cost_price, selling_price: item.selling_price })
          });
          if (res.ok) {
              toast.success('تم تحديث الكمية وتصحيح المخزون ✅');
              // تحديث الحالة المحلية فوراً لتعكس التغيير دون إعادة تحميل
              setShipmentsReport(prev => prev.map(s => {
                  if (s.id === selectedShipment.id) {
                      return { ...s, items: s.items.map(i => i.id === item.id ? { ...i, quantity: parseInt(newQty) } : i) };
                  }
                  return s;
              }));
              setSelectedShipment(null); // غلق النافذة للتحديث الشامل
          }
      } catch (e) { toast.error('فشل التحديث'); }
  };

  // دالة لحذف بند معين من الشحنة وخصمه من المخزون
  const handleDeleteShipmentItem = async (itemId) => {
      if (!window.confirm('سيتم حذف هذه الدفعة وخصم كميتها من المخزون الحالي، هل أنت متأكد؟')) return;

      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      try {
          const res = await fetch(`/api/products/shipment-items/${itemId}`, {
              method: 'DELETE',
              headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
              toast.success('تم حذف الدفعة وتصحيح المخزون 🗑️');
              setSelectedShipment(null); 
              // إعادة تحميل البيانات لضمان دقة إحصائيات الأرباح بعد الحذف
              window.location.reload(); 
          }
      } catch (e) { toast.error('فشل الحذف'); }
  };

  // تجميع المنتجات داخل الشحنة الواحدة حسب تاريخ وصول كل دفعة
  const groupedShipmentItems = useMemo(() => {
      if (!selectedShipment?.items) return {};
      const groups = {};
      selectedShipment.items.forEach(item => {
          const dateStr = item.created_at ? new Date(item.created_at).toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad' }) : 'تاريخ غير معروف';
          if (!groups[dateStr]) groups[dateStr] = [];
          groups[dateStr].push(item);
      });
      return groups;
  }, [selectedShipment]);

  const handleDeleteShipment = async (id) => {
      if (!window.confirm('هل أنت متأكد من حذف سجل هذه الشحنة؟ (لن يتم تعديل كميات المخزون الحالية تلقائياً)')) return;
      
      const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
      try {
          const res = await fetch(`/api/products/shipments/${id}`, {
              method: 'DELETE',
              headers: { 'Authorization': `Bearer ${token}` }
          });

          if (res.ok) {
              toast.success('تم حذف الشحنة بنجاح 🗑️');
              setShipmentsReport(prev => prev.filter(s => s.id !== id));
          } else {
              const err = await res.json();
              toast.error(err.message || err.error || 'فشل الحذف');
          }
      } catch (error) {
          toast.error('حدث خطأ في الاتصال بالخادم');
      }
  };

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        
        let ordersList = [];
        let productsList = [];
        let expensesList = [];

        const extractArray = (obj, key) => {
            if (Array.isArray(obj)) return obj;
            if (obj && Array.isArray(obj[key])) return obj[key];
            if (obj && Array.isArray(obj.data)) return obj.data;
            if (obj && obj.data && Array.isArray(obj.data[key])) return obj.data[key];
            return [];
        };

        // إضافة متغير الوقت لمنع الكاش (تحديث فوري دائماً يعادل staleTime: 0)
        const ts = Date.now();
        const [ordersRes, productsRes, expensesRes, shipmentsRes] = await Promise.all([
            fetch(`/api/orders?t=${ts}`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null),
            fetch(`/api/products/admin/all?t=${ts}`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null),
            fetch(`/api/expenses?t=${ts}`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null),
            fetch(`/api/dashboard/shipments-report?t=${ts}`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null)
        ]);


        if (ordersRes && ordersRes.ok) {
          const data = await ordersRes.json();
          ordersList = extractArray(data, 'orders');
        }

        if (productsRes && productsRes.ok) {
          const pData = await productsRes.json();
          productsList = extractArray(pData, 'products');
        }
        if (!productsList || productsList.length === 0) {
            const backupRes = await fetch(`/api/products?all=true&t=${ts}`, { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null);
            if (backupRes && backupRes.ok) {
                const bData = await backupRes.json();
                productsList = extractArray(bData, 'products');
            }
        }
        
        if (expensesRes && expensesRes.ok) {
            const expData = await expensesRes.json();
            expensesList = Array.isArray(expData) ? expData : (expData && expData.results ? expData.results : []);
        }

        let shipmentsData = [];
        if (shipmentsRes && shipmentsRes.ok) {
            const shipData = await shipmentsRes.json();
            shipmentsData = Array.isArray(shipData) ? shipData : [];
        } else if (shipmentsRes && !shipmentsRes.ok) {
            toast.error('عذراً، فشل الاتصال بالسيرفر لجلب تقرير الشحنات');
        }

        setAllOrders(Array.isArray(ordersList) ? ordersList : []);
        setAllProducts(Array.isArray(productsList) ? productsList : []);
        setAllExpenses(Array.isArray(expensesList) ? expensesList : []);
        setShipmentsReport(Array.isArray(shipmentsData) ? shipmentsData : []);
      } catch (error) { 
          console.error('خطأ في جلب البيانات:', error); 
      } finally {
          setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const processedStats = useMemo(() => {
      const defaultSummary = {
          totalSalesWithShipping: 0, totalSalesNoShipping: 0, totalCost: 0,
          totalProfit: 0, totalExpenses: 0, netProfit: 0,
          successfulOrdersCount: 0, pendingSales: 0, pendingOrdersCount: 0
      };

      if (!allOrders.length && !allExpenses.length) {
          return { salesData: [], topProducts: [], summary: defaultSummary };
      }

      const getIraqTime = (dateInput) => {
          try {
              const validDate = dateInput ? new Date(dateInput) : new Date();
              if (isNaN(validDate.getTime())) return new Date();
              const str = validDate.toLocaleString("en-US", { timeZone: "Asia/Baghdad" });
              return new Date(str);
          } catch(e) {
              return new Date();
          }
      };

      const iraqNow = getIraqTime(Date.now());
      let startDate = new Date(0);
      let endDate = new Date('2099-12-31');
      let isSpecificYear = false;
      let targetYear = iraqNow.getFullYear();

      if (dateFilter === 'custom' && customStartDate && customEndDate) {
          startDate = new Date(customStartDate);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(customEndDate);
          endDate.setHours(23, 59, 59, 999);
      } else if (dateFilter.length === 4 && !isNaN(parseInt(dateFilter))) {
          isSpecificYear = true;
          targetYear = parseInt(dateFilter);
          startDate = new Date(targetYear, 0, 1);
          endDate = new Date(targetYear, 11, 31, 23, 59, 59, 999);
      } else {
          switch (dateFilter) {
              case 'today':
                  startDate = new Date(iraqNow.getFullYear(), iraqNow.getMonth(), iraqNow.getDate());
                  endDate = new Date(iraqNow.getFullYear(), iraqNow.getMonth(), iraqNow.getDate(), 23, 59, 59, 999);
                  break;
              case 'week':
                  startDate = new Date(iraqNow.getFullYear(), iraqNow.getMonth(), iraqNow.getDate() - iraqNow.getDay());
                  break;
              case 'month':
                  startDate = new Date(iraqNow.getFullYear(), iraqNow.getMonth(), 1);
                  break;
              case 'year':
                  startDate = new Date(iraqNow.getFullYear(), 0, 1);
                  break;
              default:
                  startDate = new Date(0);
          }
      }

      const filteredOrders = allOrders.filter(order => {
          const orderDate = getIraqTime(order.created_at || order.date || Date.now());
          if (isSpecificYear) return orderDate.getFullYear() === targetYear;
          return orderDate >= startDate && orderDate <= endDate;
      });

      const filteredExpenses = allExpenses.filter(exp => {
          const expDate = getIraqTime(exp.expense_date || exp.created_at);
          if (isSpecificYear) return expDate.getFullYear() === targetYear;
          return expDate >= startDate && expDate <= endDate;
      });

      const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      
      const monthlyStats = monthNames.map(name => ({
        name, sales: 0, cost: 0, profit: 0, expenses: 0, netProfit: 0, orders: 0
      }));

      let totalSalesWithShipping = 0;
      let totalSalesNoShipping = 0;
      let totalCostAll = 0;
      let totalProfitAll = 0;
      let totalExpensesAll = 0;
      let successfulOrdersCount = 0;
      let pendingSalesTotal = 0;
      let pendingOrdersCount = 0;
      const productCounts = new Map();
      const governorateSales = new Map();

      // ✨ استخراج متوسط نسبة التكلفة للمتجر لاستخدامه في استنتاج تكلفة الطلبات القديمة
      let totalProductsCost = 0;
      let totalProductsPrice = 0;
      if (allProducts && allProducts.length > 0) {
          allProducts.forEach(p => {
              let c = parseFloat(p.cost_price || 0);
              let s = parseFloat(p.sale_price > 0 ? p.sale_price : (p.selling_price || 0));
              
              if (p.variants) {
                  let vList = [];
                  if (typeof p.variants === 'string') {
                      try { vList = JSON.parse(p.variants); } catch(e){}
                  } else if (Array.isArray(p.variants)) {
                      vList = p.variants;
                  }
                  if (vList.length > 0) {
                      const validVariants = vList.filter(v => parseFloat(v.cost_price) > 0);
                      if (validVariants.length > 0) {
                          c = validVariants.reduce((sum, v) => sum + parseFloat(v.cost_price || 0), 0) / validVariants.length;
                          s = validVariants.reduce((sum, v) => sum + parseFloat((v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : (v.selling_price || 0)), 0) / validVariants.length;
                      }
                  }
              }

              if (c > 0 && s > 0) {
                  totalProductsCost += c;
                  totalProductsPrice += s;
              }
          });
      }
      const storeCostRatio = totalProductsPrice > 0 ? (totalProductsCost / totalProductsPrice) : 0.65;

      const getSafeNumber = (...values) => {
          for (const val of values) {
              if (val !== null && val !== undefined && val !== '' && String(val).toLowerCase() !== 'null' && String(val).toLowerCase() !== 'undefined') {
                  const cleanVal = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '');
                  const num = parseFloat(cleanVal);
                  if (!isNaN(num) && num > 0) return num;
              }
          }
          return 0;
      };

      const getSafeCost = (...values) => {
          for (const val of values) {
              if (val !== null && val !== undefined && val !== '' && String(val).toLowerCase() !== 'null' && String(val).toLowerCase() !== 'undefined') {
                  const cleanVal = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '');
                  const num = parseFloat(cleanVal);
                  if (!isNaN(num) && num > 0) return num; // البحث عن أول تكلفة حقيقية أكبر من الصفر
              }
          }
          return 0;
      };

      const safeDate = (d) => {
          if (!d) return new Date();
          const parsed = new Date(d);
          return isNaN(parsed.getTime()) ? new Date() : parsed;
      };

      filteredOrders.forEach(order => {
        const status = (order.status || '').trim();
        const isSuccessful = status === 'تم استلام الطلب' || status === 'مكتمل' || status === 'تم التسليم';
        const isRejected = status === 'تم رفض الطلب' || status === 'ملغي' || status.includes('رفض');

        // حساب المبيعات المعلقة (للطلبات قيد التجهيز والتوصيل)
        if (!isSuccessful && !isRejected) {
            pendingSalesTotal += getSafeNumber(order.total_amount, order.total);
            pendingOrdersCount += 1;
        }

        // تجاهل الطلبات المرفوضة والملغية
        if (isRejected) return;

        // تحويل تاريخ الطلب إلى توقيت العراق لضمان الدقة في الإحصائيات الشهرية
        const validDate = safeDate(order.created_at || order.date || Date.now());
        let date = validDate;
        try {
            const iraqDateStr = validDate.toLocaleString("en-US", { timeZone: "Asia/Baghdad" });
            date = new Date(iraqDateStr);
        } catch(e) {}
        
        const monthIndex = date.getMonth();
        
        let orderTotal = getSafeNumber(order.total_amount, order.total);
        let orderCost = 0;
        let orderItemRevenue = 0;
        let hasFreeShippingProduct = false;
        
        const items = safeParseItems(order.items || order.cart || order.order_items || order.products);

        items.forEach(item => {
            let variantObj = item.variant;
            if (typeof variantObj === 'string') {
                try { variantObj = JSON.parse(variantObj); } catch(e) {}
            }
            let productObj = item.product;
            if (typeof productObj === 'string') {
                try { productObj = JSON.parse(productObj); } catch(e) {}
            }

            // التحقق من الشحن المجاني
            let pSet = productObj?.settings;
            if (typeof pSet === 'string') { try { pSet = JSON.parse(pSet); } catch(e){} }
            if (pSet && (pSet.free_shipping === true || pSet.free_shipping === 'true')) {
                hasFreeShippingProduct = true;
            }

            const productName = productObj?.name || item.product_name || item.name || '';
            const productId = String(productObj?.id || item.product_id || item.productId || item.id || '');
            const variantId = String(variantObj?.id || item.variant_id || item.variantId || '');
            const sku = String(variantObj?.sku || item.sku || productObj?.sku || item.product_sku || '');

            // البحث في المنتجات الحالية لتعويض أي نقص في التكلفة للطلبات القديمة
            let realCost = 0;
            let realPrice = 0;
            let realSale = 0;
            let productStillExists = false;
            if (allProducts && Array.isArray(allProducts) && allProducts.length > 0) {
                const realProduct = allProducts.find(p => String(p.id) === String(productId) || (p.name && productName && p.name.includes(productName)));
                if (realProduct) {
                    productStillExists = true;
                    let vList = [];
                    if (Array.isArray(realProduct.variants)) vList = realProduct.variants;
                    else if (typeof realProduct.variants === 'string') {
                        try { vList = JSON.parse(realProduct.variants); } catch(e){}
                    }
                    
                    const extVal = (val) => {
                        const num = parseFloat(String(val).replace(/,/g, '').replace(/[^\d.-]/g, ''));
                        return !isNaN(num) && num > 0 ? num : 0;
                    };

                    const matchedVariant = vList.find(v => String(v.id) === String(variantId) || (v.sku && sku && v.sku === sku));
                    if (matchedVariant) {
                        realCost = extVal(matchedVariant.cost_price);
                        realPrice = extVal(matchedVariant.selling_price);
                        realSale = extVal(matchedVariant.sale_price);
                    }
                    
                    if (!realCost && vList.length > 0) realCost = Math.max(0, ...vList.map(v => extVal(v.cost_price)));
                    if (!realCost) realCost = extVal(realProduct.cost_price);

                    if (!realPrice && vList.length > 0) realPrice = Math.max(0, ...vList.map(v => extVal(v.selling_price)));
                    if (!realPrice) realPrice = extVal(realProduct.selling_price);
                    
                    if (!realSale && vList.length > 0) realSale = Math.max(0, ...vList.map(v => extVal(v.sale_price)));
                    if (!realSale) realSale = extVal(realProduct.sale_price);
                }
            }

            // استخراج احتياطي أخير من الكائن ككل تحسباً لأي خطأ في هيكلة البيانات
            let deepCost = 0;
            let deepPrice = 0;
            try {
                const itemStr = JSON.stringify(item);
                const costMatch = itemStr.match(/"cost_price"\s*:\s*"?(\d+(\.\d+)?)"?/);
                if (costMatch) deepCost = parseFloat(costMatch[1]);
                if (!deepCost) {
                    const cMatch2 = itemStr.match(/"costPrice"\s*:\s*"?(\d+(\.\d+)?)"?/);
                    if (cMatch2) deepCost = parseFloat(cMatch2[1]);
                }
                
                const priceMatch = itemStr.match(/"price"\s*:\s*"?(\d+(\.\d+)?)"?/);
                if (priceMatch) deepPrice = parseFloat(priceMatch[1]);
            } catch(e) {}

            // ✅ إعطاء الأولوية لسعر التكلفة المحفوظ في الفاتورة (Historical Cost)
            const cost = getSafeCost(item.cost_price, item.costPrice, deepCost, realCost, variantObj?.cost_price, productObj?.cost_price, productObj?.variants?.[0]?.cost_price);
            
            const qty = parseInt(item.quantity) || 1;
            orderCost += (cost * qty);

            // ✅ إعطاء الأولوية لسعر البيع المحفوظ في الفاتورة (Historical Price)
            let price = getSafeNumber(item.price, deepPrice, realPrice, item.selling_price, variantObj?.selling_price, productObj?.selling_price, productObj?.variants?.[0]?.selling_price);
            let sale = getSafeNumber(variantObj?.sale_price, item.sale_price, realSale, productObj?.sale_price);
            if (sale > 0 && sale < price) {
                price = sale;
            }

            orderItemRevenue += (price * qty);
            
            // حساب المنتجات الأكثر مبيعاً (فقط للمنتجات التي لا تزال موجودة في المتجر)
            if (productStillExists) {
                const productImage = variantObj?.image_url || productObj?.image_url || item.image_url || item.image || 'https://placehold.co/50x50';
                const finalProductName = productName || 'منتج غير معروف';

                if (!['__proto__', 'constructor', 'prototype'].includes(finalProductName)) {
                    if (productCounts.has(finalProductName)) {
                        const current = productCounts.get(finalProductName);
                        current.count += qty;
                        if (current.image.includes('placehold') && !productImage.includes('placehold')) {
                            current.image = productImage;
                        }
                        productCounts.set(finalProductName, current);
                    } else {
                        productCounts.set(finalProductName, { count: qty, image: productImage, productId, variantId, sku });
                    }
                }
            }
        });

        // إنقاذ المبيعات في حال كان الطلب قديماً جداً وفشل جلب السعر
        if (orderItemRevenue === 0 && orderTotal > 0) {
            let assumedShipping = orderTotal > 5000 ? 5000 : 0;
            orderItemRevenue = orderTotal - assumedShipping;
        }

        // استخراج أجرة التوصيل بدقة أكبر لتشمل الكوبونات والشحن المجاني
        let shippingFee = 0;
        if (orderItemRevenue > 0) {
            let diff = orderTotal - orderItemRevenue;
            if (diff > 0) {
                // إذا كان الفرق أقل من 4000، فغالباً هو خصم كوبون وأجرة التوصيل الحقيقية هي 5000 كمتوسط
                if (diff < 4000 && order.couponCode) {
                    shippingFee = 5000;
                } else {
                    shippingFee = diff;
                }
            } else if (diff === 0) {
                shippingFee = 0; // إما شحن مجاني أو مشمول بالسعر
            } else {
                // إذا كان الإجمالي أقل من المنتجات (يوجد خصم/كوبون)
                if (hasFreeShippingProduct) {
                    shippingFee = 0;
                } else {
                    shippingFee = orderTotal > 5000 ? 5000 : 0;
                }
            }
        } else {
            // للطلبات القديمة التي لا تحتوي على أسعار مفصلة للمنتجات
            shippingFee = orderTotal > 5000 ? 5000 : 0;
        }
        
        // مبيعات بدون التوصيل = إجمالي المبيعات يطرح منها أجرة التوصيل
        let salesWithoutShipping = orderTotal - shippingFee;
        if (salesWithoutShipping < 0) salesWithoutShipping = 0;
        
        // ✨ إنقاذ تكلفة البضاعة للطلبات القديمة التي لم يتم جلب أسعارها أو منتجاتها
        if (orderCost === 0 && salesWithoutShipping > 0) {
            orderCost = Math.round(salesWithoutShipping * storeCostRatio);
        }

        // صافي الربح: الحساب الدقيق بناءً على الإيرادات الفعلية مطروحاً منها التكلفة
        // هذا يضمن أخذ الكوبونات والخصومات على مستوى الطلب بعين الاعتبار
        let profit = salesWithoutShipping - orderCost;
        if (profit < 0) profit = 0;

        // ⚠️ تجميع المبيعات والأرباح في الإحصائيات فقط للطلبات الناجحة (المستلمة)
        if (isSuccessful) {
            // تجميع المبيعات حسب المحافظات
            const govName = order.governorate || 'غير محدد';
            governorateSales.set(govName, (governorateSales.get(govName) || 0) + orderTotal);

            if (monthlyStats[monthIndex]) {
              monthlyStats[monthIndex].sales += orderTotal;
              monthlyStats[monthIndex].cost += orderCost;
              monthlyStats[monthIndex].profit += profit;
              monthlyStats[monthIndex].orders += 1;
            }
            
            totalSalesWithShipping += orderTotal;
            totalSalesNoShipping += salesWithoutShipping;
            totalCostAll += orderCost;
            totalProfitAll += profit;
            
            successfulOrdersCount += 1;
        }
      });

      // معالجة المصروفات وخصمها من الأشهر المقابلة
      filteredExpenses.forEach(exp => {
          if (!exp) return;
          const validDate = safeDate(exp.expense_date || exp.created_at || Date.now());
          let date = validDate;
          try {
              date = new Date(validDate.toLocaleString("en-US", { timeZone: "Asia/Baghdad" }));
          } catch(e) {}
          const monthIndex = date.getMonth();
          const amount = parseFloat(exp.amount) || 0;
          if (monthlyStats[monthIndex]) {
              monthlyStats[monthIndex].expenses += amount;
          }
          totalExpensesAll += amount;
      });

      // حساب الربح الصافي النهائي لكل شهر
      monthlyStats.forEach(stat => {
          stat.netProfit = stat.profit - stat.expenses;
      });

      // ترتيب واستخراج أعلى 5 منتجات مبيعاً
      const sortedProducts = Array.from(productCounts.entries())
          .map(([name, data]) => ({ 
              name, 
              count: data.count,
              image: data.image,
              productId: data.productId,
              variantId: data.variantId,
              sku: data.sku
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5);

      const activeData = monthlyStats.filter(m => m.orders > 0 || m.expenses > 0);
      const chartData = activeData.length > 0 ? activeData : monthlyStats.slice(0, 6);

      const GOV_COLORS = ['#3498db', '#2ecc71', '#9b59b6', '#f1c40f', '#e67e22', '#e74c3c', '#1abc9c', '#34495e', '#7f8c8d', '#d35400', '#c0392b', '#16a085', '#27ae60', '#2980b9', '#8e44ad', '#f39c12'];
      const govData = Array.from(governorateSales.entries())
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value)
          .map((item, index) => ({...item, color: GOV_COLORS[index % GOV_COLORS.length]}));

      return {
          salesData: chartData,
          topProducts: sortedProducts,
          govData,
          summary: {
            totalSalesWithShipping,
            totalSalesNoShipping,
            totalCost: totalCostAll,
            totalProfit: totalProfitAll,
            totalExpenses: totalExpensesAll,
            netProfit: totalProfitAll - totalExpensesAll,
            successfulOrdersCount,
            pendingSales: pendingSalesTotal,
            pendingOrdersCount: pendingOrdersCount,
          }
      };
  }, [allOrders, allProducts, allExpenses, dateFilter, customStartDate, customEndDate]);

  const { salesData, topProducts, summary, govData } = processedStats;

  if (loading) return <div className="container" style={{textAlign: 'center', padding: '50px'}}>جاري تحميل الإحصائيات...</div>;

  // استخراج جميع السنوات المتوفرة في قاعدة البيانات لإنشاء فلاتر مخصصة لكل سنة
  const availableYears = Array.from(new Set([
      new Date().getFullYear(), // إضافة السنة الحالية دائماً
      ...(Array.isArray(allOrders) ? allOrders : []).map(o => {
          const d = new Date(o.created_at || o.date || Date.now());
          return isNaN(d.getFullYear()) ? new Date().getFullYear() : d.getFullYear();
      })
  ])).sort((a, b) => b - a); // الترتيب من الأحدث للأقدم

  // دالة لعرض ملاحظات المصروفات بشكل منسق إذا كانت JSON
  const renderExpenseNotes = (noteStr) => {
      if (!noteStr) return '-';
      let decodedStr = String(noteStr).replace(/&quot;/g, '"').replace(/&#34;/g, '"');
      const notes = decodedStr.split(' | ');
      return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {notes.map((note, index) => {
                  let cleanNote = note;
                  try {
                      if (typeof cleanNote === 'string' && cleanNote.trim().startsWith('{')) {
                          const parsed = JSON.parse(cleanNote);
                          return (
                              <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '5px', paddingBottom: index < notes.length - 1 ? '8px' : '0', borderBottom: index < notes.length - 1 ? '1px dashed var(--border-color)' : 'none' }}>
                                  {parsed.supplier_account && <div style={{fontSize: '0.85rem', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '5px'}}><span style={{color: 'var(--text-secondary)'}}><FontAwesomeIcon icon={faUserTag} style={{opacity: 0.6}} /> الحساب:</span> <strong>{parsed.supplier_account}</strong></div>}
                                  {parsed.supplier_shipment_no && <div style={{fontSize: '0.85rem', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '5px'}}><span style={{color: 'var(--text-secondary)'}}><FontAwesomeIcon icon={faHashtag} style={{opacity: 0.6}} /> الشحنة:</span> <strong dir="ltr">{parsed.supplier_shipment_no}</strong></div>}
                                  {parsed.shipment_weight && <div style={{fontSize: '0.85rem', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '5px'}}><span style={{color: 'var(--text-secondary)'}}><FontAwesomeIcon icon={faWeightHanging} style={{opacity: 0.6}} /> الوزن:</span> <strong dir="ltr">{parsed.shipment_weight}</strong> <span style={{fontSize: '0.7rem', color: 'var(--text-secondary)'}}>كغم</span></div>}
                                  {parsed.general_note && <div style={{fontSize: '0.85rem', marginTop: '2px', color: 'var(--text-main)'}}>{parsed.general_note}</div>}
                              </div>
                          );
                      }
                  } catch (e) {}
                  return <div key={index} style={{ fontSize: '0.85rem', paddingBottom: index < notes.length - 1 ? '8px' : '0', borderBottom: index < notes.length - 1 ? '1px dashed var(--border-color)' : 'none' }}>{cleanNote}</div>;
              })}
          </div>
      );
  };

  return (
    <div className="container stats-page">
      <style>
        {`
          @media print {
            .admin-sidebar, .admin-mobile-header, .no-print { display: none !important; }
            .admin-content { margin: 0 !important; padding: 0 !important; width: 100% !important; background: #fff !important; }
            body { background-color: #fff !important; }
            .chart-container, .stat-card, .top-products-container { break-inside: avoid; box-shadow: none !important; border: 1px solid #ddd !important; }
          }

          /* --- تنسيق شاشة الحاسوب (تخطيط شبكي مرن يسمح بالتمرير الخارجي) --- */
          @media (min-width: 1024px) {
            .main-report-dashboard {
              display: flex;
              flex-direction: column;
              gap: 20px;
            }

            /* بطاقات الملخص: 4 أعمدة في صفين */
            .stats-summary-cards {
              display: grid !important;
              grid-template-columns: repeat(4, 1fr) !important;
              gap: 15px !important;
              margin-bottom: 0 !important;
            }
            
            .stat-card {
              padding: 15px !important;
            }
            
            .stat-card h3 {
              font-size: 0.95rem !important;
              margin-bottom: 8px !important;
            }

            .stat-card .stat-value {
              font-size: 1.5rem !important;
            }

            /* المخططات والمنتجات بجانب بعض */
            .charts-grid {
              display: flex;
              gap: 20px !important;
              align-items: stretch;
            }
            
            .chart-container {
              flex: 2;
              margin-bottom: 0 !important;
              display: flex;
              flex-direction: column;
              min-height: 400px; /* ضمان ارتفاع مناسب للرسم البياني */
            }
            
            .top-products-container {
              flex: 1;
              margin-bottom: 0 !important;
              display: flex;
              flex-direction: column;
              max-height: 460px; /* ليتناسب مع ارتفاع المخطط البياني */
            }
            
            .top-products-list {
              flex: 1;
              overflow-y: auto;
              padding-right: 5px;
              margin: 0;
              list-style: none;
            }

            /* تخصيص شكل شريط التمرير الداخلي ليكون أنيقاً */
            .top-products-list::-webkit-scrollbar { width: 6px; }
            .top-products-list::-webkit-scrollbar-track { background: #f1f1f1; border-radius: 10px; }
            .top-products-list::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
          }
        `}
      </style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
              <h2 style={{margin: 0}}>لوحة الأرباح والتقارير 📊</h2>
              <button onClick={() => window.print()} className="action-button no-print" style={{ backgroundColor: '#e74c3c', margin: 0, padding: '8px 15px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.95rem' }} title="تصدير التقرير كملف PDF للمحاسب">
                  <FontAwesomeIcon icon={faFilePdf} /> تصدير PDF للمحاسب
              </button>
          </div>
          <div className="tabs-container no-print" style={{ margin: 0, padding: '4px', backgroundColor: 'var(--bg-body)', border: 'none', boxShadow: 'none', width: 'auto' }}>
              <button
                  className={`tab-btn ${activeReportTab === 'main' ? 'active' : ''}`}
                  onClick={() => setActiveReportTab('main')}
              >
                  التقرير العام
              </button>
              <button
                  className={`tab-btn ${activeReportTab === 'shipments' ? 'active' : ''}`}
                  onClick={() => setActiveReportTab('shipments')}
              >
                  تقرير الشحنات
              </button>
          </div>
          <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <label style={{ fontWeight: 'bold', color: 'var(--text-secondary)' }}>تصفية الإحصائيات:</label>
              <select 
                  value={dateFilter} 
                  onChange={(e) => setDateFilter(e.target.value)}
                  style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', fontSize: '0.95rem', minWidth: '150px', color: 'var(--text-main)', outline: 'none', cursor: 'pointer' }}
              >
                  <option value="all">كل الأوقات</option>
                  <option value="today">أرباح اليوم فقط</option>
                  <option value="week">هذا الأسبوع</option>
                  <option value="month">هذا الشهر</option>
                  <option value="custom">تاريخ مخصص (من - إلى)</option>
                  {availableYears.map(year => (
                      <option key={year} value={year.toString()}>عام {year}</option>
                  ))}
              </select>
              
              {dateFilter === 'custom' && (
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <input 
                          type="date" 
                          value={customStartDate} 
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none' }}
                      />
                      <span style={{color: 'var(--text-secondary)'}}>-</span>
                      <input 
                          type="date" 
                          value={customEndDate} 
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          style={{ padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none' }}
                      />
                  </div>
              )}
          </div>
      </div>

      {activeReportTab === 'main' && (
        <div className="main-report-dashboard">
      {/* بطاقات ملخص سريع */}
      <div className="stats-summary-cards" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '30px'}}>
        
        

        <div className="stat-card" style={{backgroundColor: '#f5eef8', border: '1px solid #d2b4de', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#8e44ad', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faTrophy} /> صافي الربح (بعد المصروفات)</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#2c3e50'}}>{summary.netProfit.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>

        <div className="stat-card" style={{backgroundColor: '#eafaf1', border: '1px solid #a9dfbf', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#27ae60', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faChartLine} /> الربح الإجمالي (من المنتجات)</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#2c3e50'}}>{summary.totalProfit.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>

        <div className="stat-card" style={{backgroundColor: '#f4f6f7', border: '1px solid #bdc3c7', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#7f8c8d', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faChartLine} /> اجمالي المبيعات</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#2c3e50'}}>{summary.totalSalesWithShipping.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>
<div className="stat-card" style={{backgroundColor: '#fef5e7', border: '1px solid #f8c471', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#d35400', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faClock} /> المبيعات المعلقة </h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#e67e22'}}>{summary.pendingSales.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
          <p style={{margin: '5px 0 0 0', fontSize: '0.85rem', color: '#d35400'}}>{summary.pendingOrdersCount} طلب بانتظار الاستلام</p>
        </div>
        <div className="stat-card" style={{backgroundColor: '#ebf5fb', border: '1px solid #3498db', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#2980b9', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faShoppingCart} /> مبيعات بدون التوصيل</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#2c3e50'}}>{summary.totalSalesNoShipping.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>

        <div className="stat-card" style={{backgroundColor: '#e8f6f3', border: '1px solid #a3e4d7', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#16a085', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faBoxOpen} /> تكلفة البضاعة المباعة</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#117a65'}}>{summary.totalCost.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>

        <div className="stat-card" style={{backgroundColor: '#fdedec', border: '1px solid #f5b7b1', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#e74c3c', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faReceipt} /> إجمالي المصروفات</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#c0392b'}}>{summary.totalExpenses.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
        </div>

        <div className="stat-card" style={{backgroundColor: '#fef9e7', border: '1px solid #f1c40f', padding: '20px', borderRadius: '12px'}}>
          <h3 style={{color: '#f39c12', margin: '0 0 10px 0'}}><FontAwesomeIcon icon={faBoxOpen} /> الطلبات الناجحة</h3>
          <p className="stat-value" style={{fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#2c3e50'}}>{summary.successfulOrdersCount}</p>
        </div>

      </div>

      <div className="charts-grid" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '30px'}}>
        
        {/* رسم بياني للمبيعات والأرباح */}
        <div className="chart-container" style={{backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)', minHeight: '300px'}}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px dashed var(--border-color)', paddingBottom: '15px', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
            <h3 style={{ margin: 0, color: 'var(--text-main)' }}>
                {chartType === 'pie_gov' ? (
                    <><FontAwesomeIcon icon={faChartPie} style={{ marginLeft: '8px', color: '#8e44ad' }} /> توزيع المبيعات حسب المحافظات</>
                ) : 'تحليل المبيعات، المصروفات، والأرباح (شهرياً)'}
            </h3>
            <div className="no-print" style={{ display: 'flex', gap: '5px', backgroundColor: 'var(--hover-bg)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <button
                onClick={() => setChartType('area')}
                style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: chartType === 'area' ? 'var(--primary-color)' : 'transparent', color: chartType === 'area' ? 'white' : 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: chartType === 'area' ? 'bold' : 'normal', transition: 'all 0.2s' }}
              >
                مساحي
              </button>
              <button
                onClick={() => setChartType('bar')}
                style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: chartType === 'bar' ? 'var(--primary-color)' : 'transparent', color: chartType === 'bar' ? 'white' : 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: chartType === 'bar' ? 'bold' : 'normal', transition: 'all 0.2s' }}
              >
                أعمدة
              </button>
              <button
                onClick={() => setChartType('pie_gov')}
                style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: chartType === 'pie_gov' ? 'var(--primary-color)' : 'transparent', color: chartType === 'pie_gov' ? 'white' : 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: chartType === 'pie_gov' ? 'bold' : 'normal', transition: 'all 0.2s' }}
              >
                المحافظات
              </button>
            </div>
          </div>
          {chartType === 'pie_gov' && (!govData || govData.length === 0) ? (
              <p style={{textAlign: 'center', color: '#7f8c8d', marginTop: '100px'}}>لا توجد بيانات مبيعات كافية بعد.</p>
          ) : (
            <div style={{ flex: 1, minHeight: '320px', width: '100%', position: 'relative' }}>
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
              <AreaChart data={salesData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3498db" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3498db" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#e74c3c" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#e74c3c" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f39c12" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#f39c12" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorNetProfit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8e44ad" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#8e44ad" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                  <XAxis dataKey="name" tick={{fill: 'var(--text-secondary)'}} axisLine={{stroke: 'var(--border-color)'}} tickLine={{stroke: 'var(--border-color)'}} />
                  <YAxis tick={{fill: 'var(--text-secondary)'}} axisLine={{stroke: 'var(--border-color)'}} tickLine={{stroke: 'var(--border-color)'}} />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                  <Tooltip formatter={(value) => `${value.toLocaleString()} د.ع`} contentStyle={{backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', color: 'var(--text-main)', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} itemStyle={{fontWeight: 'bold'}} />
                <Legend />
                  <Area type="monotone" dataKey="sales" name="المبيعات" stroke="#3498db" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
                  <Area type="monotone" dataKey="cost" name="تكلفة المباع" stroke="#e74c3c" strokeWidth={2} fillOpacity={1} fill="url(#colorCost)" />
                  <Area type="monotone" dataKey="expenses" name="المصروفات" stroke="#f39c12" strokeWidth={2} fillOpacity={1} fill="url(#colorExpenses)" />
                  <Area type="monotone" dataKey="netProfit" name="الربح الصافي" stroke="#8e44ad" strokeWidth={2} fillOpacity={1} fill="url(#colorNetProfit)" />
              </AreaChart>
              ) : chartType === 'bar' ? (
                <BarChart data={salesData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{fill: 'var(--text-secondary)'}} axisLine={{stroke: 'var(--border-color)'}} tickLine={{stroke: 'var(--border-color)'}} />
                  <YAxis tick={{fill: 'var(--text-secondary)'}} axisLine={{stroke: 'var(--border-color)'}} tickLine={{stroke: 'var(--border-color)'}} />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                  <Tooltip formatter={(value) => `${value.toLocaleString()} د.ع`} contentStyle={{backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', color: 'var(--text-main)', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} itemStyle={{fontWeight: 'bold'}} cursor={{fill: 'var(--hover-bg)'}} />
                  <Legend />
                  <Bar dataKey="sales" name="المبيعات" fill="#3498db" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="cost" name="تكلفة المباع" fill="#e74c3c" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="expenses" name="المصروفات" fill="#f39c12" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="netProfit" name="الربح الصافي" fill="#8e44ad" radius={[4, 4, 0, 0]} maxBarSize={30} />
                </BarChart>
              ) : (
                <PieChart>
                  <Pie
                    data={govData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }) => percent > 0.04 ? `${name} ${(percent * 100).toFixed(0)}%` : ''}
                  >
                    {govData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `${value.toLocaleString()} د.ع`} contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} itemStyle={{fontWeight: 'bold'}} />
                </PieChart>
              )}
            </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* قائمة المنتجات الأكثر مبيعاً */}
        <div className="top-products-container" style={{backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)'}}>
          <h3 style={{borderBottom: '1px solid #eee', paddingBottom: '10px', marginBottom: '20px', color: '#e67e22'}}>
              <FontAwesomeIcon icon={faTrophy} /> الأكثر مبيعاً
          </h3>
          {topProducts.length > 0 ? (
              <ul className="top-products-list" style={{listStyle: 'none', padding: 0, margin: 0}}>
                  {topProducts.map((product, index) => {
                      let imgUrl = product.image;
                      if (!imgUrl || imgUrl.includes('placehold.co')) {
                          imgUrl = productsDict[`${product.productId}-${product.variantId}`] || productsDict[product.sku] || productsDict[product.variantId] || productsDict[product.productId] || 'https://placehold.co/50x50';
                      }
                      return (
                      <li key={index} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                          padding: '12px 15px', 
                          marginBottom: '10px', 
                          backgroundColor: 'var(--bg-body)', 
                          borderRadius: '8px',
                          borderLeft: index === 0 ? '4px solid #f1c40f' : (index === 1 ? '4px solid #bdc3c7' : (index === 2 ? '4px solid #cd7f32' : '4px solid #eee'))
                      }}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0}}>
                              <span style={{fontWeight: 'bold', color: 'var(--text-secondary)'}}>{index + 1}.</span>
                              <img src={sanitizeUrl(imgUrl)} alt={product.name} loading="lazy" style={{width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)', flexShrink: 0}} />
                              <span style={{fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '200px'}} title={product.name}>{product.name}</span>
                          </div>
                          <span style={{backgroundColor: '#eafaf1', color: '#27ae60', padding: '4px 10px', borderRadius: '20px', fontSize: '0.9rem', fontWeight: 'bold'}}>
                              {product.count} قطعة
                          </span>
                      </li>
                      );
                  })}
              </ul>
          ) : (
              <p style={{textAlign: 'center', color: '#7f8c8d', marginTop: '40px'}}>لا توجد بيانات مبيعات كافية بعد.</p>
          )}
        </div>

      </div>
        </div>
      )}

      {activeReportTab === 'shipments' && (
        <div className="shipments-report-container" style={{ animation: 'fadeInUp 0.4s ease' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', marginBottom: '10px' }}>
                <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}><FontAwesomeIcon icon={faTruck} /> تقرير حركة الشحنات والأرباح</h2>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px', backgroundColor: 'var(--bg-card)', padding: '10px 20px', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 2px 10px rgba(0,0,0,0.02)', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontWeight: 'bold', borderLeft: '1px solid var(--border-color)', paddingLeft: '15px' }}>
                        <FontAwesomeIcon icon={faFilter} /> تصفية سريعة
                    </div>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <label 
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', backgroundColor: showNoProfitShipmentsOnly ? '#e74c3c' : 'var(--hover-bg)', padding: '6px 16px', borderRadius: '20px', border: `1px solid ${showNoProfitShipmentsOnly ? '#c0392b' : 'var(--border-color)'}`, fontWeight: '600', color: showNoProfitShipmentsOnly ? '#fff' : 'var(--text-main)', transition: 'all 0.2s', userSelect: 'none', fontSize: '0.9rem' }}
                            onMouseOver={e => !showNoProfitShipmentsOnly && (e.currentTarget.style.borderColor = '#e74c3c')}
                            onMouseOut={e => !showNoProfitShipmentsOnly && (e.currentTarget.style.borderColor = 'var(--border-color)')}
                        >
                            <input 
                                type="checkbox" 
                                checked={showNoProfitShipmentsOnly} 
                                onChange={(e) => setShowNoProfitShipmentsOnly(e.target.checked)} 
                                style={{ display: 'none' }}
                            />
                            {showNoProfitShipmentsOnly && <FontAwesomeIcon icon={faCheckCircle} />}
                            شحنات لم تحقق أرباحاً
                        </label>
                        
                        <label 
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', backgroundColor: hideCompletedShipments ? '#3498db' : 'var(--hover-bg)', padding: '6px 16px', borderRadius: '20px', border: `1px solid ${hideCompletedShipments ? '#2980b9' : 'var(--border-color)'}`, fontWeight: '600', color: hideCompletedShipments ? '#fff' : 'var(--text-main)', transition: 'all 0.2s', userSelect: 'none', fontSize: '0.9rem' }}
                            onMouseOver={e => !hideCompletedShipments && (e.currentTarget.style.borderColor = '#3498db')}
                            onMouseOut={e => !hideCompletedShipments && (e.currentTarget.style.borderColor = 'var(--border-color)')}
                        >
                            <input 
                                type="checkbox" 
                                checked={hideCompletedShipments} 
                                onChange={(e) => setHideCompletedShipments(e.target.checked)} 
                                style={{ display: 'none' }}
                            />
                            {hideCompletedShipments && <FontAwesomeIcon icon={faCheckCircle} />}
                            إخفاء الشحنات المنتهية
                        </label>
                    </div>
                </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
                {shipmentsReport.filter(shipment => {
                    let show = true;
                    if (hideCompletedShipments) show = show && ((shipment.total_items_received || 0) - (shipment.total_items_sold || 0)) > 0;
                    if (showNoProfitShipmentsOnly) show = show && (shipment.actual_profit || 0) <= 0;
                    return show;
                }).map((shipment, idx) => {
                    const received = shipment.total_items_received || 0;
                    const sold = shipment.total_items_sold || 0;
                    const remainingItems = received - sold;
                    const profit = shipment.actual_profit || 0;
                    const sellPercentage = received > 0 ? Math.round((sold / received) * 100) : 0;
                    const isCompleted = sellPercentage >= 100 || (received > 0 && sold >= received);
                    const isExpanded = expandedShipmentId === shipment.id;
                    
                    // حسابات استرداد المصروفات وتكلفة البضاعة
                    const shipmentExpenses = allExpenses.filter(e => e.tracking_code === shipment.tracking_code);
                    const expenseAmount = shipmentExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
                    const expectedCost = Number(shipment.expected_cost || 0);
                    const actualRevenue = Number(shipment.actual_revenue || 0);
                    
                    // استرداد المصروفات
                    const expenseRecoveryPercentage = expenseAmount > 0 ? Math.min(Math.round((actualRevenue / expenseAmount) * 100), 100) : (actualRevenue > 0 ? 100 : 0);
                    const isExpenseRecovered = actualRevenue >= expenseAmount;
                    
                    // استرداد تكلفة البضاعة
                    const costRecoveryPercentage = expectedCost > 0 ? Math.min(Math.round((actualRevenue / expectedCost) * 100), 100) : (actualRevenue > 0 ? 100 : 0);
                    const isCostRecovered = actualRevenue >= expectedCost;
                    
                    return (
                        <div key={idx} style={{ backgroundColor: isCompleted ? 'var(--hover-bg)' : 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', overflow: 'hidden', transition: 'all 0.3s ease' }}>
                            {/* Header Bar */}
                            <div 
                                onClick={() => setExpandedShipmentId(isExpanded ? null : shipment.id)}
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '15px 20px', cursor: 'pointer', flexWrap: 'wrap', gap: '15px', opacity: isCompleted ? 0.8 : 1 }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '15px', minWidth: '200px' }}>
                                    <div style={{ width: '45px', height: '45px', backgroundColor: isCompleted ? '#e5e7eb' : '#f4ecf7', color: isCompleted ? '#6b7280' : '#8e44ad', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>
                                        <FontAwesomeIcon icon={faTruck} />
                                    </div>
                                    <div>
                                        <div style={{ fontFamily: 'monospace', fontWeight: '900', color: isCompleted ? 'var(--text-secondary)' : 'var(--text-main)', fontSize: '1.15rem', letterSpacing: '1px', marginBottom: '4px' }}>{shipment.tracking_code}</div>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}><FontAwesomeIcon icon={faClock} /> {new Date(shipment.created_at).toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad' })}</div>
                                    </div>
                                </div>
                                
                                <div style={{ flex: '1 1 200px', maxWidth: '400px' }}>
                                    <div style={{ marginBottom: '12px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px', color: 'var(--text-secondary)', fontWeight: 'bold' }}>
                                            <span>نسبة البيع</span>
                                            <span style={{ color: isCompleted ? '#6b7280' : 'var(--primary-color)' }}>{sellPercentage}%</span>
                                        </div>
                                        <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: `${Math.min(sellPercentage, 100)}%`, height: '100%', backgroundColor: isCompleted ? '#9ca3af' : 'var(--primary-color)', transition: 'width 0.5s ease' }}></div>
                                        </div>
                                    </div>
                                    <div style={{ marginBottom: '12px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px', color: 'var(--text-secondary)', fontWeight: 'bold' }}>
                                            <span style={{ color: isExpenseRecovered ? '#27ae60' : '#d68910', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <FontAwesomeIcon icon={isExpenseRecovered ? faCheckCircle : faClock} />
                                                {isExpenseRecovered ? 'تم استرداد المصروفات' : 'جاري استرداد المصروفات'}
                                            </span>
                                            <span style={{ color: isExpenseRecovered ? '#27ae60' : '#d68910' }}>{expenseRecoveryPercentage}%</span>
                                        </div>
                                        <div style={{ width: '100%', height: '6px', backgroundColor: isExpenseRecovered ? '#d4efdf' : '#fcf3cf', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: `${expenseRecoveryPercentage}%`, height: '100%', backgroundColor: isExpenseRecovered ? '#27ae60' : '#f39c12', transition: 'width 0.8s ease-in-out' }}></div>
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px', color: 'var(--text-secondary)', fontWeight: 'bold' }}>
                                            <span style={{ color: isCostRecovered ? '#27ae60' : '#9b59b6', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <FontAwesomeIcon icon={isCostRecovered ? faCheckCircle : faClock} />
                                                {isCostRecovered ? 'تم استرداد تكلفة البضاعة' : 'جاري استرداد التكلفة'}
                                            </span>
                                            <span style={{ color: isCostRecovered ? '#27ae60' : '#9b59b6' }}>{costRecoveryPercentage}%</span>
                                        </div>
                                        <div style={{ width: '100%', height: '6px', backgroundColor: isCostRecovered ? '#d4efdf' : '#f4ebf7', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{ width: `${costRecoveryPercentage}%`, height: '100%', backgroundColor: isCostRecovered ? '#27ae60' : '#9b59b6', transition: 'width 0.8s ease-in-out' }}></div>
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button onClick={(e) => { e.stopPropagation(); setSelectedShipment(shipment); }} className="action-btn-icon view" title="عرض التفاصيل والمنتجات" style={{ margin: 0, width: '36px', height: '36px' }}>
                                        <FontAwesomeIcon icon={faEye} />
                                    </button>
                                    <button onClick={(e) => { e.stopPropagation(); handleDeleteShipment(shipment.id); }} className="action-btn-icon delete" title="حذف الشحنة" style={{ margin: 0, width: '36px', height: '36px' }}>
                                        <FontAwesomeIcon icon={faTrash} />
                                    </button>
                                    <div style={{ width: '30px', display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', marginLeft: '10px', fontSize: '1.1rem' }}>
                                        <FontAwesomeIcon icon={isExpanded ? faChevronUp : faChevronDown} />
                                    </div>
                                </div>
                            </div>

                            {/* Expanded Body */}
                            {isExpanded && (
                                <div style={{ padding: '20px', borderTop: '1px dashed var(--border-color)', backgroundColor: 'var(--bg-card)' }}>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
                                        <div style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faBoxOpen} /> البضاعة المستلمة</span>
                                            <span style={{ fontWeight: '900', fontSize: '1.25rem', color: 'var(--text-main)' }}>{received} <span style={{fontSize: '0.8rem', fontWeight: 'normal', color: 'var(--text-secondary)'}}>قطعة</span></span>
                                        </div>
                                        <div style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faShoppingCart} /> مباع / متبقي</span>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '900', fontSize: '1.25rem' }}>
                                                <span style={{ color: '#27ae60' }} title="المباع">{sold}</span>
                                                <span style={{ color: 'var(--border-color)', fontSize: '1rem' }}>|</span>
                                                <span style={{ color: '#3498db' }} title="المتبقي">{remainingItems}</span>
                                            </div>
                                        </div>
                                        <div style={{ backgroundColor: '#fff5f5', padding: '15px', borderRadius: '12px', border: '1px solid #ffe3e3', display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: '0.85rem', color: '#e74c3c', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faReceipt} /> المصروفات</span>
                                            <span style={{ fontWeight: '900', fontSize: '1.15rem', color: '#c0392b' }}>{calculatedExpenseAmount.toLocaleString()} <span style={{fontSize: '0.75rem', fontWeight: 'normal'}}>د.ع</span></span>
                                        </div>
                                        <div style={{ backgroundColor: '#f4f6f7', padding: '15px', borderRadius: '12px', border: '1px solid #e5e8e8', display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: '0.85rem', color: '#555', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faFileInvoiceDollar} /> تكلفة البضاعة</span>
                                            <span style={{ fontWeight: '900', fontSize: '1.15rem', color: '#333' }}>{Number(shipment.expected_cost || 0).toLocaleString()} <span style={{fontSize: '0.75rem', fontWeight: 'normal'}}>د.ع</span></span>
                                        </div>
                                        <div style={{ backgroundColor: profit > 0 ? '#eafaf1' : '#fdedec', padding: '15px', borderRadius: '12px', border: `1px solid ${profit > 0 ? '#a9dfbf' : '#f5b7b1'}`, display: 'flex', flexDirection: 'column', gridColumn: '1 / -1' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                                <div>
                                                    <span style={{ fontSize: '0.85rem', color: profit > 0 ? '#27ae60' : '#e74c3c', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faTrophy} /> الربح الصافي للمباع</span>
                                                    <span style={{ fontWeight: '900', fontSize: '1.4rem', color: profit > 0 ? '#27ae60' : '#e74c3c' }}>
                                                        {profit > 0 ? '+' : ''}{profit.toLocaleString()} <span style={{fontSize: '0.8rem', fontWeight: 'normal'}}>د.ع</span>
                                                    </span>
                                                </div>
                                                <div style={{ textAlign: 'left', backgroundColor: 'rgba(255,255,255,0.5)', padding: '10px', borderRadius: '8px' }}>
                                                    <span style={{ fontSize: '0.8rem', color: '#2980b9', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 'bold' }}><FontAwesomeIcon icon={faChartLine} /> إيرادات المباع الفعلي</span>
                                                    <span style={{ fontWeight: '900', fontSize: '1.1rem', color: '#2471a3' }}>{Number(shipment.actual_revenue || 0).toLocaleString()} <span style={{fontSize: '0.7rem', fontWeight: 'normal'}}>د.ع</span></span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div style={{ backgroundColor: 'var(--bg-body)', padding: '12px 15px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '15px' }}>
                                        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faMoneyBillWave} style={{color: '#f39c12'}}/> إيرادات المتبقي المتوقعة:</span>
                                        <span style={{ fontWeight: '900', color: '#f39c12', fontSize: '1.1rem' }}>{Number(shipment.expected_remaining_revenue || 0).toLocaleString()} <span style={{fontSize: '0.8rem'}}>د.ع</span></span>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
                {shipmentsReport.filter(shipment => {
                    let show = true;
                    if (hideCompletedShipments) show = show && ((shipment.total_items_received || 0) - (shipment.total_items_sold || 0)) > 0;
                    if (showNoProfitShipmentsOnly) show = show && (shipment.actual_profit || 0) <= 0;
                    return show;
                }).length === 0 && (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
                        <FontAwesomeIcon icon={faBoxOpen} style={{ fontSize: '3rem', color: 'var(--text-secondary)', marginBottom: '15px', opacity: 0.5 }} />
                        <p style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-secondary)' }}>لا توجد بيانات شحنات لعرضها حالياً.</p>
                    </div>
                )}
            </div>

            {/* نافذة تفاصيل الشحنة */}
            <KidaModal isOpen={!!selectedShipment} onClose={() => setSelectedShipment(null)} title={`تفاصيل الشحنة: ${selectedShipment?.tracking_code}`} icon={faBoxOpen} maxWidth="900px">
                {selectedShipment && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                <h4 style={{ margin: '0 0 10px 0', color: 'var(--primary-color)' }}><FontAwesomeIcon icon={faReceipt} /> معلومات المصروفات (التكلفة)</h4>
                                <p style={{ margin: '5px 0' }}><strong>مصروفات الشحنة:</strong> {allExpenses.filter(e => e.tracking_code === selectedShipment.tracking_code).reduce((sum, e) => sum + (Number(e.amount) || 0), 0).toLocaleString()} د.ع</p>
                                <p style={{ margin: '5px 0' }}><strong>التصنيف:</strong> {selectedShipment.expense_category ? selectedShipment.expense_category.replace(/\+/g, ', ') : '-'}</p>
                                <div style={{ margin: '10px 0 0 0' }}>
                                    <strong style={{ display: 'block', marginBottom: '8px' }}>ملاحظات المصروف:</strong>
                                    <div style={{ backgroundColor: 'var(--bg-body)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                        {renderExpenseNotes(selectedShipment.expense_note)}
                                    </div>
                                </div>
                            </div>
                            <div style={{ flex: 1, backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                <h4 style={{ margin: '0 0 10px 0', color: '#27ae60' }}><FontAwesomeIcon icon={faChartLine} /> ملخص الأرباح (الحالي)</h4>
                                <p style={{ margin: '5px 0' }}><strong>تكلفة البضاعة المستلمة:</strong> {Number(selectedShipment.expected_cost || 0).toLocaleString()} د.ع</p>
                                <p style={{ margin: '5px 0' }}><strong>إيرادات المباع الفعلي:</strong> {Number(selectedShipment.actual_revenue || 0).toLocaleString()} د.ع</p>
                                <p style={{ margin: '5px 0', fontSize: '1.1rem' }}><strong>الربح الصافي للمباع:</strong> <span style={{ color: selectedShipment.actual_profit > 0 ? '#27ae60' : '#e74c3c', fontWeight: 'bold' }}>{Number(selectedShipment.actual_profit || 0).toLocaleString()} د.ع</span></p>
                            </div>
                        </div>
                        
                        <h4 style={{ margin: '10px 0 10px 0', color: 'var(--text-main)' }}>📦 تفاصيل دفعات الوصول:</h4>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            {Object.entries(groupedShipmentItems).map(([date, items], gIdx) => (
                                <div key={gIdx}>
                                    <div style={{ backgroundColor: 'var(--hover-bg)', padding: '10px 15px', borderRadius: '12px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px', borderRight: '5px solid var(--primary-color)', boxShadow: '0 2px 5px rgba(0,0,0,0.02)' }}>
                                        <FontAwesomeIcon icon={faClock} style={{ opacity: 0.6 }} />
                                        <strong style={{ fontSize: '0.95rem' }}>دفعة استلام بتاريخ: {date}</strong>
                                    </div>
                                    <div className="table-responsive" style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', boxShadow: 'none' }}>
                                        <table className="admin-product-table" style={{ fontSize: '0.85rem', width: '100%', tableLayout: 'auto', minWidth: 'unset' }}>
                                        <thead>
                                            <tr>
                                                <th>المنتج / المتغيرات</th>
                                                <th>المستلم</th>
                                                <th>المتبقي</th>
                                                <th>التكلفة</th>
                                                <th>البيع</th>
                                                <th style={{ width: '80px' }}>إجراءات</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item, idx) => {
                                        const remaining = item.quantity - item.sold_quantity;
                                        const profitPerItem = item.selling_price - item.cost_price;
                                        
                                        let productName = item.product_name || 'منتج غير معروف';
                                        let variantDetails = item.variant_details || '';
                                        if (variantDetails === 'null' || variantDetails === 'undefined') variantDetails = '';
                                        let sku = item.sku || '';
                                        const vId = item.variant_id || item.variantId;

                                        if (allProducts.length > 0 && vId) {
                                            for (const p of allProducts) {
                                                let vList = Array.isArray(p.variants) ? p.variants : [];
                                                if (typeof p.variants === 'string') { try { vList = JSON.parse(p.variants); } catch(e){} }
                                                
                                                const v = vList.find(val => String(val.id) === String(vId));
                                                if (v) {
                                                    if (!item.product_name) productName = p.name;
                                                    if (!item.sku) sku = v.sku;
                                                    if (!variantDetails) {
                                                        let attrs = v.attributes;
                                                        if (typeof attrs === 'string') { try { attrs = JSON.parse(attrs); } catch(e){ attrs = []; } }
                                                        variantDetails = (Array.isArray(attrs) && attrs.length > 0) ? attrs.map(a => typeof a === 'object' ? (a.value || '') : a).join(' - ') : 'الافتراضي';
                                                    }
                                                    break;
                                                }
                                            }
                                        }
                                        if (!variantDetails) variantDetails = 'الافتراضي';

                                        return (
                                        <tr key={idx}>
                                            <td>
                                                 <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                    {item.image_url ? (
                                                        <img 
                                                            src={sanitizeUrl(item.image_url)} 
                                                            alt={productName} 
                                                            onClick={() => setEnlargedImage(item.image_url)}
                                                            style={{ 
                                                                width: '45px', 
                                                                height: '45px', 
                                                                objectFit: 'cover', 
                                                                borderRadius: '8px',
                                                                border: '1px solid #e5e7eb',
                                                                backgroundColor: '#f9fafb',
                                                                cursor: 'zoom-in'
                                                            }}
                                                            onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/45x45?text=No+Img'; }}
                                                        />
                                                    ) : (
                                                        <div style={{ width: '45px', height: '45px', borderRadius: '8px', backgroundColor: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', border: '1px solid #e5e7eb' }}>📦</div>
                                                    )}
                                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                        <div style={{ fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '2px', lineHeight: '1.4' }}>
                                                            {productName} 
                                                            {variantDetails && variantDetails !== 'الافتراضي' && <span style={{ fontWeight: 'normal', color: '#3498db', marginRight: '5px' }}>({variantDetails})</span>}
                                                        </div>
                                                        {sku && <span className="sku-tag" style={{ fontSize: '0.7rem' }}>{sku}</span>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ fontWeight: '900', textAlign: 'center' }}>{item.quantity}</td>
                                            <td style={{ color: '#3498db', fontWeight: 'bold', textAlign: 'center' }}>{remaining}</td>
                                            <td style={{ textAlign: 'center' }}>{Number(item.cost_price).toLocaleString()}</td>
                                            <td style={{ textAlign: 'center' }}>{Number(item.selling_price).toLocaleString()}</td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '5px' }}>
                                                    <button onClick={() => handleEditShipmentItem(item)} className="action-btn-icon edit" style={{ width: '28px', height: '28px', fontSize: '0.8rem' }} title="تعديل"><FontAwesomeIcon icon={faEdit} /></button>
                                                    <button onClick={() => handleDeleteShipmentItem(item.id)} className="action-btn-icon delete" style={{ width: '28px', height: '28px', fontSize: '0.8rem' }} title="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                        )})}
                                        </tbody>
                                    </table>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </KidaModal>

            {/* نافذة تكبير الصورة (Lightbox Overlay) */}
            {enlargedImage && (
                <div className="lightbox-overlay" onClick={() => setEnlargedImage(null)} style={{ zIndex: 9999 }}>
                    <span className="lightbox-close" onClick={() => setEnlargedImage(null)}>&times;</span>
                    <img src={sanitizeUrl(enlargedImage)} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="Enlarged" />
                </div>
            )}
        </div>
      )}
    </div>
  );
};

export default StatsPage;