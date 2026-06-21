import React, { useState, useEffect, useMemo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMoneyBillWave, faPlus, faTrash, faReceipt, faCalendarAlt, faEdit, faFileExcel, faChartPie, faCopy, faSort, faSortUp, faSortDown, faBoxOpen, faWeightHanging, faHashtag, faUserTag, faSearch } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import LoadingSpinner from './LoadingSpinner.jsx';
import KidaModal from './components/KidaModal.jsx';

const EXPENSE_CATEGORIES = [
    'تكاليف إعلانات',
    'مواد تغليف',
    'شحنة شي ان',
    'أجور سيرفر',
    'أجور توصيل',
    'أخرى'
];

const getCategoryStyle = (category) => {
    if (!category) return { backgroundColor: '#fef9e7', color: '#f39c12', border: '1px solid #f1c40f' };
    if (category.includes('شحنة شي ان')) return { backgroundColor: '#000000', color: '#ffffff', border: '1px solid #333' };
    if (category.includes('إعلان')) return { backgroundColor: '#e0f2fe', color: '#1e3a8a', border: '1px solid #bae6fd' };
    if (category.includes('سيرفر')) return { backgroundColor: '#dcfce7', color: '#14532d', border: '1px solid #bbf7d0' };
    if (category.includes('توصيل') || category.includes('مرتجعات')) return { backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #e5e7eb' };
    if (category.includes('تغليف') || category.includes('تعبئة')) return { backgroundColor: '#fce7f3', color: '#be185d', border: '1px solid #fbcfe8' };
    if (category.includes('رواتب') || category.includes('موظفين')) return { backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }; 
    return { backgroundColor: '#fef9e7', color: '#f39c12', border: '1px solid #f1c40f' };
};

const INITIAL_FORM_STATE = {
    amount: '',
    category: EXPENSE_CATEGORIES[0],
    note: '',
    supplier_account: '',
    supplier_shipment_no: '',
    shipment_weight: '',
    expense_date: new Date().toISOString().split('T')[0],
    tracking_code: ''
};

// دالة مساعدة لفك تشفير وتجهيز الملاحظات المحفوظة بصيغة JSON بأمان
const getParsedNote = (rawNote) => {
    if (!rawNote) return { isJson: false, data: '', raw: '' };
    
    let decoded = String(rawNote);
    
    // فك تشفير كيانات HTML بشكل كامل (مثل &quot;) عبر المتصفح
    try {
        const textArea = document.createElement('textarea');
        textArea.innerHTML = decoded;
        decoded = textArea.value;
    } catch(e) {}

    // احتياطياً
    decoded = decoded.replace(/&quot;/g, '"').replace(/&#34;/g, '"');

    try {
        if (decoded.trim().startsWith('{')) {
            let parsed = JSON.parse(decoded);
            if (typeof parsed === 'string') {
                parsed = JSON.parse(parsed); // معالجة التشفير المزدوج
            }
            return { isJson: true, data: parsed, raw: decoded };
        }
    } catch (e) {}

    return { isJson: false, data: decoded, raw: decoded };
};

const ExpensesPage = () => {
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [dateFilter, setDateFilter] = useState('all');
    const [isEditing, setIsEditing] = useState(false);
    const [editId, setEditId] = useState(null);
    const [latestGeneratedCode, setLatestGeneratedCode] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'expense_date', direction: 'desc' });
    const [showChart, setShowChart] = useState(false);
    const [searchTrackingCode, setSearchTrackingCode] = useState('');

    const [formData, setFormData] = useState(INITIAL_FORM_STATE);

    useEffect(() => {
        fetchExpenses();
    }, []);

    const fetchExpenses = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/expenses', { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const data = await res.json();
                setExpenses(Array.isArray(data) ? data : []);
            }
        } catch (error) {
            toast.error('فشل جلب المصروفات');
        } finally {
            setLoading(false);
        }
    };

    // دالة لتوليد رمز تتبع فريد للشحنات
    const generateTrackingCode = () => {
        const newCode = 'SHP-' + Math.random().toString(36).substring(2, 8).toUpperCase() + '-' + Date.now().toString().slice(-4);
        setLatestGeneratedCode(newCode);
        return newCode;
    };
    
    const resetForm = () => {
        setFormData(INITIAL_FORM_STATE);
        setIsEditing(false);
        setEditId(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        // التحقق من تغيير رمز التتبع قبل الحفظ
        if (isEditing) {
            const originalExpense = expenses.find(ex => ex.id === editId);
            const originalTrackingCode = originalExpense?.tracking_code || '';
            const newTrackingCode = formData.tracking_code || '';
            
            if (originalTrackingCode !== newTrackingCode) {
                if (!window.confirm('تنبيه: لقد قمت بتعديل أو إزالة رمز تتبع الشحنة!\nهل أنت متأكد من حفظ هذا التغيير؟ قد يؤدي ذلك لفك ارتباط هذا المصروف بالشحنة.')) {
                    return; // إيقاف الحفظ إذا تراجع المستخدم
                }
            }
        }

        setSubmitting(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            // دمج الحقول الجديدة في كائن JSON لحفظه في حقل الملاحظات للحفاظ على توافق قاعدة البيانات
            const noteObject = {
                general_note: formData.note,
                supplier_account: formData.supplier_account,
                supplier_shipment_no: formData.supplier_shipment_no,
                shipment_weight: formData.shipment_weight
            };
            
            let finalNoteString = formData.note;
            if (formData.supplier_account || formData.supplier_shipment_no || formData.shipment_weight) {
                finalNoteString = JSON.stringify(noteObject);
            }

            // تحويل المبلغ لرقم لتجنب رفضه من الخادم
            const payload = {
                ...formData,
                note: finalNoteString,
                amount: parseFloat(formData.amount)
            };
            
            // إزالة الحقول الإضافية قبل الإرسال حتى لا تسبب تعارض في الباك إند
            delete payload.supplier_account;
            delete payload.supplier_shipment_no;
            delete payload.shipment_weight;
            
            const url = isEditing ? `/api/expenses/${editId}` : '/api/expenses';
            const method = isEditing ? 'PUT' : 'POST';
            
            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                toast.success(isEditing ? 'تم تحديث المصروف بنجاح ✅' : 'تمت إضافة المصروف بنجاح ✅');
                setIsModalOpen(false);
                resetForm();
                fetchExpenses();
            } else {
                const errData = await res.json().catch(() => ({}));
                toast.error(errData.error || 'حدث خطأ أثناء الحفظ');
            }
        } catch (error) {
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setSubmitting(false);
        }
    };

    const handleEdit = (expense) => {
        const noteData = getParsedNote(expense.note);
        
        let generalNote = noteData.raw;
        let sAccount = '';
        let sShipNo = '';
        let sWeight = '';

        if (noteData.isJson) {
            generalNote = noteData.data.general_note || '';
            sAccount = noteData.data.supplier_account || '';
            sShipNo = noteData.data.supplier_shipment_no || '';
            sWeight = noteData.data.shipment_weight || '';
        }

        setFormData({
            amount: expense.amount,
            category: expense.category,
            note: generalNote,
            supplier_account: sAccount,
            supplier_shipment_no: sShipNo,
            shipment_weight: sWeight,
            expense_date: new Date(expense.expense_date).toISOString().split('T')[0],
            tracking_code: expense.tracking_code || '' // جلب رمز التتبع إذا كان موجوداً
        });
        setEditId(expense.id);
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('هل أنت متأكد من حذف هذا المصروف؟ سيؤثر هذا على إحصائيات الأرباح.')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                toast.success('تم الحذف بنجاح');
                setExpenses(prev => prev.filter(e => e.id !== id));
            }
        } catch (error) {
            toast.error('فشل الحذف');
        }
    };

    // دالة أمان للتواريخ واستخراج السنوات المتاحة
    const getSafeDate = (dateStr) => {
        const d = new Date(dateStr);
        return isNaN(d.getTime()) ? new Date() : d;
    };

    const availableYears = useMemo(() => {
        return Array.from(new Set([
            new Date().getFullYear(),
            ...expenses.map(e => getSafeDate(e.expense_date).getFullYear())
        ])).sort((a, b) => b - a);
    }, [expenses]);

    // استخراج قائمة رموز التتبع الفريدة المتاحة حالياً لتسهيل الربط السريع
    const uniqueCodes = useMemo(() => {
        return [...new Set(expenses.map(e => e.tracking_code).filter(Boolean))].slice(0, 15);
    }, [expenses]);

    // منطق التصفية الزمني والبحث
    const filteredExpenses = useMemo(() => {
        let startDate = new Date(0);
        let isSpecificYear = false;
        let targetYear = new Date().getFullYear();
        const now = new Date();

        if (dateFilter.length === 4 && !isNaN(parseInt(dateFilter))) {
            isSpecificYear = true;
            targetYear = parseInt(dateFilter);
        } else {
            switch (dateFilter) {
                case 'today': startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()); break;
                case 'week': startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()); break;
                case 'month': startDate = new Date(now.getFullYear(), now.getMonth(), 1); break;
                case 'year': startDate = new Date(now.getFullYear(), 0, 1); break;
                default: startDate = new Date(0);
            }
        }

        return expenses.filter(exp => {
            const expDate = getSafeDate(exp.expense_date);
            let matchDate = true;
            if (isSpecificYear) matchDate = expDate.getFullYear() === targetYear;
            else matchDate = expDate >= startDate;

            let matchTrackingCode = true;
            if (searchTrackingCode) {
                matchTrackingCode = exp.tracking_code && exp.tracking_code.toLowerCase().includes(searchTrackingCode.toLowerCase());
            }
            return matchDate && matchTrackingCode;
        });
    }, [expenses, dateFilter, searchTrackingCode]);

    // دالة تصدير المصروفات إلى ملف Excel (CSV)
    const handleExportCSV = () => {
        if (filteredExpenses.length === 0) {
            toast.warning('لا توجد مصروفات للتصدير');
            return;
        }

        const escapeCSV = (val) => {
            if (val === null || val === undefined) return '""';
            let str = String(val).replace(/"/g, '""');
            return `"${str}"`;
        };

        const formatNoteForCSV = (noteStr) => {
            const noteData = getParsedNote(noteStr);
            if (noteData.isJson) {
                const parsed = noteData.data;
                const parts = [];
                if (parsed.supplier_account) parts.push(`حساب: ${parsed.supplier_account}`);
                if (parsed.supplier_shipment_no) parts.push(`شحنة: ${parsed.supplier_shipment_no}`);
                if (parsed.shipment_weight) parts.push(`وزن: ${parsed.shipment_weight} كغم`);
                if (parsed.general_note) parts.push(`ملاحظة: ${parsed.general_note}`);
                return parts.join(' | ');
            }
            return noteData.raw || '-';
        };

        const headers = ['المبلغ (د.ع)', 'التصنيف', 'رمز التتبع', 'التاريخ', 'ملاحظات'].join(',');
        
        const rows = filteredExpenses.map(expense => {
            const d = getSafeDate(expense.expense_date);
            const dateStr = isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-GB');
            return [escapeCSV(expense.amount), escapeCSV(expense.category), escapeCSV(expense.tracking_code || '-'), escapeCSV(dateStr), escapeCSV(formatNoteForCSV(expense.note))].join(',');
        });

        const csvContent = "\uFEFF" + [headers, ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `expenses_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // تجهيز بيانات الرسم البياني
    const chartData = useMemo(() => {
        const expensesByCategory = filteredExpenses.reduce((acc, exp) => {
            const cat = exp.category || 'أخرى';
            const amt = parseFloat(exp.amount) || 0;
            acc[cat] = (acc[cat] || 0) + amt;
            return acc;
        }, {});
        
        return Object.keys(expensesByCategory).map(key => ({
            name: key, value: expensesByCategory[key]
        })).filter(item => item.value > 0);
    }, [filteredExpenses]);
    
    const COLORS = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22', '#34495e'];

    const totalExpenses = useMemo(() => {
        return filteredExpenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);
    }, [filteredExpenses]);

    // دوال الفرز (Sorting) للأعمدة
    const requestSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const getSortIndicator = (key) => {
        if (sortConfig.key === key) {
            return <FontAwesomeIcon icon={sortConfig.direction === 'asc' ? faSortUp : faSortDown} style={{ marginLeft: '5px' }} />;
        }
        return <FontAwesomeIcon icon={faSort} style={{ opacity: 0.3, marginLeft: '5px' }} />;
    };

    const sortedExpenses = useMemo(() => {
        return [...filteredExpenses].sort((a, b) => {
            let aValue = sortConfig.key === 'expense_date' ? new Date(a.expense_date).getTime() : (a[sortConfig.key] || '').toString().toLowerCase();
            let bValue = sortConfig.key === 'expense_date' ? new Date(b.expense_date).getTime() : (b[sortConfig.key] || '').toString().toLowerCase();
            
            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }, [filteredExpenses, sortConfig]);

    // تحديد ألوان وحالة إطار رمز التتبع لحظياً
    const tcStatus = useMemo(() => {
        let borderColor = '#b6d4fe';
        let bgColor = '#ebf5fb';
        let textColor = '#2980b9';
        let statusText = null;

        if (formData.tracking_code) {
            const exists = expenses.some(e => e.tracking_code === formData.tracking_code && (isEditing ? e.id !== editId : true));
            const isCurrent = isEditing && expenses.some(e => e.tracking_code === formData.tracking_code && e.id === editId);

            if (exists || isCurrent) {
                borderColor = '#27ae60'; 
                bgColor = '#eafaf1';
                textColor = '#27ae60';
                statusText = <span style={{ color: '#27ae60', fontSize: '0.8rem', fontWeight: 'bold' }}>رمز صحيح وموجود ✅</span>;
            } else if (formData.tracking_code === latestGeneratedCode) {
                borderColor = '#3498db'; 
                bgColor = '#ebf5fb';
                textColor = '#2980b9';
                statusText = <span style={{ color: '#2980b9', fontSize: '0.8rem', fontWeight: 'bold' }}>رمز جديد ✨</span>;
            } else {
                borderColor = '#e74c3c'; 
                bgColor = '#fdedec';
                textColor = '#c0392b';
                statusText = <span style={{ color: '#e74c3c', fontSize: '0.8rem', fontWeight: 'bold' }}>رمز التتبع غير موجود ❌</span>;
            }
        }
        return { borderColor, bgColor, textColor, statusText };
    }, [formData.tracking_code, expenses, isEditing, editId, latestGeneratedCode]);

    // دالة لعرض الملاحظات في الجدول بتنسيق احترافي
    const renderNoteContent = (noteStr) => {
        if (!noteStr) return '-';
        let cleanNote = typeof noteStr === 'string' ? noteStr.replace(/&quot;/g, '"').replace(/&#34;/g, '"') : noteStr;
        try {
            if (typeof cleanNote === 'string' && cleanNote.trim().startsWith('{')) {
                const parsed = JSON.parse(cleanNote);
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', textAlign: 'right' }}>
                        {parsed.supplier_account && <div style={{fontSize: '0.8rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px', width: 'fit-content'}}><span style={{color: 'var(--text-secondary)', fontWeight: 'normal'}}><FontAwesomeIcon icon={faUserTag} style={{opacity: 0.6}} /> الحساب:</span> <strong>{parsed.supplier_account}</strong></div>}
                        {parsed.supplier_shipment_no && <div style={{fontSize: '0.8rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px', width: 'fit-content'}}><span style={{color: 'var(--text-secondary)', fontWeight: 'normal'}}><FontAwesomeIcon icon={faHashtag} style={{opacity: 0.6}} /> الشحنة:</span> <strong dir="ltr">{parsed.supplier_shipment_no}</strong></div>}
                        {parsed.shipment_weight && <div style={{fontSize: '0.8rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px', width: 'fit-content'}}><span style={{color: 'var(--text-secondary)', fontWeight: 'normal'}}><FontAwesomeIcon icon={faWeightHanging} style={{opacity: 0.6}} /> الوزن:</span> <strong dir="ltr">{parsed.shipment_weight}</strong> <span style={{fontSize: '0.7rem', color: 'var(--text-secondary)'}}>كغم</span></div>}
                        {parsed.general_note && <div style={{fontSize: '0.85rem', marginTop: '2px', color: 'var(--text-main)'}}>{parsed.general_note}</div>}
                    </div>
                );
            }
        } catch (e) {}
        return <span style={{fontSize: '0.85rem', color: 'var(--text-main)'}}>{cleanNote}</span>;
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="container admin-orders-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
                <h2 style={{ margin: 0 }}><FontAwesomeIcon icon={faReceipt} /> سجل المصروفات</h2>
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <label style={{ fontWeight: 'bold', color: 'var(--text-secondary)' }}>تصفية:</label>
                        <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', fontSize: '0.95rem', color: 'var(--text-main)', outline: 'none', cursor: 'pointer' }}>
                            <option value="all">كل الأوقات</option>
                            <option value="today">اليوم فقط</option>
                            <option value="week">هذا الأسبوع</option>
                            <option value="month">هذا الشهر</option>
                            {availableYears.map(year => <option key={year} value={year.toString()}>عام {year}</option>)}
                        </select>
                    </div>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <FontAwesomeIcon icon={faSearch} style={{ position: 'absolute', left: '10px', color: 'var(--text-secondary)' }} />
                        <input 
                            type="text" 
                            placeholder="بحث برمز التتبع..." 
                            value={searchTrackingCode}
                            onChange={(e) => setSearchTrackingCode(e.target.value)}
                            style={{ padding: '8px 10px 8px 30px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', fontSize: '0.95rem', color: 'var(--text-main)', outline: 'none', width: '200px' }}
                        />
                    </div>
                    <button 
                        onClick={() => setShowChart(!showChart)}
                        className="action-button"
                        style={{ margin: 0, backgroundColor: showChart ? 'var(--primary-color)' : 'var(--secondary-color)', padding: '10px 20px', fontSize: '1rem', borderRadius: '8px' }}
                    >
                        <FontAwesomeIcon icon={faChartPie} /> {showChart ? 'إخفاء الرسم البياني' : 'إظهار الرسم البياني'}
                    </button>
                    <button onClick={handleExportCSV} className="action-button edit" style={{ padding: '10px 20px', fontSize: '1rem', backgroundColor: '#27ae60', margin: 0 }} title="تصدير إلى Excel">
                        <FontAwesomeIcon icon={faFileExcel} /> تصدير CSV
                    </button>
                    <button onClick={() => {
                        resetForm();
                        if(EXPENSE_CATEGORIES[0].includes('شحنة')) {
                           setFormData(prev => ({...prev, tracking_code: generateTrackingCode()}));
                        }
                        setIsModalOpen(true);
                    }} className="action-button edit" style={{ padding: '10px 20px', fontSize: '1rem', backgroundColor: '#e74c3c', margin: 0 }}>
                        <FontAwesomeIcon icon={faPlus} /> إضافة مصروف
                    </button>
                </div>
            </div>

            {/* ملخص المصروفات */}
            <div style={{ display: 'flex', gap: '20px', marginBottom: '30px', flexWrap: 'wrap' }}>
                <div className="stat-card" style={{ backgroundColor: '#fdedec', border: '1px solid #f5b7b1', padding: '20px', borderRadius: '12px', flex: '1 1 200px', textAlign: 'right' }}>
                    <h3 style={{ color: '#e74c3c', margin: '0 0 10px 0' }}><FontAwesomeIcon icon={faMoneyBillWave} /> إجمالي المصروفات</h3>
                    <p className="stat-value" style={{ fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#c0392b' }}>
                        {totalExpenses.toLocaleString()} <span style={{ fontSize: '1rem' }}>د.ع</span>
                    </p>
                </div>
                <div className="stat-card" style={{ backgroundColor: '#fef9e7', border: '1px solid #f1c40f', padding: '20px', borderRadius: '12px', flex: '1 1 200px', textAlign: 'right' }}>
                    <h3 style={{ color: '#f39c12', margin: '0 0 10px 0' }}><FontAwesomeIcon icon={faReceipt} /> العمليات المسجلة</h3>
                    <p className="stat-value" style={{ fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#d68910' }}>
                        {filteredExpenses.length} <span style={{ fontSize: '1rem' }}>عملية</span>
                    </p>
                </div>
            </div>

            {/* الرسم البياني لتوزيع المصروفات */}
            {showChart && chartData.length > 0 && (
                <div style={{ backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '30px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                    <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', textAlign: 'center' }}><FontAwesomeIcon icon={faChartPie} style={{color: 'var(--primary-color)'}} /> توزيع المصروفات حسب التصنيف</h3>
                    <div style={{ height: '300px', width: '100%' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={chartData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={({ name, percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                                    outerRadius={100}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {chartData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip formatter={(value) => `${value.toLocaleString()} د.ع`} contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} itemStyle={{fontWeight: 'bold'}} />
                                <Legend />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>المبلغ (د.ع)</th>
                            <th>التصنيف</th>
                            <th onClick={() => requestSort('tracking_code')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                رمز التتبع {getSortIndicator('tracking_code')}
                            </th>
                            <th onClick={() => requestSort('expense_date')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                                التاريخ {getSortIndicator('expense_date')}
                            </th>
                            <th>ملاحظات</th>
                            <th style={{ textAlign: 'center', width: '90px' }}>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedExpenses.map(expense => {
                            const noteData = getParsedNote(expense.note);
                            const hasSupplierDetails = noteData.isJson && (noteData.data.supplier_account || noteData.data.supplier_shipment_no || noteData.data.shipment_weight);
                            return (
                            <tr key={expense.id} style={hasSupplierDetails ? { backgroundColor: 'rgba(52, 152, 219, 0.06)' } : {}}>
                                <td style={{ fontWeight: 'bold', color: '#e74c3c' }}>{Number(expense.amount || 0).toLocaleString()}</td>
                                <td><span className="status-badge" style={getCategoryStyle(expense.category)}>{expense.category}</span></td>
                                <td>
                                    {expense.tracking_code ? (
                                        <span 
                                            onClick={() => {
                                                navigator.clipboard.writeText(expense.tracking_code);
                                                toast.success('تم نسخ رمز التتبع بنجاح 📋', { autoClose: 2000 });
                                            }}
                                            style={{ cursor: 'pointer', fontFamily: 'monospace', backgroundColor: '#ebf5fb', color: '#2980b9', padding: '3px 8px', borderRadius: '4px', border: '1px solid #b6d4fe', display: 'inline-flex', alignItems: 'center', gap: '5px', transition: 'all 0.2s' }}
                                            title="انقر لنسخ رمز التتبع"
                                        >
                                            {expense.tracking_code}
                                            <FontAwesomeIcon icon={faCopy} style={{ fontSize: '0.8rem', opacity: 0.7 }} />
                                        </span>
                                    ) : '-'}
                                </td>
                                <td dir="ltr">
                                    {(() => {
                                        const d = new Date(expense.expense_date);
                                        return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-GB');
                                    })()}
                                </td>
                                <td>{renderNoteContent(expense.note)}</td>
                                <td style={{ textAlign: 'center' }}>
                                    <button onClick={() => handleEdit(expense)} className="action-btn-icon edit" data-tooltip="تعديل المصروف"><FontAwesomeIcon icon={faEdit} /></button>
                                    {/* إخفاء زر الحذف إذا كان المصروف مرتبطاً بشحنة (لحماية النظام) */}
                                    {!expense.tracking_code && <button onClick={() => handleDelete(expense.id)} className="action-btn-icon delete" data-tooltip="حذف المصروف"><FontAwesomeIcon icon={faTrash} /></button>}
                                </td>
                            </tr>
                            );
                        })}
                        {sortedExpenses.length === 0 && <tr><td colSpan="6" style={{ textAlign: 'center', padding: '20px' }}>لا توجد مصروفات مطابقة للبحث.</td></tr>}
                    </tbody>
                </table>
            </div>

            <KidaModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={isEditing ? "تعديل المصروف" : "إضافة مصروف جديد"} icon={faMoneyBillWave} maxWidth="600px">
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}><label>المبلغ (د.ع)</label><input type="number" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} required min="1" /></div>
                    <div className="form-group" style={{ marginBottom: 0 }}><label>التصنيف</label>
                        <select 
                            value={formData.category} 
                            onChange={e => {
                                const selectedCat = e.target.value;
                                const isShipment = selectedCat.includes('شحنة') || selectedCat.includes('توصيل');
                                setFormData({
                                    ...formData, 
                                    category: selectedCat,
                                    tracking_code: isShipment ? (formData.tracking_code || generateTrackingCode()) : formData.tracking_code
                                });
                            }} 
                            required
                        >
                            {EXPENSE_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                        </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0, backgroundColor: '#f4f6f7', padding: '10px', borderRadius: '8px', border: '1px dashed #bdc3c7' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                            <label style={{ margin: 0, fontWeight: 'bold' }}>رمز الشحنة (اختياري للربط):</label>
                            <button type="button" onClick={() => setFormData({...formData, tracking_code: generateTrackingCode()})} style={{ background: 'none', border: 'none', color: '#2980b9', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', padding: 0 }}>توليد رمز جديد</button>
                        </div>
                        <input 
                            type="text" 
                            list="existing-codes-list"
                            value={formData.tracking_code} 
                            onChange={(e) => setFormData({...formData, tracking_code: e.target.value})}
                            placeholder="انسخ رمز الشحنة هنا، أو اضغط لتوليد جديد..."
                            style={{ fontFamily: 'monospace', fontWeight: 'bold', color: tcStatus.textColor, backgroundColor: tcStatus.bgColor, width: '100%', padding: '10px', borderRadius: '6px', border: `2px solid ${tcStatus.borderColor}`, boxSizing: 'border-box', outline: 'none', transition: 'all 0.3s' }} 
                        />
                        <datalist id="existing-codes-list">
                            {uniqueCodes.map(code => <option key={code} value={code} />)}
                        </datalist>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                            <small style={{ color: '#7f8c8d' }}>* يمكنك اختيار رمز موجود من القائمة لربط عدة مصروفات بنفس الشحنة.</small>
                            {tcStatus.statusText}
                        </div>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}><label>التاريخ</label><input type="date" value={formData.expense_date} onChange={e => setFormData({...formData, expense_date: e.target.value})} required /></div>
                    
                    <div className="form-group" style={{ marginBottom: 0, backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                        <label style={{ margin: '0 0 15px 0', fontWeight: 'bold', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px' }}><FontAwesomeIcon icon={faBoxOpen} /> تفاصيل المجهز والشحنة (اختياري)</label>
                        
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '15px', marginBottom: '15px' }}>
                            <div>
                                <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 'bold' }}>حساب الطلب / المجهز</label>
                                <input type="text" value={formData.supplier_account} onChange={e => setFormData({...formData, supplier_account: e.target.value})} placeholder="مثال: علي بابا, مكتب جملة" style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem', backgroundColor: 'var(--bg-card)' }} />
                            </div>
                            <div>
                                <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 'bold' }}>رقم الشحنة (من المجهز)</label>
                                <input type="text" value={formData.supplier_shipment_no} onChange={e => setFormData({...formData, supplier_shipment_no: e.target.value})} placeholder="رقم البوليصة أو الوصل" style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem', backgroundColor: 'var(--bg-card)', direction: 'ltr', textAlign: 'left' }} />
                            </div>
                            <div>
                                <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 'bold' }}>وزن الشحنة</label>
                                <div style={{ display: 'flex', alignItems: 'stretch', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
                                    <input type="number" step="0.01" min="0" value={formData.shipment_weight} onChange={e => setFormData({...formData, shipment_weight: e.target.value})} placeholder="0.00" style={{ width: '100%', padding: '10px', fontSize: '0.9rem', border: 'none', outline: 'none', direction: 'ltr', textAlign: 'left' }} />
                                    <span style={{ padding: '0 12px', backgroundColor: 'var(--hover-bg)', color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 'bold', borderRight: '1px solid var(--border-color)', display: 'flex', alignItems: 'center' }}>كغم</span>
                                </div>
                            </div>
                        </div>

                        <div>
                            <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 'bold' }}>ملاحظات عامة</label>
                            <input type="text" value={formData.note} onChange={e => setFormData({...formData, note: e.target.value})} placeholder="أي تفاصيل أو ملاحظات أخرى عن المصروف..." style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem', backgroundColor: 'var(--bg-card)' }} />
                        </div>
                    </div>
                    
                    <button type="submit" className="submit-button" disabled={submitting} style={{ marginTop: '15px', backgroundColor: '#e74c3c' }}>{submitting ? 'جاري الحفظ...' : (isEditing ? 'حفظ التعديلات' : 'إضافة المصروف')}</button>
                </form>
            </KidaModal>
        </div>
    );
};
export default ExpensesPage;