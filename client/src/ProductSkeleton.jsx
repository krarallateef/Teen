// t:\KIDAPro\client\src\ProductSkeleton.jsx
import React from 'react';
import './App.css';

export default function ProductSkeleton() {
  return (
    <div className="product-card skeleton-card">
      <div className="product-image-container" style={{ padding: '10px' }}>
        <div className="skeleton-image skeleton-shimmer"></div>
      </div>
      <div className="product-info" style={{ width: '100%', padding: '15px' }}>
        <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', marginBottom: '10px' }}>
            <div className="skeleton-circle skeleton-shimmer"></div>
            <div className="skeleton-circle skeleton-shimmer"></div>
            <div className="skeleton-circle skeleton-shimmer"></div>
        </div>
        <div className="skeleton-text title skeleton-shimmer"></div>
        <div className="skeleton-text price skeleton-shimmer" style={{ marginTop: '10px' }}></div>
      </div>
    </div>
  );
}
