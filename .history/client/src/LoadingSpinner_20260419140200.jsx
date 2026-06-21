import React, { useState, useEffect } from 'react';
import './App.css';

const LoadingSpinner = () => {
    const [show, setShow] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setShow(true);
        }, 150); // تأخير 150 ملي ثانية
        return () => clearTimeout(timer);
    }, []);

    if (!show) return null;

    return (
        <div className="modern-spinner-container">
            <div className="modern-spinner"></div>
        </div>
    );
};

export default LoadingSpinner;