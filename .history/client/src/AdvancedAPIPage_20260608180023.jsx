import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faKey, faCopy, faSyncAlt, faSave, faVial, faDownload, faLink, faShareNodes } from '@fortawesome/free-solid-svg-icons';
import { faFacebook, faWordpress } from '@fortawesome/free-brands-svg-icons';
import './App.css';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const AdvancedAPIPage = () => {
    const [apiToken, setApiToken] = useState('');
    const [metaPixelId, setMetaPixelId] = useState('');
    const [metaAccessToken, setMetaAccessToken] = useState('');
    const [metaTestCode, setMetaTestCode] = useState('');
    const [fbPageId, setFbPageId] = useState('');
    const [igAccountId, setIgAccountId] = useState('');
    const [threadsUserId, setThreadsUserId] = useState('');
    const [testPublishLoading, setTestPublishLoading] = useState(false);
    const [loading, setLoading] = useState(false);
    const [enableConversionsApi, setEnableConversionsApi] = useState(false);
    const [testLoading, setTestLoading] = useState(false);
    const [wooUrl, setWooUrl] = useState('');
    const [wooKey, setWooKey] = useState('');
    const [wooSecret, setWooSecret] = useState('');
    const [syncLoading, setSyncLoading] = useState(false);
    const [previewProducts, setPreviewProducts] = useState([]);
    const [selectedPreviewProducts, setSelectedPreviewProducts] = useState([]);
    const [filterCategory, setFilterCategory] = useState('');
    const [hideOutOfStock, setHideOutOfStock] = useState(false);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            if (!token) return;
            const res = await fetch('/api/settings', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.store_api_token) setApiToken(data.store_api_token);
            if (data.facebook_pixel_id) setMetaPixelId(data.facebook_pixel_id);
            if (data.meta_access_token) setMetaAccessToken(data.meta_access_token);
            if (data.meta_test_event_code) setMetaTestCode(data.meta_test_event_code);
            if (data.fb_page_id) setFbPageId(data.fb_page_id);
            if (data.ig_account_id) setIgAccountId(data.ig_account_id);
            if (data.threads_user_id) setThreadsUserId(data.threads_user_id);
            if (data.enable_conversions_api) setEnableConversionsApi(data.enable_conversions_api === 'true');
            if (data.woocommerce_url) setWooUrl(data.woocommerce_url);
            if (data.woocommerce_consumer_key) setWooKey(data.woocommerce_consumer_key);
            if (data.woocommerce_consumer_secret) setWooSecret(data.woocommerce_consumer_secret);
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const generateToken = async () => {
        if (!window.confirm('هل أنت متأكد من توليد توكن جديد؟ سيتوقف التوكن القديم عن العمل فوراً.')) return;
        
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/settings/generate-api-token', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            setApiToken(data.token);
            alert('تم توليد توكن جديد بنجاح ✅');
        } catch (error) {
            alert('فشل توليد التوكن');
        }
    };

    const copyToken = () => {
        navigator.clipboard.writeText(apiToken);
        alert('تم نسخ التوكن إلى الحافظة');
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        
        try {
            const settings = {
                facebook_pixel_id: metaPixelId,
                meta_access_token: metaAccessToken,
                meta_test_event_code: metaTestCode,
                fb_page_id: fbPageId,
                ig_account_id: igAccountId,
                threads_user_id: threadsUserId,
                enable_conversions_api: String(enableConversionsApi),
                woocommerce_url: wooUrl,
                woocommerce_consumer_key: wooKey,
                woocommerce_consumer_secret: wooSecret
            };

            const promises = Object.entries(settings).map(([key, value]) => 
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ key, value })
                })
            );

            await Promise.all(promises);
            alert('تم حفظ الإعدادات بنجاح ✅');
        } catch (error) {
            alert('فشل الحفظ ❌');
        } finally {
            setLoading(false);
        }
    };

    const handleTestConnection = async () => {
        setTestLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/settings/test-meta-api', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` 
                },
                body: JSON.stringify({
                    pixelId: metaPixelId,
                    accessToken: metaAccessToken,
                    testCode: metaTestCode
                })
            });
            const data = await res.json();
            if (res.ok) {
                alert(`✅ ${data.message}`);
            } else {
                alert(`❌ ${data.message || 'فشل الاتصال'}\n${data.error ? JSON.stringify(data.error, null, 2) : ''}`);
            }
        } catch (error) {
            alert('فشل الاتصال بالخادم');
        } finally {
            setTestLoading(false);
        }
    };

    const handleTestPublish = async () => {
        if (!metaAccessToken || (!fbPageId && !igAccountId && !threadsUserId)) {
            alert('يرجى التأكد من إدخال التوكن ومعرف صفحة فيسبوك أو إنستغرام.');
            return;
        }
        setTestPublishLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/social-sync/test-publish', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` 
                },
                body: JSON.stringify({
                    metaToken: metaAccessToken,
                    fbPageId: fbPageId,
                    igAccountId: igAccountId,
                    threadsUserId: threadsUserId
                })
            });
            const data = await res.json();
            if (res.ok) {
                let msg = 'نتائج الاختبار:\n\n';
                if (data.outcomes.facebook) msg += `فيسبوك: ${data.outcomes.facebook.success ? 'نجاح ✅' : 'فشل ❌ ' + (data.outcomes.facebook.error || '')}\n`;
                if (data.outcomes.instagram) msg += `إنستغرام: ${data.outcomes.instagram.success ? 'نجاح ✅' : 'فشل ❌ ' + (data.outcomes.instagram.error || '')}\n`;
                if (data.outcomes.threads) msg += `ثريدز: ${data.outcomes.threads.success ? 'نجاح ✅' : 'فشل ❌ ' + (data.outcomes.threads.error || '')}`;
                alert(msg);
            } else {
                alert(`❌ ${data.error || 'فشل الاتصال'}\n${data.details || ''}`);
            }
        } catch (error) {
            alert('فشل الاتصال بالخادم');
        } finally {
            setTestPublishLoading(false);
        }
    };

    const handleWooPreview = async () => {
        setSyncLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/integrations/woocommerce/preview', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok) {
                setPreviewProducts(data);
                // تحديد المنتجات الجديدة تلقائياً
                setSelectedPreviewProducts(data.filter(p => !p.exists).map(p => p.id));
            } else {
                alert(`❌ ${data.message || 'فشل جلب المعاينة'}\n${data.error ? JSON.stringify(data.error) : ''}`);
            }
        } catch (error) {
            alert('فشل الاتصال بالخادم');
        } finally {
            setSyncLoading(false);
        }
    };

    const handleImportSelected = async () => {
        if (selectedPreviewProducts.length === 0) return;
        
        setSyncLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        
        const productsToImport = previewProducts.filter(p => selectedPreviewProducts.includes(p.id));

        try {
            const res = await fetch('/api/integrations/woocommerce/save', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` 
                },
                body: JSON.stringify({ products: productsToImport })
            });
            const data = await res.json();
            if (res.ok) {
                alert(`✅ ${data.message}`);
                setPreviewProducts([]); // مسح المعاينة بعد النجاح
                setSelectedPreviewProducts([]);
            } else {
                alert(`❌ ${data.message || 'فشل الاستيراد'}\n${data.error ? JSON.stringify(data.error) : ''}`);
            }
        } catch (error) {
            alert('فشل الاتصال بالخادم');
        } finally {
            setSyncLoading(false);
        }
    };

    const handleWooStockSync = async () => {
        if (!window.confirm('سيتم تحديث مخزون المنتجات المتطابقة من WooCommerce. هل تريد المتابعة؟')) return;
        
        setSyncLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/integrations/woocommerce/sync-stock', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            alert(res.ok ? `✅ ${data.message}` : `❌ ${data.message || 'فشل المزامنة'}\n${data.error ? JSON.stringify(data.error) : ''}`);
        } catch (error) {
            alert('فشل الاتصال بالخادم');
        } finally {
            setSyncLoading(false);
        }
    };

    const uniqueCategories = [...new Set(previewProducts.flatMap(p => p.categories ? p.categories.map(c => c.name) : []))];

    const filteredPreviewProducts = previewProducts.filter(p => {
        if (hideOutOfStock && (p.stock_quantity === 0 || p.stock_status === 'outofstock')) return false;
        if (!filterCategory) return true;
        return p.categories && p.categories.some(c => c.name === filterCategory);
    });

    return (
        <div className="container settings-page">
            <h1>API المتقدم والربط 🔌</h1>
            <div className="settings-card">
                
                {/* قسم Store API Token */}
                <div className="settings-section">
                    <h3><FontAwesomeIcon icon={faKey} /> Store API Token</h3>
                    <p className="help-text" style={{fontSize: '0.9rem', color: '#666', marginBottom: '15px'}}>
                        هذا التوكن يستخدم للربط البرمجي مع تطبيقات خارجية أو لتمكين المطورين من الوصول لبيانات المتجر.
                        <br /><strong>تنبيه:</strong> حافظ على سرية هذا التوكن.
                    </p>
                    <div className="form-group" style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
                        <input 
                            type="password" 
                            value={apiToken} 
                            readOnly 
                            placeholder="لم يتم توليد توكن بعد"
                            style={{backgroundColor: '#f3f4f6', fontFamily: 'monospace', direction: 'ltr', color: '#333'}}
                        />
                        <button type="button" onClick={copyToken} className="action-button edit" title="نسخ" disabled={!apiToken} style={{minWidth: '40px'}}>
                            <FontAwesomeIcon icon={faCopy} style={{marginLeft: 0}} />
                        </button>
                        <button type="button" onClick={generateToken} className="action-button delete" title="توليد جديد" style={{minWidth: '40px'}}>
                            <FontAwesomeIcon icon={faSyncAlt} style={{marginLeft: 0}} />
                        </button>
                    </div>
                </div>

                <hr style={{ margin: '30px 0', border: '0', borderTop: '1px solid var(--border-color)' }} />

                {/* قسم Meta Developers */}
                <form onSubmit={handleSave}>
                    <div className="settings-section">
                        <h3><FontAwesomeIcon icon={faFacebook} /> Meta Developers (Conversions API)</h3>
                        <p className="help-text" style={{fontSize: '0.9rem', color: '#666', marginBottom: '15px'}}>
                            إعدادات الربط المتقدم مع فيسبوك (Meta) لتتبع الأحداث بدقة أعلى عبر الـ Server-Side API (CAPI).
                        </p>
                        
                        <div className="form-group checkbox-group" style={{marginBottom: '20px'}}>
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                                <input 
                                    type="checkbox" 
                                    checked={enableConversionsApi} 
                                    onChange={(e) => setEnableConversionsApi(e.target.checked)} 
                                />
                                تفعيل Conversions API
                            </label>
                        </div>

                        <div className="form-group">
                            <label>Pixel ID:</label>
                            <input 
                                type="text" 
                                value={metaPixelId} 
                                onChange={(e) => setMetaPixelId(e.target.value)} 
                                placeholder="مثال: 123456789012345"
                                style={{direction: 'ltr'}}
                            />
                        </div>

                        {enableConversionsApi && (
                        <>
                        <div className="form-group">
                            <label>Access Token (Conversions API):</label>
                            <textarea 
                                value={metaAccessToken} 
                                onChange={(e) => setMetaAccessToken(e.target.value)} 
                                placeholder="EAAB..."
                                style={{minHeight: '80px', fontFamily: 'monospace', direction: 'ltr'}}
                            />
                            <p className="help-text" style={{fontSize: '0.8rem', color: '#666', marginTop: '5px'}}>
                                يمكنك الحصول عليه من Events Manager &gt; Settings &gt; Generate Access Token.
                            </p>
                        </div>

                        <div className="form-group">
                            <label>Test Event Code (اختياري):</label>
                            <input 
                                type="text" 
                                value={metaTestCode} 
                                onChange={(e) => setMetaTestCode(e.target.value)} 
                                placeholder="TEST12345"
                                style={{direction: 'ltr'}}
                            />
                            <p className="help-text" style={{fontSize: '0.8rem', color: '#666', marginTop: '5px'}}>
                                يستخدم لاختبار الأحداث في Events Manager &gt; Test Events.
                            </p>
                        </div>

                        <div className="form-group">
                            <label>معرف صفحة فيسبوك (FB Page ID):</label>
                            <input 
                                type="text" 
                                value={fbPageId} 
                                onChange={(e) => setFbPageId(e.target.value)} 
                                placeholder="مثال: 368888880150683"
                                style={{direction: 'ltr'}}
                            />
                        </div>

                        <div className="form-group">
                            <label>معرف حساب إنستغرام (IG Account ID):</label>
                            <input 
                                type="text" 
                                value={igAccountId} 
                                onChange={(e) => setIgAccountId(e.target.value)} 
                                placeholder="مثال: 17841403595075627"
                                style={{direction: 'ltr'}}
                            />
                        </div>

                        <div className="form-group">
                            <label>معرف مستخدم ثريدز (Threads User ID):</label>
                            <input 
                                type="text" 
                                value={threadsUserId} 
                                onChange={(e) => setThreadsUserId(e.target.value)} 
                                placeholder="مثال: 6899890550111223"
                                style={{direction: 'ltr'}}
                            />
                        </div>

                        <button 
                            type="button" 
                            onClick={handleTestConnection} 
                            className="action-button" 
                            style={{backgroundColor: '#6c757d', marginTop: '10px', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px'}}
                            disabled={testLoading || !metaPixelId || !metaAccessToken}
                        >
                            {testLoading ? 'جاري الاختبار...' : <><FontAwesomeIcon icon={faVial} /> اختبار الاتصال</>}
                        </button>
                        <button 
                            type="button" 
                            onClick={handleTestPublish} 
                            className="action-button view" 
                            style={{backgroundColor: '#8e44ad', marginTop: '10px', marginRight: '10px', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px'}}
                            disabled={testPublishLoading || !metaAccessToken || (!fbPageId && !igAccountId && !threadsUserId)}
                        >
                            {testPublishLoading ? 'جاري الاختبار...' : <><FontAwesomeIcon icon={faShareNodes} /> اختبار النشر الآلي</>}
                        </button>
                        </>
                        )}
                    </div>

                    <hr style={{ margin: '30px 0', border: '0', borderTop: '1px solid var(--border-color)' }} />

                    {/* قسم WooCommerce */}
                    <div className="settings-section">
                        <h3><FontAwesomeIcon icon={faWordpress} /> ربط WooCommerce</h3>
                        <p className="help-text" style={{fontSize: '0.9rem', color: '#666', marginBottom: '15px'}}>
                            أدخل بيانات متجرك على ووردبريس لجلب المنتجات تلقائياً.
                        </p>
                        
                        <div className="form-group">
                            <label>رابط المتجر (Store URL):</label>
                            <input 
                                type="url" 
                                value={wooUrl} 
                                onChange={(e) => setWooUrl(e.target.value)} 
                                placeholder="https://example.com"
                                style={{direction: 'ltr'}}
                            />
                        </div>
                        <div className="form-group">
                            <label>Consumer Key (CK):</label>
                            <input 
                                type="text" 
                                value={wooKey} 
                                onChange={(e) => setWooKey(e.target.value)} 
                                placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxx"
                                style={{direction: 'ltr'}}
                            />
                        </div>
                        <div className="form-group">
                            <label>Consumer Secret (CS):</label>
                            <input 
                                type="password" 
                                value={wooSecret} 
                                onChange={(e) => setWooSecret(e.target.value)} 
                                placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxx"
                                style={{direction: 'ltr'}}
                            />
                        </div>

                        <button 
                            type="button" 
                            onClick={handleWooPreview} 
                            className="action-button" 
                            style={{backgroundColor: '#9b59b6', marginTop: '10px', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px'}}
                            disabled={syncLoading || !wooUrl || !wooKey || !wooSecret}
                        >
                            {syncLoading ? 'جاري الجلب...' : <><FontAwesomeIcon icon={faDownload} /> معاينة المنتجات</>}
                        </button>
                        <button 
                            type="button" 
                            onClick={handleWooStockSync} 
                            className="action-button" 
                            style={{backgroundColor: '#e67e22', marginTop: '10px', marginRight: '10px', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px'}}
                            disabled={syncLoading || !wooUrl || !wooKey || !wooSecret}
                        >
                            {syncLoading ? 'جاري العمل...' : <><FontAwesomeIcon icon={faSyncAlt} /> تحديث المخزون فقط</>}
                        </button>

                        {syncLoading && (
                            <div style={{marginTop: '20px'}}>
                                <div className="progress-bar-container">
                                    <div className="progress-bar-fill"></div>
                                </div>
                                <p style={{textAlign: 'center', fontSize: '0.9rem', color: '#666', marginTop: '8px'}}>
                                    جاري الاتصال بـ WooCommerce ومعالجة البيانات... يرجى الانتظار.
                                </p>
                            </div>
                        )}

                        {previewProducts.length > 0 && (
                            <div className="preview-section" style={{marginTop: '20px', borderTop: '1px dashed #ccc', paddingTop: '20px'}}>
                                <h4>معاينة المنتجات ({previewProducts.length})</h4>
                                
                                <div style={{marginBottom: '15px', display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap'}}>
                                    <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                                        <label>تصفية حسب الفئة:</label>
                                        <select 
                                            value={filterCategory} 
                                            onChange={(e) => setFilterCategory(e.target.value)}
                                            style={{padding: '8px', borderRadius: '4px', border: '1px solid #ccc', minWidth: '150px'}}
                                        >
                                            <option value="">الكل</option>
                                            {uniqueCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                        </select>
                                    </div>
                                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={hideOutOfStock} 
                                            onChange={(e) => setHideOutOfStock(e.target.checked)} 
                                            style={{marginLeft: '8px'}}
                                        />
                                        إخفاء المنتجات النافذة
                                    </label>
                                </div>

                                <div style={{maxHeight: '400px', overflowY: 'auto', border: '1px solid #eee', borderRadius: '8px'}}>
                                    <table className="admin-product-table">
                                        <thead>
                                            <tr>
                                                <th>
                                                    <input 
                                                        type="checkbox" 
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                const idsToAdd = filteredPreviewProducts.filter(p => !p.exists).map(p => p.id);
                                                                setSelectedPreviewProducts(prev => [...new Set([...prev, ...idsToAdd])]);
                                                            } else {
                                                                const idsToRemove = filteredPreviewProducts.map(p => p.id);
                                                                setSelectedPreviewProducts(prev => prev.filter(id => !idsToRemove.includes(id)));
                                                            }
                                                        }}
                                                        checked={filteredPreviewProducts.some(p => !p.exists) && filteredPreviewProducts.filter(p => !p.exists).every(p => selectedPreviewProducts.includes(p.id))}
                                                    />
                                                </th>
                                                <th>الصورة</th>
                                                <th>الاسم</th>
                                                <th>السعر</th>
                                                <th>المخزون</th>
                                                <th>الرابط</th>
                                                <th>الحالة</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredPreviewProducts.map(p => (
                                                <tr key={p.id} style={{opacity: p.exists ? 0.6 : 1}}>
                                                    <td>
                                                        <input 
                                                            type="checkbox" 
                                                            checked={selectedPreviewProducts.includes(p.id)}
                                                            onChange={() => {
                                                                if (selectedPreviewProducts.includes(p.id)) {
                                                                    setSelectedPreviewProducts(prev => prev.filter(id => id !== p.id));
                                                                } else {
                                                                    setSelectedPreviewProducts(prev => [...prev, p.id]);
                                                                }
                                                            }}
                                                            disabled={p.exists}
                                                        />
                                                    </td>
                                                    <td>
                                                        {p.images && p.images.length > 0 && (
                                                            <img src={sanitizeUrl(p.images[0].src)} alt={p.name} style={{width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px'}} />
                                                        )}
                                                    </td>
                                                    <td>{p.name}</td>
                                                    <td>{p.price} {p.currency_symbol}</td>
                                                    <td>{p.stock_quantity !== null ? p.stock_quantity : '-'}</td>
                                                    <td>
                                                        <a href={sanitizeUrl(p.permalink)} target="_blank" rel="noopener noreferrer" style={{color: '#3498db'}} title="عرض المنتج الأصلي">
                                                            <FontAwesomeIcon icon={faLink} />
                                                        </a>
                                                    </td>
                                                    <td>
                                                        {p.exists ? <span className="badge" style={{backgroundColor: '#f39c12'}}>موجود</span> : <span className="badge" style={{backgroundColor: '#2ecc71'}}>جديد</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div style={{marginTop: '15px', textAlign: 'left'}}>
                                    <button 
                                        type="button"
                                        onClick={handleImportSelected} 
                                        className="action-button" 
                                        style={{backgroundColor: '#27ae60'}}
                                        disabled={syncLoading || selectedPreviewProducts.length === 0}
                                    >
                                        {syncLoading ? 'جاري الحفظ...' : `استيراد المحدد (${selectedPreviewProducts.length})`}
                                    </button>
                                    <button 
                                        type="button"
                                        onClick={() => { setPreviewProducts([]); setSelectedPreviewProducts([]); }} 
                                        className="action-button delete"
                                        style={{marginRight: '10px'}}
                                    >
                                        إلغاء
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <button type="submit" className="submit-button" disabled={loading}>
                        {loading ? 'جاري الحفظ...' : <span><FontAwesomeIcon icon={faSave} /> حفظ الإعدادات</span>}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default AdvancedAPIPage;
