import React, { useState } from 'react';

const LazyImage = ({ src, alt, className, style, imgStyle }) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  return (
    <div className={`lazy-image-container ${className || ''}`} style={{ position: 'relative', overflow: 'hidden', ...style }}>
      {/* تأثير الهيكل العظمي النبضي أثناء التحميل */}
      {!loaded && !error && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: '#e5e7eb', 
          animation: 'pulse 1.5s infinite ease-in-out'
        }} />
      )}
      
      <img
        src={error ? 'https://placehold.co/400x400?text=No+Image' : src}
        alt={alt}
        loading="lazy" // السحر هنا: المتصفح لن يحمل الصورة حتى يقترب منها المستخدم
        onLoad={() => setLoaded(true)}
        onError={() => { setError(true); setLoaded(true); }}
        style={{ 
            width: '100%', 
            height: '100%', 
            objectFit: 'cover', 
            opacity: loaded ? 1 : 0, 
            transition: 'opacity 0.4s ease-in-out', 
            ...imgStyle 
        }}
      />
    </div>
  );
};

export default LazyImage;