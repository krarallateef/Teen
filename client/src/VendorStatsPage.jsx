import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartLine, faBoxOpen, faShoppingCart, faMoneyBillWave, faTrophy, faListAlt, faClock } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import { sanitizeUrl, getBaghdadTime } from './helpers.js';
import './App.css';

const VendorStatsPage = () => {
    const [stats, setStats] = useState({ total_sold: 0, total_revenue: 0, products_count: 0, top_products: [], recent_orders: [] });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            try {
                const res = await fetch('/api/dashboard/vendor-stats', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    setStats({
                        total_sold: data.total_sold || 0,
                        total_revenue: data.total_revenue || 0,
                        products_count: data.products_count || 0,
                        top_products: data.top_products || [],
                        recent_orders: data.recent_orders || []
                    });
                } else {
                    toast.error('فشل جلب الإحصائيات', { toastId: 'vendor-stats-error' });
                }
            } catch (error) {
                toast.error('حدث خطأ في الاتصال بالخادم', { toastId: 'vendor-net-error' });
            } finally {
                setLoading(false);
            }
        };
        fetchStats();
    }, []);

    const getStatusStyles = (status) => {
        const s = (status || '').trim();
        if (s.includes('استلام') || s.includes('مكتمل')) return { color: '#27ae60', bg: '#eafaf1' };
        if (s.includes('تسليم') || s.includes('توصيل') || s.includes('طريق') || s.includes('شحن')) return { color: '#3498db', bg: '#ebf5fb' };
        if (s.includes('تجهيز') || s.includes('معالجة')) return { color: '#f39c12', bg: '#fdf2e9' };
        if (s.includes('رفض') || s.includes('ملغي')) return { color: '#e74c3c', bg: '#fdedec' };
        return { color: '#f1c40f', bg: '#fef9e7' };
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="container stats-page" style={{ animation: 'fadeInUp 0.4s ease' }}>
            <h2 style={{ marginBottom: '30px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faChartLine} style={{ color: 'var(--primary-color)' }} />
                مبيعاتي وأرباحي
            </h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginBottom: '30px' }}>
                <div className="stat-card" style={{ backgroundColor: '#ebf5fb', border: '1px solid #3498db', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(52, 152, 219, 0.1)' }}>
                    <h3 style={{ color: '#2980b9', margin: '0 0 10px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faShoppingCart} /> القطع المباعة</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.total_sold} <span style={{fontSize: '1rem', fontWeight: 'normal'}}>قطعة</span></p>
                </div>

                <div className="stat-card" style={{ backgroundColor: '#eafaf1', border: '1px solid #27ae60', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(39, 174, 96, 0.1)' }}>
                    <h3 style={{ color: '#27ae60', margin: '0 0 10px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faMoneyBillWave} /> إجمالي إيرادات المبيعات</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.total_revenue.toLocaleString()} <span style={{fontSize: '1rem', fontWeight: 'normal'}}>د.ع</span></p>
                </div>

                <div className="stat-card" style={{ backgroundColor: '#fef9e7', border: '1px solid #f1c40f', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 15px rgba(241, 196, 15, 0.1)' }}>
                    <h3 style={{ color: '#f39c12', margin: '0 0 10px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FontAwesomeIcon icon={faBoxOpen} /> منتجاتي المرفوعة</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.products_count} <span style={{fontSize: '1rem', fontWeight: 'normal'}}>منتج</span></p>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '20px' }}>
                {/* المنتجات الأكثر مبيعاً للتاجر */}
                <div className="settings-card" style={{ padding: '25px', borderRadius: '16px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                    <h3 style={{ margin: '0 0 20px 0', color: '#e67e22', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FontAwesomeIcon icon={faTrophy} /> منتجاتي الأكثر مبيعاً
                    </h3>
                    {stats.top_products && stats.top_products.length > 0 ? (
                        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {stats.top_products.map((product, index) => (
                                <li key={product.id} style={{ display: 'flex', alignItems: 'center', gap: '15px', padding: '10px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                                    <div style={{ width: '28px', height: '28px', backgroundColor: index === 0 ? '#f1c40f' : index === 1 ? '#bdc3c7' : index === 2 ? '#cd7f32' : 'var(--bg-body)', color: index < 3 ? '#fff' : 'var(--text-secondary)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '0.9rem', flexShrink: 0 }}>
                                        {index + 1}
                                    </div>
                                    <img src={sanitizeUrl(product.image_url) || 'https://placehold.co/50x50'} alt={product.name} style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)' }} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 'bold', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</div>
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>المباع: <strong style={{ color: '#27ae60' }}>{product.total_sold}</strong> قطعة</div>
                                    </div>
                                    <div style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>
                                        {product.revenue.toLocaleString()} <span style={{ fontSize: '0.8rem' }}>د.ع</span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px' }}>لم يتم بيع أي منتجات بعد.</p>
                    )}
                </div>

                {/* تتبع المبيعات الحالية (الطلبات الحديثة) */}
                <div className="settings-card" style={{ padding: '25px', borderRadius: '16px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                    <h3 style={{ margin: '0 0 20px 0', color: '#3498db', borderBottom: '1px dashed var(--border-color)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FontAwesomeIcon icon={faListAlt} /> تتبع الطلبات الأخيرة
                    </h3>
                    {stats.recent_orders && stats.recent_orders.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', paddingRight: '5px' }}>
                            {stats.recent_orders.map(order => {
                                const statusStyle = getStatusStyles(order.status);
                                return (
                                    <div key={order.order_id} style={{ padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <strong style={{ color: 'var(--text-main)' }}>طلب #{order.order_id}</strong>
                                            <span style={{ fontSize: '0.85rem', padding: '4px 10px', borderRadius: '20px', backgroundColor: statusStyle.bg, color: statusStyle.color, fontWeight: 'bold', border: `1px solid ${statusStyle.color}40` }}>
                                                {order.status || 'جديد'}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                                            <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                <FontAwesomeIcon icon={faClock} style={{ opacity: 0.6 }} /> 
                                                <span dir="ltr">{getBaghdadTime(order.date, 'date')}</span>
                                            </span>
                                            <span>الكمية: <strong>{order.quantity}</strong> قطع</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed var(--border-color)', paddingTop: '10px' }}>
                                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>إيرادات الطلب:</span>
                                            <strong style={{ color: 'var(--primary-color)', fontSize: '1.1rem' }}>{order.revenue.toLocaleString()} د.ع</strong>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px' }}>لا توجد طلبات حديثة.</p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default VendorStatsPage;