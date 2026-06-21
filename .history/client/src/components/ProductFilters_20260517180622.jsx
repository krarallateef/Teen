import React, { useState, useRef, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faTimes,
    faSearch,
    faSortAmountDown,
    faMoneyBillWave,
    faCopyright,
    faPalette,
    faChild,
    faCheck,
    faBoxOpen,
    faChevronDown
} from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';

const ProductFilters = ({
    isFiltersOpen,
    setIsFiltersOpen,
    searchTerm,
    setSearchTerm,
    isResetting,
    resetFilters,
    uniqueColors,
    selectedColor,
    setSelectedColor,
    getFilterCount,
    uniqueSizes,
    selectedSize,
    setSelectedSize,
    priceRange,
    minMaxPrice,
    handlePriceChange,
    sortOrder,
    setSortOrder,
    showArchived,
    brands,
    selectedBrand,
    setSelectedBrand,
    hideOutOfStock,
    setHideOutOfStock
}) => {
    const [isPricePopoverOpen, setIsPricePopoverOpen] = useState(false);
    const pricePopoverRef = useRef(null);
    const { t, i18n } = useTranslation();

    const activeLang = (i18n.language || 'ar').split('-')[0];
    const getLocalizedField = (obj, field) => {
        if (!obj) return '';
        if (activeLang === 'en' && obj[`${field}_en`]) return obj[`${field}_en`];
        if (activeLang === 'ku' && obj[`${field}_ku`]) return obj[`${field}_ku`];
        return obj[field] || '';
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (pricePopoverRef.current && !pricePopoverRef.current.contains(event.target)) {
                setIsPricePopoverOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <aside className={`filters-sidebar ${isFiltersOpen ? 'open' : ''}`}>
          {/* رأس القائمة الجانبية (يظهر فقط في الموبايل) */}
          <div className="filters-sidebar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '10px', borderBottom: '1px solid var(--border-color)' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>{t('store.filter_sort', 'تصفية وفرز')}</h2>
              <button onClick={() => setIsFiltersOpen(false)} style={{ background: 'none', border: 'none', fontSize: '1.4rem', color: 'var(--text-secondary)', cursor: 'pointer' }} aria-label={t('store.close_filters', 'إغلاق الفلاتر')}>
                  <FontAwesomeIcon icon={faTimes} />
              </button>
          </div>

          {/* فلتر الألوان */}
          {uniqueColors && uniqueColors.length > 0 && (
            <div className="filter-group">
              <h3><FontAwesomeIcon icon={faPalette} style={{ color: 'var(--primary-color)' }} /> {t('store.colors', 'الألوان')}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                {uniqueColors.map(color => {
                  const colorValue = typeof color === 'string' ? color : color.value;
                  const count = getFilterCount('color', colorValue);
                  return (
                      <button
                        key={colorValue}
                        onClick={() => setSelectedColor(selectedColor === colorValue ? null : colorValue)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '8px', 
                            background: selectedColor === colorValue ? 'var(--hover-bg)' : 'var(--bg-card)', 
                            border: `1px solid ${selectedColor === colorValue ? 'var(--primary-color)' : 'var(--border-color)'}`, 
                            cursor: 'pointer', width: '100%', padding: '8px', borderRadius: '10px',
                            opacity: count === 0 ? 0.5 : 1, 
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: selectedColor === colorValue ? '0 4px 10px rgba(229, 142, 79, 0.15)' : 'none',
                            transform: selectedColor === colorValue ? 'translateX(-6px)' : 'translateX(0)'
                        }}
                      >
                        <span style={{
                            width: selectedColor === colorValue ? '22px' : '20px', height: selectedColor === colorValue ? '22px' : '20px', borderRadius: '50%', border: '1px solid #ddd',
                            backgroundColor: color.display_value || color, flexShrink: 0, transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}></span>
                        <span style={{ fontSize: '0.85rem', color: selectedColor === colorValue ? 'var(--primary-color)' : 'var(--text-main)', fontWeight: selectedColor === colorValue ? 'bold' : 'normal', flexGrow: 1, textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', transition: 'all 0.3s ease' }}>{getLocalizedField(color, 'value') || colorValue}</span>
                      </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* فلتر العمر/المقاس */}
          {uniqueSizes.length > 0 && (
            <div className="filter-group">
              <h3><FontAwesomeIcon icon={faChild} style={{ color: 'var(--primary-color)' }} /> {t('store.size_age', 'العمر / المقاس')}</h3>
              <div className="filter-chips">
                <button
                  className={`filter-chip ${selectedSize === null ? 'active' : ''}`}
                  onClick={() => setSelectedSize(null)}
                >
                  {t('store.all', 'الكل')}
                </button>
                {uniqueSizes.map(size => {
                  const sizeValue = typeof size === 'string' ? size : size.value;
                  const count = getFilterCount('size', sizeValue);
                  return (
                    <button
                      key={sizeValue}
                      className={`filter-chip ${selectedSize === sizeValue ? 'active' : ''}`}
                      onClick={() => setSelectedSize(selectedSize === sizeValue ? null : sizeValue)}
                      style={{ opacity: count === 0 ? 0.6 : 1, padding: '8px 15px', borderRadius: '10px' }}
                    >
                      {getLocalizedField(size, 'value') || sizeValue} <span style={{fontSize: '0.8em', opacity: 0.8}}>({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* حالة المخزون */}
          <div className="filter-group">
            <h3><FontAwesomeIcon icon={faBoxOpen} style={{ color: 'var(--primary-color)' }} /> {t('store.stock_status', 'حالة المخزون')}</h3>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '8px' }}>
                <input
                    type="checkbox"
                    checked={hideOutOfStock}
                    onChange={(e) => setHideOutOfStock(e.target.checked)}
                    style={{ transform: 'scale(1.2)', accentColor: 'var(--primary-color)' }}
                />
                <span style={{ color: 'var(--text-main)', fontSize: '0.95rem' }}>{t('store.hide_out_of_stock', 'إخفاء المنتجات النافذة')}</span>
            </label>
          </div>

          <div className="filter-group" ref={pricePopoverRef}>
            <h3><FontAwesomeIcon icon={faMoneyBillWave} style={{ color: 'var(--primary-color)' }} /> {t('store.price', 'السعر')} ({t('cart.iqd', 'د.ع')})</h3>
            <div style={{ position: 'relative' }}>
                <button 
                    onClick={() => setIsPricePopoverOpen(!isPricePopoverOpen)}
                    style={{ 
                        width: '100%', padding: '10px 15px', borderRadius: '8px', 
                        border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', 
                        color: 'var(--text-main)', display: 'flex', justifyContent: 'space-between', 
                        alignItems: 'center', cursor: 'pointer', fontSize: '0.95rem'
                    }}
                >
                    <span>
                        {priceRange[0] === (minMaxPrice[0] || 0) && (priceRange[1] === (minMaxPrice[1] || 100000) || priceRange[1] === Infinity) 
                            ? t('store.all_prices', 'جميع الأسعار') 
                            : `${t('store.from', 'من')} ${priceRange[0].toLocaleString()} ${t('store.to', 'إلى')} ${priceRange[1] === Infinity ? t('store.more', 'أكثر') : priceRange[1].toLocaleString()}`}
                    </span>
                    <FontAwesomeIcon icon={faChevronDown} style={{ transition: 'transform 0.3s', transform: isPricePopoverOpen ? 'rotate(180deg)' : 'rotate(0)' }} />
                </button>
                
                {isPricePopoverOpen && (
                    <div style={{ 
                        position: 'absolute', top: '100%', right: 0, width: '100%', 
                        backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', 
                        borderRadius: '8px', padding: '15px', zIndex: 100, 
                        boxShadow: '0 4px 15px rgba(0,0,0,0.1)', marginTop: '5px',
                        direction: 'rtl'
                    }}>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('store.from', 'من')}</label>
                                <div style={{ position: 'relative', width: '100%' }}>
                                    <input 
                                        type="number" 
                                        value={priceRange[0] === '' ? '' : priceRange[0]}
                                        placeholder={minMaxPrice[0]?.toLocaleString()}
                                        onChange={(e) => handlePriceChange(e, 'min')}
                                        onBlur={() => {
                                            if (priceRange[0] !== '' && priceRange[1] !== '' && priceRange[1] !== Infinity && priceRange[0] > priceRange[1]) {
                                                handlePriceChange({ target: { value: priceRange[1] } }, 'min');
                                            }
                                        }}
                                        onKeyDown={(e) => { 
                                            if (e.key === 'Enter') {
                                                if (priceRange[0] !== '' && priceRange[1] !== '' && priceRange[1] !== Infinity && priceRange[0] > priceRange[1]) {
                                                    handlePriceChange({ target: { value: priceRange[1] } }, 'min');
                                                }
                                                setIsPricePopoverOpen(false); 
                                            } 
                                        }}
                                        className="price-popover-input"
                                        min="0"
                                    />
                                    <span style={{ position: 'absolute', left: '6px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontSize: '0.75rem', pointerEvents: 'none', fontWeight: 'bold' }}>{t('cart.iqd', 'د.ع')}</span>
                                </div>
                            </div>
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('store.to', 'إلى')}</label>
                                <div style={{ position: 'relative', width: '100%' }}>
                                    <input 
                                        type="number" 
                                        value={priceRange[1] === Infinity || priceRange[1] === '' ? '' : priceRange[1]}
                                        placeholder={minMaxPrice[1]?.toLocaleString()}
                                        onChange={(e) => handlePriceChange(e, 'max')}
                                        onBlur={() => {
                                            if (priceRange[1] !== '' && priceRange[1] !== Infinity && priceRange[0] !== '' && priceRange[1] < priceRange[0]) {
                                                handlePriceChange({ target: { value: priceRange[0] } }, 'max');
                                            }
                                        }}
                                        onKeyDown={(e) => { 
                                            if (e.key === 'Enter') {
                                                if (priceRange[1] !== '' && priceRange[1] !== Infinity && priceRange[0] !== '' && priceRange[1] < priceRange[0]) {
                                                    handlePriceChange({ target: { value: priceRange[0] } }, 'max');
                                                }
                                                setIsPricePopoverOpen(false); 
                                            } 
                                        }}
                                        className="price-popover-input"
                                        min={priceRange[0] === '' ? 0 : priceRange[0]}
                                    />
                                    <span style={{ position: 'absolute', left: '6px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontSize: '0.75rem', pointerEvents: 'none', fontWeight: 'bold' }}>{t('cart.iqd', 'د.ع')}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
          </div>

          <div className="filter-group">
            <h3><FontAwesomeIcon icon={faSortAmountDown} style={{ color: 'var(--primary-color)' }} /> {t('store.sort', 'ترتيب')}</h3>
            <select
              className="sidebar-select"
              value={sortOrder}
              aria-label="ترتيب المنتجات"
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="">{t('store.default', 'الافتراضي')}</option>
              <option value="asc">{t('store.price_low_high', 'السعر: الأقل أولاً')}</option>
              <option value="desc">{t('store.price_high_low', 'السعر: الأعلى أولاً')}</option>
            </select>
          </div>
        </aside>
    );
};

export default ProductFilters;
