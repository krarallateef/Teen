import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartLine, faBoxOpen, faShoppingCart, faMoneyBillWave } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import './App.css';

const VendorStatsPage = () => {
    const [stats, setStats] = useState({ total_sold: 0, total_revenue: 0, products_count: 0 });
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
                    setStats(data);
                } else {
                    toast.error('فشل جلب الإحصائيات');
                }
            } catch (error) {
                toast.error('حدث خطأ في الاتصال بالخادم');
            } finally {
                setLoading(false);
            }
        };
        fetchStats();
    }, []);

    if (loading) return <LoadingSpinner />;

    return (
        <div className="container stats-page" style={{ animation: 'fadeInUp 0.4s ease' }}>
            <h2 style={{ marginBottom: '30px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FontAwesomeIcon icon={faChartLine} style={{ color: 'var(--primary-color)' }} />
                مبيعاتي وأرباحي
            </h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px' }}>
                <div className="stat-card" style={{ backgroundColor: '#ebf5fb', border: '1px solid #3498db', padding: '25px', borderRadius: '16px' }}>
                    <h3 style={{ color: '#2980b9', margin: '0 0 10px 0', fontSize: '1.1rem' }}><FontAwesomeIcon icon={faShoppingCart} /> القطع المباعة</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.total_sold} <span style={{fontSize: '1rem'}}>قطعة</span></p>
                </div>

                <div className="stat-card" style={{ backgroundColor: '#eafaf1', border: '1px solid #27ae60', padding: '25px', borderRadius: '16px' }}>
                    <h3 style={{ color: '#27ae60', margin: '0 0 10px 0', fontSize: '1.1rem' }}><FontAwesomeIcon icon={faMoneyBillWave} /> إجمالي إيرادات المبيعات</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.total_revenue.toLocaleString()} <span style={{fontSize: '1rem'}}>د.ع</span></p>
                </div>

                <div className="stat-card" style={{ backgroundColor: '#fef9e7', border: '1px solid #f1c40f', padding: '25px', borderRadius: '16px' }}>
                    <h3 style={{ color: '#f39c12', margin: '0 0 10px 0', fontSize: '1.1rem' }}><FontAwesomeIcon icon={faBoxOpen} /> منتجاتي المرفوعة</h3>
                    <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, color: '#2c3e50' }}>{stats.products_count} <span style={{fontSize: '1rem'}}>منتج</span></p>
                </div>
            </div>
        </div>
    );
};

export default VendorStatsPage;