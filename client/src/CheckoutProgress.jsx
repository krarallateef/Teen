// t:\KIDAPro\client\src\CheckoutProgress.jsx
import React from 'react';
import './App.css';

const CheckoutProgress = ({ step }) => {
  // step: 1 = السلة, 2 = المعلومات, 3 = الدفع
  
  // حساب نسبة تعبئة الشريط
  let width = '0%';
  if (step === 2) width = '50%';
  if (step === 3) width = '100%';

  return (
    <div className="checkout-progress">
      <div className="progress-line">
        <div className="progress-line-fill" style={{ width }}></div>
      </div>
      
      <div className={`progress-step ${step >= 1 ? 'active' : ''} ${step > 1 ? 'completed' : ''}`}>
        <div className="step-number">{step > 1 ? '✓' : '1'}</div>
        <div className="step-label">السلة</div>
      </div>
      
      <div className={`progress-step ${step >= 2 ? 'active' : ''} ${step > 2 ? 'completed' : ''}`}>
        <div className="step-number">{step > 2 ? '✓' : '2'}</div>
        <div className="step-label">المعلومات</div>
      </div>
      
      <div className={`progress-step ${step >= 3 ? 'active' : ''} ${step > 3 ? 'completed' : ''}`}>
        <div className="step-number">{step > 3 ? '✓' : '3'}</div>
        <div className="step-label">الدفع</div>
      </div>
    </div>
  );
};

export default CheckoutProgress;
