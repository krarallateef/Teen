import React from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrash, faTruckFast } from '@fortawesome/free-solid-svg-icons';
import { sanitizeUrl } from '../helpers.js';
import { useTranslation } from 'react-i18next';

const isFreeShipping = (product) => {
  if (!product || !product.settings) return false;
  let settings = product.settings;
  if (typeof settings === 'string') {
    try { settings = JSON.parse(settings); } catch(e) { return false; }
  }
  return settings.free_shipping === true || settings.free_shipping === 'true';
};

const MiniCart = React.memo(({
  isOpen,
  cart,
  getCartTotal,
  getShippingCost,
  removeFromCart,
  updateQuantity,
  onClose,
}) => {
  const { t, i18n } = useTranslation();
  const activeLang = (i18n.language || 'ar').split('-')[0];
  const getLocalizedField = (obj, field) => {
      if (!obj) return '';
      if (activeLang === 'en' && obj[`${field}_en`]) return obj[`${field}_en`];
      if (activeLang === 'ku' && obj[`${field}_ku`]) return obj[`${field}_ku`];
      return obj[field] || '';
  };

  const hasFreeShipping = cart.some(item => isFreeShipping(item.product));
  const effectiveTotal = hasFreeShipping && getShippingCost ? Math.max(0, Number(getCartTotal() || 0) - Number(getShippingCost() || 0)) : Number(getCartTotal() || 0);

  return (
    <div className={`mini-cart-dropdown ${isOpen ? 'show' : ''}`}>
      {cart.length === 0 ? (
        <p className="empty-mini-cart">{t('cart.empty_cart', 'السلة فارغة')}</p>
      ) : (
        <>
          <ul className="mini-cart-items">
            {cart.slice(0, 3).map((item, index) => (
              <li key={index} className="mini-cart-item">
                <img src={sanitizeUrl(item.variant?.image_url || item.product?.image_url) || 'https://placehold.co/50x50'} alt={item.product?.name || 'المنتج'} loading="lazy" decoding="async" width="50" height="50" />
                <div className="mini-cart-item-info">
                  <span className="mini-cart-name">{getLocalizedField(item.product, 'name') || item.product.name}</span>
                  {isFreeShipping(item.product) && (
                      <span className="free-shipping-badge" style={{ fontSize: '0.65rem', padding: '2px 8px 2px 12px', alignSelf: 'flex-start', marginTop: '4px', filter: 'none', boxShadow: 'none' }}>
                          <FontAwesomeIcon icon={faTruckFast} /> {t('cart.free_delivery', 'توصيل مجاني')}
                      </span>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px' }}>
                    <span className="mini-cart-price">
                      {Number((item.variant?.sale_price > 0 && item.variant?.sale_price < item.variant?.selling_price) ? item.variant.sale_price : (item.variant?.selling_price || item.price || 0)).toLocaleString()} {t('cart.iqd', 'د.ع')}
                    </span>
                    <div className="mini-cart-quantity-control" style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none', background: 'transparent', padding: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', borderRadius: '6px', overflow: 'hidden', backgroundColor: 'var(--hover-bg)' }}>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if ((item.quantity || 1) < item.variant.stock_quantity) {
                                        updateQuantity(item.variant.id, (item.quantity || 1) + 1);
                                    }
                                }}
                                disabled={(item.quantity || 1) >= item.variant.stock_quantity}
                                style={{ background: 'transparent', border: 'none', padding: '2px 8px', cursor: ((item.quantity || 1) >= item.variant.stock_quantity) ? 'not-allowed' : 'pointer', color: ((item.quantity || 1) >= item.variant.stock_quantity) ? '#ccc' : 'var(--text-main)', fontSize: '1rem', fontWeight: 'bold' }}
                            >+</button>
                            <span style={{ padding: '0 6px', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-main)', minWidth: '20px', textAlign: 'center' }}>{item.quantity || 1}</span>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if ((item.quantity || 1) > 1) {
                                        updateQuantity(item.variant.id, (item.quantity || 1) - 1);
                                    }
                                }}
                                style={{ background: 'transparent', border: 'none', padding: '2px 8px', cursor: 'pointer', color: 'var(--text-main)', fontSize: '1rem', fontWeight: 'bold' }}
                            >-</button>
                        </div>
                        <button 
                          className="mini-cart-quantity-btn trash"
                          style={{ border: 'none', background: 'transparent', boxShadow: 'none' }}
                          onClick={(e) => { 
                              e.preventDefault(); 
                              e.stopPropagation(); 
                              removeFromCart(item.variant.id);
                          }}
                      title={t('cart.remove_item', 'حذف من السلة')}
                        >
                            <FontAwesomeIcon icon={faTrash} style={{ fontSize: '0.8rem', color: '#e74c3c' }} />
                        </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {cart.length > 3 && <p className="more-items">+{cart.length - 3} {t('cart.other_products', 'منتجات أخرى')}</p>}
          <div className="mini-cart-total">
            <span>{t('cart.total', 'المجموع:')}</span>
            <span>{effectiveTotal.toLocaleString()} {t('cart.iqd', 'د.ع')}</span>
          </div>
          <div className="mini-cart-actions">
            <Link to="/cart" className="mini-cart-btn view-cart" onClick={onClose}>{t('cart.view_cart', 'عرض السلة')}</Link>
            <Link to="/checkout" className="mini-cart-btn checkout" onClick={onClose}>{t('cart.checkout', 'إتمام الطلب')}</Link>
          </div>
        </>
      )}
    </div>
  );
});

export default MiniCart;