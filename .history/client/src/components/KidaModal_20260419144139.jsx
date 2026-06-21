import React, { useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes } from '@fortawesome/free-solid-svg-icons';

const KidaModal = ({ isOpen, onClose, title, children, icon, maxWidth = '600px' }) => {
    // منع تمرير الصفحة (Scroll) في الخلفية عند فتح النافذة
    useEffect(() => {
        const handlePopState = () => {
            if (isOpen) onClose();
        };

        if (isOpen) {
            document.body.style.overflow = 'hidden';
            // إضافة حالة وهمية لتاريخ المتصفح لالتقاط ضغطة زر الرجوع في الأندرويد
            window.history.pushState({ kidaModal: true }, '');
            window.addEventListener('popstate', handlePopState);
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
            window.removeEventListener('popstate', handlePopState);
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="lightbox-overlay" onClick={onClose} style={{ zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div 
                className="settings-card size-chart-modal" 
                onClick={(e) => e.stopPropagation()} 
                style={{ 
                    maxWidth: maxWidth, 
                    width: '95%', 
                    maxHeight: '90vh', 
                    overflowY: 'auto', 
                    padding: '25px', 
                    borderRadius: '15px', 
                    position: 'relative',
                    margin: 0,
                    animation: 'zoomIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
                }}
            >
                <button type="button" onClick={() => {
                    if (window.history.state?.kidaModal) {
                        window.history.back(); // سيقوم هذا بتشغيل popstate تلقائياً وإغلاق النافذة
                    } else {
                        onClose();
                    }
                }} className="size-chart-close-btn" style={{ position: 'absolute', top: '15px', left: '15px' }} aria-label="إغلاق">
                    <FontAwesomeIcon icon={faTimes} />
                </button>
                
                {title && (
                    <h3 style={{ marginTop: 0, marginBottom: '20px', paddingRight: icon ? '10px' : '0', paddingLeft: '40px', borderBottom: '2px solid var(--primary-color)', paddingBottom: '15px', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.3rem' }}>
                        {icon && <FontAwesomeIcon icon={icon} />} {title}
                    </h3>
                )}
                
                {children}
            </div>
        </div>
    );
};

export default KidaModal;