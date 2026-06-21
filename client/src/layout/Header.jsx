import { Link, useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUser, faHeart, faShoppingBag, faArrowUp, faHome, faBars, faTimes, faTshirt, faLayerGroup, faChild, faPhone, faTrash, faSearch, faMoon, faSun, faUserCircle, faSignOutAlt, faCog } from '@fortawesome/free-solid-svg-icons';
import { faFacebookF, faInstagram, faWhatsapp, faTiktok } from '@fortawesome/free-brands-svg-icons';
import { Suspense } from 'react';
import { createPortal } from 'react-dom';
import MiniCart from '../components/MiniCart.jsx';
import { sanitizeUrl } from '../helpers.js';

export default function Header({
  isMobile,
  isAdminPage,
  categories,
  storeLogo,
  isSettingsLoaded,
  searchRef,
  miniCartRef,
  mobileMiniCartRef,
  adminProfileRef,
  isSearchOpen,
  setIsSearchOpen,
  isMiniCartOpen,
  setIsMiniCartOpen,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  isAdminProfileOpen,
  setIsAdminProfileOpen,
  searchInput,
  setSearchInput,
  suggestedProducts,
  isSearching,
  handleSearchSubmit,
  getCartCount,
  cart,
  getCartTotal,
  removeFromCart,
  wishlist,
  hasNotifications,
  isAnimating,
  setIsSlideUpCartOpen,
  toggleTheme,
  isDarkMode,
  shouldShowCategories,
  onLogout,
  onNavClick,
  socialLinks,
}) {
  const location = useLocation();

  return (
    <>
      <div className="header-container">
        <nav className="main-nav">
          {isMobile && (
            <button className="mobile-menu-toggle" aria-label="فتح القائمة" onClick={() => setIsMobileMenuOpen(true)}>
              <FontAwesomeIcon icon={faBars} />
            </button>
          )}
          {!isAdminPage && isMobile && (
            <div className="mobile-search-toggle" style={{ position: 'absolute', left: '15px', top: '50%', transform: 'translateY(-50%)', zIndex: 100, display: 'flex', alignItems: 'center', gap: '10px' }} ref={searchRef}>
              <button className="nav-icon-link" aria-label="بحث" onClick={() => { setIsMiniCartOpen(false); setIsSearchOpen(!isSearchOpen); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '5px', color: 'var(--primary-color)', fontSize: '1.3rem' }}>
                <FontAwesomeIcon icon={faSearch} />
              </button>
              <div className="cart-nav-item" ref={mobileMiniCartRef}>
                <button
                  className="nav-icon-link"
                  aria-label="سلة التسوق"
                  onClick={() => { setIsSearchOpen(false); setIsMiniCartOpen(!isMiniCartOpen); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '5px', color: 'var(--primary-color)', fontSize: '1.3rem', textDecoration: 'none' }}
                >
                  <span className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`} style={{ margin: 0 }}>
                    <FontAwesomeIcon icon={faShoppingBag} />
                    {getCartCount() > 0 && <span className="cart-badge" style={{ top: '-8px', right: '-10px' }}>{getCartCount()}</span>}
                  </span>
                </button>
                <div className={`mini-cart-dropdown ${isMiniCartOpen ? 'show' : ''}`} style={{ position: 'absolute', top: '150%', left: '0', width: '280px', padding: '15px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', zIndex: 1050, boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
                  <Suspense fallback={<div style={{ padding: '20px', textAlign: 'center' }}>...</div>}>
                    <MiniCart isOpen={isMiniCartOpen} cart={cart} getCartTotal={getCartTotal} removeFromCart={removeFromCart} onClose={() => setIsMiniCartOpen(false)} />
                  </Suspense>
                </div>
              </div>
              <div className={`mini-cart-dropdown ${isSearchOpen ? 'show' : ''}`} style={{ position: 'absolute', top: '150%', left: '-5px', width: '280px', padding: '15px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', zIndex: 1050, boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
                <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <input
                      type="text"
                      aria-label="ابحث عن منتج"
                      autoFocus={isSearchOpen}
                      placeholder="ابحث عن منتج..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      style={{ width: '100%', padding: '10px 15px 10px 35px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '1rem', boxSizing: 'border-box' }}
                    />
                    {searchInput && (
                      <button
                        type="button"
                        aria-label="مسح البحث"
                        onClick={() => { setSearchInput(''); }}
                        style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', fontSize: '1rem', padding: '0 5px' }}
                      >
                        <FontAwesomeIcon icon={faTimes} />
                      </button>
                    )}
                  </div>
                  <button type="submit" aria-label="تنفيذ البحث" style={{ backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', padding: '0 15px', cursor: 'pointer' }}>
                    <FontAwesomeIcon icon={faSearch} />
                  </button>
                </form>

                {searchInput.trim().length > 1 && (
                  <div className="search-suggestions-container">
                    {isSearching ? (
                      <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>جاري البحث...</div>
                    ) : suggestedProducts.length > 0 ? (
                      <ul className="search-suggestions-list">
                        {suggestedProducts.map((p) => (
                          <li key={p.id}>
                            <Link to={`/product/${p.slug || p.id}`} onClick={() => { setIsSearchOpen(false); setSearchInput(''); }} className="search-suggestion-item">
                              <img src={sanitizeUrl(p.image_url) || 'https://placehold.co/40x40'} alt={p.name} className="search-suggestion-img" loading="lazy" width="45" height="45" />
                              <span className="search-suggestion-title">{p.name}</span>
                            </Link>
                          </li>
                        ))}
                        <li>
                          <button onClick={handleSearchSubmit} style={{ width: '100%', padding: '10px', background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' }}>
                            عرض جميع النتائج
                          </button>
                        </li>
                      </ul>
                    ) : (
                      <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>لا توجد منتجات مطابقة</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <Link to="/" className="nav-right nav-logo-link" style={{ flexShrink: 0, textDecoration: 'none' }}>
            {storeLogo ? <img src={sanitizeUrl(storeLogo)} alt="Logo" className="nav-logo-img" width="150" height="50" /> : (isSettingsLoaded ? <span className="nav-logo-text">متجر كيدا شوب</span> : <div style={{ height: '50px', width: '100px' }}></div>)}
          </Link>

          <div className="nav-center">
            {!isAdminPage && (
              <>
                <Link to="/" className="nav-link">الرئيسية</Link>
                {categories.map((cat) => (
                  <Link key={cat.id} to={`/category/${cat.slug || cat.name}`} className="nav-link">{cat.name}</Link>
                ))}
              </>
            )}
          </div>

          <div className="nav-left">
            {!isAdminPage ? (
              <>
                {!isMobile && (
                  <div className="search-nav-item" ref={searchRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <button className="nav-icon-link" aria-label="البحث" title="البحث" onClick={(e) => { e.preventDefault(); setIsSearchOpen(!isSearchOpen); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                      <FontAwesomeIcon icon={faSearch} />
                    </button>
                    <div className={`mini-cart-dropdown ${isSearchOpen ? 'show' : ''}`} style={{ width: '300px', padding: '15px' }}>
                      <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '8px' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                          <input
                            type="text"
                            aria-label="ابحث عن منتج"
                            autoFocus={isSearchOpen}
                            placeholder="ابحث عن منتج..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            style={{ width: '100%', padding: '10px 15px 10px 35px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none', fontSize: '0.95rem', boxSizing: 'border-box' }}
                          />
                          {searchInput && (
                            <button
                              type="button"
                              aria-label="مسح البحث"
                              onClick={() => { setSearchInput(''); }}
                              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#999', cursor: 'pointer', fontSize: '1rem', padding: '0 5px' }}
                            >
                              <FontAwesomeIcon icon={faTimes} />
                            </button>
                          )}
                        </div>
                        <button type="submit" aria-label="تنفيذ البحث" style={{ backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '8px', padding: '0 15px', cursor: 'pointer', transition: '0.2s' }}>
                          <FontAwesomeIcon icon={faSearch} />
                        </button>
                      </form>

                      {searchInput.trim().length > 1 && (
                        <div className="search-suggestions-container">
                          {isSearching ? (
                            <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>جاري البحث...</div>
                          ) : suggestedProducts.length > 0 ? (
                            <ul className="search-suggestions-list">
                              {suggestedProducts.map((p) => (
                                <li key={p.id}>
                                  <Link to={`/product/${p.slug || p.id}`} onClick={() => { setIsSearchOpen(false); setSearchInput(''); }} className="search-suggestion-item">
                                    <img src={sanitizeUrl(p.image_url) || 'https://placehold.co/40x40'} alt={p.name} className="search-suggestion-img" loading="lazy" width="45" height="45" />
                                    <span className="search-suggestion-title">{p.name}</span>
                                  </Link>
                                </li>
                              ))}
                              <li>
                                <button onClick={handleSearchSubmit} style={{ width: '100%', padding: '10px', background: 'none', border: 'none', color: 'var(--primary-color)', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' }}>
                                  عرض جميع النتائج
                                </button>
                              </li>
                            </ul>
                          ) : (
                            <div style={{ padding: '15px', textAlign: 'center', fontSize: '0.9rem', color: '#888' }}>لا توجد منتجات مطابقة</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <Link to="/account" className="nav-icon-link" aria-label="حسابي" title="حسابي">
                  <span className="cart-icon-wrapper">
                    <FontAwesomeIcon icon={faUser} />
                    {hasNotifications && <span className="notification-dot-badge"></span>}
                  </span>
                </Link>
                <Link to="/wishlist" className="nav-icon-link" aria-label="المفضلة" title="المفضلة">
                  <span className="cart-icon-wrapper">
                    <FontAwesomeIcon icon={faHeart} />
                    {wishlist.length > 0 && <span className="cart-badge">{wishlist.length}</span>}
                  </span>
                </Link>
                <div className="cart-nav-item" ref={miniCartRef}>
                  <Link
                    to="/cart"
                    className="nav-icon-link"
                    aria-label="سلة التسوق"
                    title="سلة التسوق"
                    onClick={(e) => {
                      if (isMobile) {
                        e.preventDefault();
                        setIsMiniCartOpen(!isMiniCartOpen);
                      }
                    }}
                  >
                    <span className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`}>
                      <FontAwesomeIcon icon={faShoppingBag} />
                      {getCartCount() > 0 && <span className="cart-badge">{getCartCount()}</span>}
                    </span>
                  </Link>
                  <Suspense fallback={null}>
                    <MiniCart isOpen={isMiniCartOpen} cart={cart} getCartTotal={getCartTotal} removeFromCart={removeFromCart} onClose={() => setIsMiniCartOpen(false)} />
                  </Suspense>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <button className="nav-icon-link" onClick={toggleTheme} title="تبديل مظهر اللوحة" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem' }}>
                  <FontAwesomeIcon icon={isDarkMode ? faSun : faMoon} />
                </button>

                <div className="cart-nav-item" ref={adminProfileRef}>
                  <button
                    className="nav-icon-link"
                    onClick={() => setIsAdminProfileOpen(!isAdminProfileOpen)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem' }}
                  >
                    <FontAwesomeIcon icon={faUserCircle} />
                  </button>
                  <div className={`mini-cart-dropdown ${isAdminProfileOpen ? 'show' : ''}`} style={{ width: '200px', left: 0, padding: '10px' }}>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      <li style={{ padding: '10px', borderBottom: '1px solid var(--border-color)', fontWeight: 'bold', color: 'var(--text-main)', textAlign: 'center' }}>
                        المدير
                      </li>
                      <li>
                        <Link to="/kida-secure-panel/settings" onClick={() => setIsAdminProfileOpen(false)} className="mini-cart-btn view-cart" style={{ display: 'block', margin: '10px 0', border: 'none' }}>
                          <FontAwesomeIcon icon={faCog} style={{ marginLeft: '8px' }} /> الملف الشخصي
                        </Link>
                      </li>
                      <li>
                        <button onClick={onLogout} className="mini-cart-btn checkout" style={{ display: 'block', width: '100%', backgroundColor: '#e74c3c' }}>
                          <FontAwesomeIcon icon={faSignOutAlt} style={{ marginLeft: '8px' }} /> تسجيل الخروج
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>
      </div>

      {isMobile && typeof document !== 'undefined' && createPortal(
        <>
          <div className={`mobile-sidebar ${isMobileMenuOpen ? 'open' : ''}`}>
            <div className="mobile-sidebar-header">
              <h3>الأقسام</h3>
              <button className="close-sidebar-btn" aria-label="إغلاق القائمة" onClick={() => setIsMobileMenuOpen(false)}>
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>
            <div className="mobile-nav-links">
              <Link to="/" className="mobile-nav-link" onClick={() => setIsMobileMenuOpen(false)}>
                <FontAwesomeIcon icon={faHome} />
                <span>الرئيسية</span>
              </Link>
              {categories.map((cat) => (
                <Link key={cat.id} to={`/category/${cat.slug || cat.name}`} className="mobile-nav-link" onClick={() => setIsMobileMenuOpen(false)}>
                  {cat.image_url ? (
                    <img src={sanitizeUrl(cat.image_url)} alt={cat.name} style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <FontAwesomeIcon icon={cat.name.includes('فساتين') ? faTshirt : (cat.name.includes('أطقم') ? faChild : faLayerGroup)} />
                  )}
                  <span>{cat.name}</span>
                </Link>
              ))}
            </div>

            <div className="mobile-social-links">
              {socialLinks?.whatsapp && (
                <a href={sanitizeUrl(`https://api.whatsapp.com/send?phone=${encodeURIComponent(socialLinks.whatsapp)}`)} target="_blank" rel="noopener noreferrer" aria-label="تواصل معنا عبر واتساب" className="mobile-social-link whatsapp">
                  <FontAwesomeIcon icon={faWhatsapp} />
                </a>
              )}
              {socialLinks?.facebook && (
                <a href={sanitizeUrl(socialLinks.facebook)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على فيسبوك" className="mobile-social-link facebook">
                  <FontAwesomeIcon icon={faFacebookF} />
                </a>
              )}
              {socialLinks?.instagram && (
                <a href={sanitizeUrl(socialLinks.instagram)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على انستغرام" className="mobile-social-link instagram">
                  <FontAwesomeIcon icon={faInstagram} />
                </a>
              )}
              {socialLinks?.tiktok && (
                <a href={sanitizeUrl(socialLinks.tiktok)} target="_blank" rel="noopener noreferrer" aria-label="صفحتنا على تيك توك" className="mobile-social-link tiktok">
                  <FontAwesomeIcon icon={faTiktok} />
                </a>
              )}
            </div>
          </div>
          {isMobileMenuOpen && (<div className="mobile-sidebar-overlay" onClick={() => setIsMobileMenuOpen(false)}></div>)}

          <nav className="mobile-bottom-nav">
            <Link to="/" onClick={onNavClick} aria-label="الرئيسية" className={`mobile-nav-item ${location.pathname === '/' ? 'active' : ''}`}>
              <FontAwesomeIcon icon={faHome} />
              <span>الرئيسية</span>
            </Link>
            <Link to="/wishlist" onClick={onNavClick} aria-label="المفضلة" className={`mobile-nav-item ${location.pathname.startsWith('/wishlist') ? 'active' : ''}`}>
              <div className="cart-icon-wrapper">
                <FontAwesomeIcon icon={faHeart} />
                {wishlist.length > 0 && <span className="cart-badge" style={{ top: '-8px', right: '-14px', transform: 'scale(0.85)' }}>{wishlist.length}</span>}
              </div>
              <span>المفضلة</span>
            </Link>
            <button onClick={() => { onNavClick(); setIsSlideUpCartOpen(true); }} aria-label="السلة" className={`mobile-nav-item ${false ? 'active' : ''}`} style={{ background: 'none', border: 'none', padding: 0 }}>
              <div className={`cart-icon-wrapper ${isAnimating ? 'bump' : ''}`}>
                <FontAwesomeIcon icon={faShoppingBag} />
                {getCartCount() > 0 && <span className="cart-badge" style={{ top: '-8px', right: '-14px', transform: 'scale(0.85)' }}>{getCartCount()}</span>}
              </div>
              <span>السلة</span>
            </button>
            <Link to="/account" onClick={onNavClick} aria-label="حسابي" className={`mobile-nav-item ${location.pathname.startsWith('/account') ? 'active' : ''}`}>
              <div className="cart-icon-wrapper">
                <FontAwesomeIcon icon={faUser} />
                {hasNotifications && <span className="notification-dot-badge" style={{ top: '-4px', right: '-6px' }}></span>}
              </div>
              <span>حسابي</span>
            </Link>
          </nav>
        </>,
        document.body
      )}
    </>
  );
}
