import React, { useState, useEffect } from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserEdit, faBoxOpen, faSave, faTimes, faClock, faCog, faTruck, faCheckCircle, faBan } from '@fortawesome/free-solid-svg-icons';
import { getBaghdadTime } from './helpers.js';
import { LazyMotion, m, AnimatePresence } from 'framer-motion';
const loadFramerFeatures = () => import('framer-motion').then(res => res.domAnimation);

const AccountPage = () => {
  const getOrderTotal = (o) => {
      if (!o) return 0;
      const val = o.total_amount ?? o.total ?? o.totalAmount;
      if (val !== undefined && val !== null && val !== '') {
          const clean = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '');
          const num = parseFloat(clean);
          if (!isNaN(num)) return num;
      }
      const items = o.parsedItems || o.items || o.cart || o.order_items || o.products || [];
      let sum = 0;
      if (Array.isArray(items)) {
          items.forEach(i => {
              const p = i.variant?.sale_price > 0 && i.variant?.sale_price < i.variant?.selling_price ? i.variant.sale_price : (i.variant?.selling_price || i.price || 0);
              sum += Number(p) * (i.quantity || 1);
          });
      }
      return sum > 0 ? sum + 5000 : 0;
  };

  // حالة حفظ بيانات المستخدم
  const [customerData, setCustomerData] = useState({
    customerNumber: '',
    governorate: '',
    landmark: ''
  });
  
  const [isEditing, setIsEditing] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);

  // جلب البيانات عند فتح الصفحة
  useEffect(() => {
    const savedData = JSON.parse(localStorage.getItem('customerData') || '{}');
    if (savedData.customerNumber) {
      setCustomerData({
        customerNumber: savedData.customerNumber || '',
        governorate: savedData.governorate || '',
        landmark: savedData.landmark || ''
      });
      fetchOrders(savedData.customerNumber);
    }
  }, []);

  // دالة لجلب الطلبات السابقة بناءً على رقم الهاتف
  const fetchOrders = async (phone) => {
    if (!phone) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/track?phone=${phone}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (error) {
      console.error("Error fetching orders:", error);
    } finally {
      setLoading(false);
    }
  };

  // دالة لحفظ العنوان
  const handleSave = () => {
    localStorage.setItem('customerData', JSON.stringify(customerData));
    setIsEditing(false);
    if (customerData.customerNumber) {
      fetchOrders(customerData.customerNumber);
    }
    alert('تم حفظ وتحديث بيانات العنوان بنجاح ✅');
  };

  // دالة ذكية لرسم شريط التقدم المرئي بناءً على حالة الطلب
  const renderOrderProgress = (status) => {
    const steps = [
        { id: 'pending', label: 'تأكيد الطلب', icon: faClock },
        { id: 'processing', label: 'قيد التجهيز', icon: faCog },
        { id: 'handed_over', label: 'شركة التوصيل', icon: faBoxOpen },
        { id: 'shipping', label: 'في الطريق', icon: faTruck },
        { id: 'completed', label: 'تم الاستلام', icon: faCheckCircle }
    ];

    let currentIndex = 0;
    if (status === 'تم استلام الطلب') currentIndex = 4;
    else if (status === 'الطلب بطريقه لك') currentIndex = 3;
    else if (status === 'تم تسليم لشركة التوصيل') currentIndex = 2;
    else if (status === 'الطلب قيد التجهيز') currentIndex = 1;
    else if (status === 'بانتظار التأكيد') currentIndex = 0;
    else return (
        <div style={{ padding: '15px', backgroundColor: '#fef2f2', color: '#dc2626', borderRadius: '12px', textAlign: 'center', fontWeight: 'bold', marginTop: '20px', border: '1px dashed #fecaca' }}>
            <FontAwesomeIcon icon={faBan} style={{ marginLeft: '8px', fontSize: '1.2rem' }} />
            {status || 'تم رفض الطلب أو إلغاؤه'}
        </div>
    );

    return (
        <div className="order-tracking-progress" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '35px', marginBottom: '15px', position: 'relative' }}>
            {steps.map((step, index) => {
                const isCompleted = index <= currentIndex;
                const isCurrent = index === currentIndex;
                return (
                    <div key={step.id} className="tracking-step-item">
                        {index < steps.length && index > 0 && (
                            <div className="tracking-connector" style={{ backgroundColor: isCompleted ? 'var(--primary-color)' : 'var(--border-color)' }}></div>
                        )}
                        <div 
                            className="tracking-icon-circle"
                            style={{ 
                            backgroundColor: isCompleted ? 'var(--primary-color)' : 'var(--bg-card)', 
                            color: isCompleted ? '#fff' : '#9ca3af',
                            borderColor: isCompleted ? 'var(--primary-color)' : 'var(--border-color)',
                            animation: isCurrent ? 'pulse-tracking 2s infinite' : 'none'
                            }}>
                            <FontAwesomeIcon icon={step.icon} />
                        </div>
                        <span className="tracking-step-label" style={{ color: isCompleted ? 'var(--primary-color)' : '#9ca3af' }}>
                            {step.label}
                        </span>
                    </div>
                );
            })}
        </div>
    );
  };

  return (
    <div className="container account-page" style={{ padding: '40px 20px', minHeight: '60vh' }}>
      <h1 style={{ textAlign: 'center', marginBottom: '40px' }}>حسابي الشخصي</h1>

      {/* قسم تعديل العنوان والبيانات */}
      <div className="account-section settings-card" style={{ marginBottom: '40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
          <h2>تفاصيل العنوان والاتصال</h2>
          {!isEditing ? (
            <button className="action-button edit" onClick={() => setIsEditing(true)}>
              <FontAwesomeIcon icon={faUserEdit} /> تعديل البيانات
            </button>
          ) : (
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="action-button view" style={{ backgroundColor: '#28a745' }} onClick={handleSave}>
                <FontAwesomeIcon icon={faSave} /> حفظ
              </button>
              <button className="action-button delete" onClick={() => setIsEditing(false)}>
                <FontAwesomeIcon icon={faTimes} /> إلغاء
              </button>
            </div>
          )}
        </div>

        <div className="checkout-form" style={{ padding: '20px', boxShadow: 'none', border: 'none', marginTop: '10px', backgroundColor: 'transparent' }}>
          <div className="form-group">
            <label>رقم الهاتف (المستخدم لتتبع الطلبات):</label>
            <input
              type="tel"
              value={customerData.customerNumber}
              onChange={(e) => setCustomerData({ ...customerData, customerNumber: e.target.value })}
              disabled={!isEditing}
              placeholder="مثال: 07XXXXXXXXX"
            />
          </div>
          <div className="form-group">
            <label>المحافظة:</label>
            <input
              type="text"
              value={customerData.governorate}
              onChange={(e) => setCustomerData({ ...customerData, governorate: e.target.value })}
              disabled={!isEditing}
              placeholder="أدخل محافظتك"
            />
          </div>
          <div className="form-group">
            <label>العنوان بالتفصيل (أقرب نقطة دالة):</label>
            <textarea
              value={customerData.landmark}
              onChange={(e) => setCustomerData({ ...customerData, landmark: e.target.value })}
              disabled={!isEditing}
              rows="3"
              placeholder="أدخل عنوانك الكامل مع أقرب نقطة دالة"
            />
          </div>
        </div>
      </div>

      {/* قسم الطلبات السابقة */}
      <div className="account-section">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FontAwesomeIcon icon={faBoxOpen} /> الطلبات التي تمت
        </h2>
        
        {loading ? (
          <p style={{ textAlign: 'center', padding: '20px' }}>جاري تحميل الطلبات...</p>
        ) : orders.length > 0 ? (
          <div className="orders-list" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <LazyMotion features={loadFramerFeatures}>
              <AnimatePresence>
            {orders.map(order => (
              <m.div 
                key={order.id} 
                className="order-card boutique-order-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <div className="order-header" style={{ borderBottom: 'none', marginBottom: 0, paddingBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <span className="order-id" style={{ fontSize: '1.2rem', backgroundColor: 'var(--hover-bg)', padding: '6px 16px', borderRadius: '12px', color: 'var(--text-main)' }}>طلب #{order.id}</span>
                    <span className="order-date" style={{ color: 'var(--text-secondary)' }}>
                      {getBaghdadTime(order.created_at, 'ar-date')}
                    </span>
                  </div>
                <div style={{ fontSize: '1.4rem', fontWeight: '900', color: 'var(--primary-color)' }}>
                  {getOrderTotal(order).toLocaleString()} <span style={{ fontSize: '1rem' }}>د.ع</span>
                  </div>
                </div>

                {/* شريط التقدم المرئي */}
                {renderOrderProgress(order.status)}

              </m.div>
            ))}
              </AnimatePresence>
            </LazyMotion>
          </div>
        ) : (
          <div className="no-products-message">
            <p>لا توجد طلبات سابقة مرتبطة برقم الهاتف المُدخل.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AccountPage;