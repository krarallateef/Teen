import React, { useState, useEffect, useMemo } from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { faShoppingCart, faCheckCircle, faTimesCircle, faEye, faSearch } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from './LoadingSpinner.jsx';
import KidaModal from './components/KidaModal.jsx';
import { sanitizeUrl, safeParseItems } from './helpers.js';

const AbandonedCartsPage = () => {
    const [carts, setCarts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedCart, setSelectedCart] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    useEffect(() => {
        fetchCarts();
    }, []);

    const fetchCarts = async () => {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            const response = await fetch('/api/orders/abandoned/list', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) throw new Error('فشل جلب السلات المتروكة');
            
            const data = await response.json();
            setCarts(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'غير معروف';
        const d = new Date(dateString.includes('T') ? dateString : dateString.replace(' ', 'T') + 'Z');
        return d.toLocaleString('ar-IQ', {
            year: 'numeric', month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    const openCartDetails = (cart) => {
        setSelectedCart(cart);
        setIsModalOpen(true);
    };

    // رسالة واتساب ذكية ولطيفة للتذكير
    const getWhatsAppLink = (cart) => {
        if (!cart || !cart.phone) return '#';
        let cleanPhone = String(cart.phone).replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '964' + cleanPhone.substring(1);
        else if (cleanPhone.startsWith('7')) cleanPhone = '964' + cleanPhone;
        
        let itemsText = '';
        const items = safeParseItems(cart.cart_data || cart.cartData);
        if (items.length > 0) {
            itemsText = '\n🛒 منتجات سلتك:\n';
            items.forEach(item => {
                const name = item.product?.name || item.name || 'منتج';
                itemsText += `- ${name}\n`;
            });
        }
        
        const message = `مرحباً بك من متجر كيدا شوب 🎀\nلاحظنا وجود منتجات رائعة في سلة تسوقك ولم تقم بإتمام الطلب.${itemsText}\nهل واجهتك أي مشكلة تقنية أو تحتاج لمساعدة في الطلب؟\nنحن هنا لمساعدتك! رابط المتجر:\nhttps://kida-iq.app`;
        return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    };

    // قائمة مفلترة سريعة جداً للبحث برقم الهاتف
    const filteredCarts = useMemo(() => {
        if (!searchTerm) return carts;
        return carts.filter(cart => cart.phone && cart.phone.includes(searchTerm));
    }, [carts, searchTerm]);

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentCarts = filteredCarts.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredCarts.length / itemsPerPage);

    if (loading) return <LoadingSpinner />;
    if (error) return <div className="error-message" style={{ textAlign: 'center', marginTop: '50px' }}>{error}</div>;

    return (
        <div className="admin-product-list-page" style={{ padding: '20px' }}>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '15px', color: 'var(--primary-color)' }}>
                <FontAwesomeIcon icon={faShoppingCart} /> السلات المتروكة
            </h1>
            
            <div style={{ backgroundColor: 'rgba(52, 152, 219, 0.1)', padding: '15px', borderRadius: '10px', marginBottom: '20px', color: '#2980b9', fontSize: '0.95rem', border: '1px solid rgba(52, 152, 219, 0.2)', textAlign: 'right' }}>
                <strong>معلومة:</strong> يتم التقاط السلة وحفظها بصمت فور إدخال الزبون لرقم هاتفه في صفحة الدفع. السلات التي يتم شراؤها بنجاح تتحول حالتها إلى "مستردة".
            </div>

            {/* شريط البحث المضاف */}
            <div style={{ backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '10px', marginBottom: '20px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px' }}>
                <div className="search-input-wrapper" style={{ margin: 0, width: '350px', maxWidth: '100%', position: 'relative' }}>
                    <FontAwesomeIcon icon={faSearch} className="search-icon" style={{ position: 'absolute', left: '15px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                    <input 
                        type="text" 
                        placeholder="ابحث برقم الهاتف..." 
                        value={searchTerm}
                        onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                        style={{ padding: '10px 15px 10px 40px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '100%', fontSize: '1rem', backgroundColor: 'var(--hover-bg)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                    />
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 'bold', margin: 0 }}>عرض:</label>
                    <select 
                        value={itemsPerPage} 
                        onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                        style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.95rem', outline: 'none' }}
                    >
                        <option value={25}>25 سلة</option>
                        <option value={50}>50 سلة</option>
                        <option value={100}>100 سلة</option>
                    </select>
                </div>
            </div>

            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th>رقم الهاتف</th>
                            <th>إجمالي السلة</th>
                            <th>عدد المنتجات</th>
                            <th>تاريخ الالتقاط</th>
                            <th>الحالة</th>
                            <th style={{ textAlign: 'center' }}>الإجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {currentCarts.length === 0 ? (
                            <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
                                    لا توجد سلات متروكة مطابقة للبحث.
                                </td>
                            </tr>
                        ) : (
                            currentCarts.map((cart) => (
                                <tr key={cart.id} style={{ backgroundColor: cart.isRecovered === 1 ? 'rgba(39, 174, 96, 0.05)' : 'transparent' }}>
                                    <td style={{ fontWeight: 'bold', direction: 'ltr', textAlign: 'right' }}>{cart.phone}</td>
                                    <td style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}>{Number(cart.totalAmount || cart.total || 0).toLocaleString()} د.ع</td>
                                    <td><span className="badge" style={{ backgroundColor: '#34495e' }}>{safeParseItems(cart.cart_data || cart.cartData).length || 0} منتجات</span></td>
                                    <td style={{ fontSize: '0.85rem' }}>{formatDate(cart.updatedAt)}</td>
                                    <td>
                                        {cart.isRecovered === 1 ? (
                                            <span style={{ color: '#27ae60', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                <FontAwesomeIcon icon={faCheckCircle} /> مستردة (تم الشراء)
                                            </span>
                                        ) : (
                                            <span style={{ color: '#e74c3c', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                <FontAwesomeIcon icon={faTimesCircle} /> متروكة
                                            </span>
                                        )}
                                    </td>
                                    <td style={{ textAlign: 'center' }}>
                                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                                            <button 
                                                className="action-btn-icon view"
                                                title="عرض المنتجات"
                                                onClick={() => openCartDetails(cart)}
                                            >
                                                <FontAwesomeIcon icon={faEye} />
                                            </button>
                                            <a 
                                                href={getWhatsAppLink(cart)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="action-btn-icon"
                                                style={{ backgroundColor: 'rgba(37, 211, 102, 0.15)', color: '#25D366', border: '1px solid rgba(37, 211, 102, 0.3)' }}
                                                title="مراسلة عبر واتساب"
                                            >
                                                <FontAwesomeIcon icon={faWhatsapp} />
                                            </a>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {totalPages > 1 && (
                <div className="pagination" style={{ marginTop: '20px' }}>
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

            {/* نافذة عرض تفاصيل السلة */}
            <KidaModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={`محتويات السلة (${selectedCart?.phone})`}
                icon={faShoppingCart}
                maxWidth="600px"
            >
                {selectedCart && safeParseItems(selectedCart.cart_data || selectedCart.cartData).length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                        {safeParseItems(selectedCart.cart_data || selectedCart.cartData).map((item, index) => (
                            <div key={index} style={{ display: 'flex', gap: '15px', padding: '15px', backgroundColor: 'var(--hover-bg)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                                <img 
                                    src={sanitizeUrl(item.variant?.image_url || item.product?.image_url)} 
                                    alt={item.product?.name} 
                                    style={{ width: '70px', height: '70px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                                />
                                <div style={{ flex: 1 }}>
                                    <h4 style={{ margin: '0 0 5px 0', fontSize: '1rem', color: 'var(--text-main)' }}>{item.product?.name}</h4>
                                    {item.variant?.attributes && (
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                                            {Array.isArray(item.variant.attributes) 
                                                ? item.variant.attributes.map(a => a.value).join(' - ') 
                                                : Object.values(item.variant.attributes).map(a => a.value).join(' - ')}
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                                        <span style={{ fontWeight: 'bold', color: 'var(--primary-color)' }}>{(item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price ? item.variant.sale_price : item.variant?.selling_price || 0).toLocaleString()} د.ع</span>
                                        <span style={{ backgroundColor: 'var(--bg-card)', padding: '3px 10px', borderRadius: '20px', border: '1px solid var(--border-color)', fontSize: '0.85rem', fontWeight: 'bold' }}>الكمية: {item.quantity}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)' }}>لا توجد بيانات متاحة للمنتجات.</div>
                )}
            </KidaModal>
        </div>
    );
};

export default AbandonedCartsPage;