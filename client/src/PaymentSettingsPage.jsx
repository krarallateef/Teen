import React, { useState, useEffect } from 'react';
import './App.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMoneyBillWave, faMobileAlt, faCreditCard } from '@fortawesome/free-solid-svg-icons';

const PaymentSettingsPage = () => {
    const [zainCashNumber, setZainCashNumber] = useState('');
    const [qiCardNumber, setQiCardNumber] = useState('');
    const [enableCOD, setEnableCOD] = useState(true);
    const [enableZainCash, setEnableZainCash] = useState(false);
    const [enableQiCard, setEnableQiCard] = useState(false);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState('cod');

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await fetch(`/api/settings?t=${Date.now()}`);
            const data = await res.json();
            if (data.zain_cash_number) setZainCashNumber(data.zain_cash_number);
            if (data.qi_card_number) setQiCardNumber(data.qi_card_number);
            if (data.enable_cod !== undefined) setEnableCOD(data.enable_cod === 'true');
            if (data.enable_zain_cash !== undefined) setEnableZainCash(data.enable_zain_cash === 'true');
            if (data.enable_qi_card !== undefined) setEnableQiCard(data.enable_qi_card === 'true');
        } catch (error) {
            console.error('Error fetching settings:', error);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const settings = {
                zain_cash_number: zainCashNumber,
                qi_card_number: qiCardNumber,
                enable_cod: enableCOD,
                enable_zain_cash: enableZainCash,
                enable_qi_card: enableQiCard
            };

            // إرسال الإعدادات بشكل متوازٍ
            const promises = Object.entries(settings).map(([key, value]) => 
                fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ key, value: String(value) })
                })
            );

            await Promise.all(promises);
            alert('تم حفظ إعدادات الدفع بنجاح ✅');
        } catch (error) {
            alert('فشل حفظ الإعدادات ❌');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container settings-page">
            <h1>إعدادات الدفع 💳</h1>
            <div className="settings-card">
                <div className="tabs-container" style={{ marginBottom: '30px' }}>
                    <button type="button" className={`tab-btn ${activeTab === 'cod' ? 'active' : ''}`} onClick={() => setActiveTab('cod')}>الدفع عند الاستلام</button>
                    <button type="button" className={`tab-btn ${activeTab === 'zain' ? 'active' : ''}`} onClick={() => setActiveTab('zain')}>زين كاش</button>
                    <button type="button" className={`tab-btn ${activeTab === 'qi' ? 'active' : ''}`} onClick={() => setActiveTab('qi')}>خدمات كي (Qi)</button>
                </div>
                <form onSubmit={handleSave}>
                    {activeTab === 'cod' && (
                    <div className="settings-section" style={{ animation: 'fadeInUp 0.3s ease' }}>
                        <h3><FontAwesomeIcon icon={faMoneyBillWave} /> الدفع عند الاستلام</h3>
                        <div className="form-group checkbox-group">
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                                <input 
                                    type="checkbox" 
                                    checked={enableCOD} 
                                    onChange={(e) => setEnableCOD(e.target.checked)} 
                                />
                                تفعيل الدفع عند الاستلام
                            </label>
                        </div>
                    </div>
                    )}

                    {activeTab === 'zain' && (
                    <div className="settings-section" style={{ animation: 'fadeInUp 0.3s ease' }}>
                        <h3><FontAwesomeIcon icon={faMobileAlt} /> زين كاش (Zain Cash)</h3>
                        <div className="form-group checkbox-group">
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                                <input 
                                    type="checkbox" 
                                    checked={enableZainCash} 
                                    onChange={(e) => setEnableZainCash(e.target.checked)} 
                                />
                                تفعيل الدفع عبر زين كاش
                            </label>
                        </div>
                        {enableZainCash && (
                            <div className="form-group">
                                <label>رقم المحفظة (Wallet Number):</label>
                                <input 
                                    type="text" 
                                    value={zainCashNumber} 
                                    onChange={(e) => setZainCashNumber(e.target.value)} 
                                    placeholder="078xxxxxxxx"
                                />
                            </div>
                        )}
                    </div>
                    )}

                    {activeTab === 'qi' && (
                    <div className="settings-section" style={{ animation: 'fadeInUp 0.3s ease' }}>
                        <h3><FontAwesomeIcon icon={faCreditCard} /> خدمات كي (Qi Services)</h3>
                        <div className="form-group checkbox-group">
                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                                <input 
                                    type="checkbox" 
                                    checked={enableQiCard} 
                                    onChange={(e) => setEnableQiCard(e.target.checked)} 
                                />
                                تفعيل الدفع عبر خدمات كي (Qi Card / NassWallet)
                            </label>
                        </div>
                        {enableQiCard && (
                            <div className="form-group">
                                <label>رقم الحساب / البطاقة (Account Number):</label>
                                <input 
                                    type="text" 
                                    value={qiCardNumber} 
                                    onChange={(e) => setQiCardNumber(e.target.value)} 
                                    placeholder="أدخل رقم البطاقة أو الحساب"
                                />
                                <p className="help-text" style={{fontSize: '0.85rem', color: '#666', marginTop: '5px'}}>
                                    سيظهر هذا الرقم للزبون عند اختيار الدفع عبر Qi.
                                </p>
                            </div>
                        )}
                    </div>
                    )}

                    <div style={{ marginTop: '30px', borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
                        <button type="submit" className="submit-button" disabled={loading}>
                            {loading ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default PaymentSettingsPage;
