// t:\KIDAPro\client\src\RegistrantsPage.jsx
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './App.css';
import LoadingSpinner from './LoadingSpinner.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUsers, faSearch, faBan, faUnlock, faFileExcel, faMoneyBillWave, faTimes, faShoppingBag, faExternalLinkAlt } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import KidaSwal from './swalUtils.js';
import KidaModal from './components/KidaModal.jsx';
import { toast } from 'react-toastify';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const RegistrantsPage = () => {
    const [customers, setCustomers] = useState([]);
    const [allOrders, setAllOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [sortBy, setSortBy] = useState('date'); // 'date' | 'spent'
    const [selectedCustomerPhone, setSelectedCustomerPhone] = useState(null);

    useEffect(() => {
        fetchCustomers();
    }, []);

    const fetchCustomers = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            // 1. جلب قائمة الزبائن المحظورين أو المسجلين فعلياً من الباك إند
            let backendCustomers = [];
            try {
                const res = await fetch('/api/customers', { headers: { 'Authorization': `Bearer ${token}` } });
                if (res.ok) {
                    const data = await res.json();
                    backendCustomers = Array.isArray(data) ? data : (data.customers || []);
                }
            } catch (e) {}

            // 2. جلب الطلبات لاستخراج جميع الزبائن الذين طلبوا (حتى لو لم يُسجلوا كعملاء في الباك إند)
            const response = await fetch('/api/orders', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.ok) {
                const data = await response.json();
                const orders = Array.isArray(data) ? data : (data.orders || []);
                setAllOrders(orders);
                
                const customersMap = new Map();

                // تعبئة البيانات القادمة من الباك إند أولاً لمعرفة حالة الحظر
                backendCustomers.forEach(c => {
                    if (c.phone) {
                        customersMap.set(c.phone, { ...c, orderCount: 0, totalSpent: 0, lastOrderDate: new Date(0) });
                    }
                });

                // استخراج ودمج معلومات الزبائن من الطلبات
                orders.forEach(order => {
                    const phone = order.customerNumber || order.customer_phone;
                    if (!phone) return;
                    
                    const orderDate = new Date(order.created_at || order.date || Date.now());
                    const orderAmount = parseFloat(order.total_amount || order.total || 0);
                    // تجاهل الطلبات المرفوضة والملغية من حساب إجمالي المشتريات
                    const isRejected = order.status === 'تم رفض الطلب' || order.status?.includes('رفض') || order.status === 'ملغي';
                    const validAmount = isRejected ? 0 : orderAmount;
                    
                    if (!customersMap.has(phone)) {
                        customersMap.set(phone, {
                            phone: phone,
                            governorate: order.governorate || 'غير محدد',
                            address: order.landmark || 'غير محدد',
                            date: orderDate.toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad' }),
                            orderCount: 1,
                            totalSpent: validAmount,
                            isBlocked: false,
                            lastOrderDate: orderDate
                        });
                    } else {
                        const existing = customersMap.get(phone);
                        existing.orderCount += 1;
                        existing.totalSpent += validAmount;
                        if (orderDate > existing.lastOrderDate) {
                            existing.lastOrderDate = orderDate;
                            // تحديث العنوان لآخر عنوان استخدمه الزبون
                            if (order.governorate) existing.governorate = order.governorate;
                            if (order.landmark) existing.address = order.landmark;
                        }
                    }
                });

                // تحويل القاموس إلى مصفوفة وترتيبها حسب الأحدث
                const uniqueCustomers = Array.from(customersMap.values()).sort((a, b) => b.lastOrderDate - a.lastOrderDate);
                setCustomers(uniqueCustomers);
            }
        } catch (error) {
            console.error("Error fetching customers:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleBlockToggle = async (phone, isBlocked) => {
        const action = isBlocked ? 'unblock' : 'block';
        const confirmMsg = isBlocked 
            ? 'هل أنت متأكد من إلغاء حظر هذا الرقم؟' 
            : 'هل أنت متأكد من حظر هذا الرقم؟ لن يتمكن من الطلب مرة أخرى.';
        
        const result = await KidaSwal.fire({
            title: isBlocked ? 'إلغاء الحظر؟' : 'حظر الزبون؟',
            text: confirmMsg,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: isBlocked ? 'نعم، إلغاء الحظر' : 'نعم، احظر الرقم',
            cancelButtonText: 'تراجع'
        });
        if (!result.isConfirmed) return;

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/customers/${action}`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ phone })
            });

            if (res.ok) {
                // تحديث الحالة محلياً
                setCustomers(prev => prev.map(c => 
                    c.phone === phone ? { ...c, isBlocked: !isBlocked } : c
                ));
                toast.success(isBlocked ? 'تم إلغاء الحظر بنجاح' : 'تم حظر الرقم بنجاح');
            } else {
                toast.error('حدث خطأ أثناء تنفيذ العملية');
            }
        } catch (error) {
            console.error(error);
            toast.error('فشل الاتصال بالخادم');
        }
    };

    const filteredCustomers = customers.filter(c => 
        c.phone.includes(searchTerm) || 
        (c.governorate && c.governorate.includes(searchTerm))
    ).sort((a, b) => {
        if (sortBy === 'spent') {
            return (b.totalSpent || 0) - (a.totalSpent || 0);
        }
        return 0; // الترتيب الافتراضي محفوظ مسبقاً بالتاريخ
    });

    // دالة لتنظيف مدخلات CSV ومنع ثغرة Formula Injection
    const escapeCSV = (val) => {
        if (!val) return '';
        let str = String(val).replace(/"/g, '""'); // حماية من علامات التنصيص المزدوجة
        if (/^[=+\-@]/.test(str)) { // منع تنفيذ الأوامر في إكسل
            str = "'" + str;
        }
        return `"${str}"`;
    };

    const handleExportExcel = () => {
        if (customers.length === 0) {
            toast.warning('لا توجد بيانات للتصدير');
            return;
        }

        // إنشاء محتوى ملف CSV (يفتح في Excel)
        const csvContent = "\uFEFF" + 
            "Phone Number\n" + 
        customers.map(c => escapeCSV(c.phone)).join("\n");

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "registrants_numbers.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleExportAllExcel = () => {
        if (customers.length === 0) {
            toast.warning('لا توجد بيانات للتصدير');
            return;
        }

        // إنشاء محتوى ملف CSV (يفتح في Excel)
        const csvContent = "\uFEFF" + 
            "رقم الهاتف,المحافظة,العنوان,تاريخ التسجيل,عدد الطلبات,إجمالي المشتريات,محظور\n" + 
        customers.map(c => `${escapeCSV(c.phone)},${escapeCSV(c.governorate)},${escapeCSV(c.address)},${escapeCSV(c.date)},${escapeCSV(c.orderCount)},${escapeCSV(c.totalSpent)},${c.isBlocked ? 'نعم' : 'لا'}`).join("\n");

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "registrants_full_data.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // حساب بيانات الصفحة الحالية
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentCustomers = filteredCustomers.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredCustomers.length / itemsPerPage);

    if (loading) return <LoadingSpinner />;

    return (
        <div className="container admin-orders-page">
            <h1>قائمة المسجلين ({customers.length}) <FontAwesomeIcon icon={faUsers} /></h1>

            <div className="admin-filter-bar">
                <div className="search-input-wrapper">
                    <FontAwesomeIcon icon={faSearch} className="search-icon" />
                    <input 
                        type="text" 
                        placeholder="بحث برقم الهاتف أو المحافظة..." 
                        value={searchTerm}
                        onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                        className="search-input"
                    />
                </div>
                <button 
                    onClick={() => setSortBy(prev => prev === 'spent' ? 'date' : 'spent')} 
                    className="action-button" 
                    style={{backgroundColor: sortBy === 'spent' ? 'var(--primary-color)' : 'var(--secondary-color)', minWidth: 'fit-content'}}
                >
                    <FontAwesomeIcon icon={faMoneyBillWave} /> {sortBy === 'spent' ? 'الأحدث أولاً' : 'الأكثر شراءً'}
                </button>
                <button 
                    onClick={handleExportExcel} 
                    className="action-button" 
                    style={{backgroundColor: '#27ae60', minWidth: 'fit-content'}}
                >
                    <FontAwesomeIcon icon={faFileExcel} /> تصدير الأرقام
                </button>
                <button 
                    onClick={handleExportAllExcel} 
                    className="action-button" 
                    style={{backgroundColor: '#3498db', minWidth: 'fit-content'}}
                >
                    <FontAwesomeIcon icon={faFileExcel} /> تصدير الكل
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: 'auto' }}>
                    <label style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 'bold', margin: 0 }}>عرض:</label>
                    <select 
                        value={itemsPerPage} 
                        onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                        style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', fontSize: '0.95rem' }}
                    >
                        <option value={10}>10 مستخدمين</option>
                        <option value={25}>25 مستخدم</option>
                        <option value={100}>100 مستخدم</option>
                    </select>
                </div>
            </div>

            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>رقم الهاتف</th>
                            <th>المحافظة</th>
                            <th>العنوان (أقرب نقطة دالة)</th>
                            <th>تاريخ التسجيل</th>
                            <th>الطلبات</th>
                            <th>إجمالي المشتريات</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {currentCustomers.map((customer, index) => (
                            <tr key={index} className={customer.isBlocked ? 'blocked-row' : ''}>
                                <td>{indexOfFirstItem + index + 1}</td>
                                <td style={{ direction: 'ltr', textAlign: 'right' }}>
                                    <span 
                                        style={{ color: 'var(--primary-color)', cursor: 'pointer', textDecoration: 'underline', fontWeight: 'bold' }}
                                        onClick={() => setSelectedCustomerPhone(customer.phone)}
                                        title="عرض الطلبات السابقة"
                                    >
                                        {customer.phone}
                                    </span>
                                    {customer.isBlocked && <span className="badge" style={{backgroundColor: '#DC143C', marginLeft: '10px'}}>محظور</span>}
                                </td>
                                <td>{customer.governorate}</td>
                                <td>{customer.address}</td>
                                <td>{customer.date}</td>
                                <td style={{ fontWeight: 'bold' }}>{customer.orderCount}</td>
                                <td style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>{(customer.totalSpent || 0).toLocaleString()} د.ع</td>
                                <td>
                                <div style={{ display: 'flex', gap: '5px' }}>
                                    <a 
                                        href={sanitizeUrl(`https://wa.me/${customer.phone.startsWith('0') ? '964' + customer.phone.substring(1) : customer.phone}`)} 
                                        target="_blank" 
                                        rel="noopener noreferrer" 
                                        className="action-btn-icon view" 
                                        title="مراسلة واتساب"
                                        style={{ color: '#25D366', borderColor: '#25D366', backgroundColor: 'rgba(37, 211, 102, 0.1)' }}
                                    >
                                        <FontAwesomeIcon icon={faWhatsapp} />
                                    </a>
                                </div>
                                </td>
                            </tr>
                        ))}
                        {filteredCustomers.length === 0 && (
                            <tr>
                                <td colSpan="8" style={{ textAlign: 'center', padding: '20px' }}>لا توجد بيانات.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* أزرار التنقل بين الصفحات */}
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

            {/* نافذة تفاصيل طلبات الزبون */}
            <KidaModal
                isOpen={!!selectedCustomerPhone}
                onClose={() => setSelectedCustomerPhone(null)}
                title={<span>طلبات الزبون: <span dir="ltr" style={{ color: 'var(--text-main)' }}>{selectedCustomerPhone}</span></span>}
                icon={faShoppingBag}
                maxWidth="700px"
            >
                        
                        <div className="table-responsive" style={{ margin: 0, boxShadow: 'none', border: '1px solid var(--border-color)' }}>
                            <table className="admin-product-table">
                                <thead>
                                    <tr>
                                        <th>رقم الطلب</th>
                                        <th>التاريخ</th>
                                        <th>المبلغ الإجمالي</th>
                                        <th>الحالة</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {allOrders
                                        .filter(o => o.customerNumber === selectedCustomerPhone || o.customer_phone === selectedCustomerPhone)
                                        .sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date))
                                        .map((order, idx) => (
                                        <tr key={idx}>
                                            <td>
                                                <Link to={`/kida-secure-panel/orders?search=${order.id}`} style={{ color: 'var(--primary-color)', textDecoration: 'underline', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }} title="عرض الطلب بالكامل في صفحة الطلبات">
                                                    #{order.id}
                                                    <FontAwesomeIcon icon={faExternalLinkAlt} style={{ fontSize: '0.8rem' }} />
                                                </Link>
                                            </td>
                                            <td>{new Date(order.created_at || order.date).toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad' })}</td>
                                            <td style={{ fontWeight: 'bold' }}>{parseFloat(order.total_amount || order.total || 0).toLocaleString()} د.ع</td>
                                            <td>
                                                {(() => {
                                                    const s = (order.status || '').trim();
                                                    let color = '#f1c40f', bg = '#fef9e7';
                                                    if (s.includes('استلام') || s.includes('مكتمل')) { color = '#27ae60'; bg = '#eafaf1'; }
                                                    else if (s.includes('تسليم') || s.includes('توصيل') || s.includes('طريق') || s.includes('شحن')) { color = '#3498db'; bg = '#ebf5fb'; }
                                                    else if (s.includes('تجهيز') || s.includes('معالجة')) { color = '#f39c12'; bg = '#fdf2e9'; }
                                                    else if (s.includes('رفض') || s.includes('ملغي')) { color = '#e74c3c'; bg = '#fdedec'; }
                                                    return <span className="status-badge" style={{ backgroundColor: bg, color: color, border: `1px solid ${color}40` }}>{order.status}</span>;
                                                })()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
            </KidaModal>
        </div>
    );
};

export default RegistrantsPage;
