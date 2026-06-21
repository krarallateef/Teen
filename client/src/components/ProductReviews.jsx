import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar, faUserCircle } from '@fortawesome/free-solid-svg-icons';
import ReviewForm from './ReviewForm.jsx';
import KidaModal from './KidaModal.jsx';
import { sanitizeUrl, formatRelativeTime } from '../helpers.js';
import { useTranslation } from 'react-i18next';

const ProductReviews = ({ productId, productName, allowReviews }) => {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [sortOption, setSortOption] = useState('newest');
    const [enlargedImage, setEnlargedImage] = useState(null);
    const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);
    const { t } = useTranslation();

    const fetchReviews = async () => {
        if (!productId) return;
        setLoading(true);
        try {
            // Endpoint لجلب التقييمات العامة للمنتج
            const res = await fetch(`/api/reviews/product/${productId}`);
            if (res.ok) {
                const data = await res.json();
                // فلترة التقييمات لعرض الموافق عليها فقط
                setReviews(data.filter(r => r.is_approved));
            }
        } catch (error) {
            toast.error(t('store.fetch_reviews_failed', 'فشل جلب التقييمات'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (allowReviews) {
            fetchReviews();
        } else {
            setLoading(false);
        }
    }, [productId, allowReviews]);

    const handleReviewSubmitted = () => {
        setShowForm(false);
        toast.success(t('store.review_submitted_success', 'شكراً لتقييمك! ستظهر مراجعتك بعد الموافقة عليها.'));
    };

    if (!allowReviews) {
        return null; // لا تعرض أي شيء إذا كانت التقييمات معطلة
    }

    const averageRating = reviews.length > 0 ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length : 0;

    // تجهيز مصفوفة التقييمات المرتبة بناءً على الخيار المحدد
    const sortedReviews = [...reviews].sort((a, b) => {
        if (sortOption === 'highest') {
            return b.rating - a.rating;
        } else if (sortOption === 'lowest') {
            return a.rating - b.rating;
        }
        // الافتراضي: الأحدث
        return new Date(b.created_at) - new Date(a.created_at);
    });

    return (
        <div className="reviews-section-container" style={{ marginTop: '15px' }}>
            <button 
                className="reviews-trigger-btn"
                onClick={() => setIsReviewsModalOpen(true)}
                style={{ 
                    width: 'fit-content',
                    minWidth: '260px',
                    margin: '0 auto',
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    gap: '20px',
                    backgroundColor: 'var(--bg-card)',
                    padding: '10px 25px',
                    fontSize: '0.95rem',
                    color: 'var(--text-main)'
                }}
            >
                <span style={{ fontWeight: 'bold' }}>{t('store.reviews_and_ratings', 'التقييمات والمراجعات')}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {reviews.length > 0 && (
                        <div style={{ color: '#f59e0b', fontSize: '0.9rem', letterSpacing: '1px', marginTop: '2px' }}>
                            {'★'.repeat(Math.round(averageRating))}{'☆'.repeat(5 - Math.round(averageRating))}
                        </div>
                    )}
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>({reviews.length})</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginRight: '2px' }}>&#10094;</span>
                </div>
            </button>

            <KidaModal
                isOpen={isReviewsModalOpen}
                onClose={() => setIsReviewsModalOpen(false)}
                title={t('store.reviews_and_ratings', 'التقييمات والمراجعات')}
                icon={faStar}
                maxWidth="700px"
            >
                <div style={{ paddingBottom: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
                        {reviews.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px', width: '100%', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                                <div className="average-rating" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <span className="rating-value" style={{ fontSize: '1.8rem', fontWeight: 'bold', lineHeight: 1 }}>{averageRating.toFixed(1)}</span>
                                    <div className="rating-stars" style={{ color: '#f59e0b', fontSize: '1.2rem' }}>
                                        {'★'.repeat(Math.round(averageRating))}{'☆'.repeat(5 - Math.round(averageRating))}
                                    </div>
                                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{t('store.based_on_reviews', 'من {{count}} تقييم', { count: reviews.length })}</span>
                                </div>
                                
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexGrow: 1, minWidth: '200px' }}>
                                    <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{t('store.sort_by', 'ترتيب حسب:')}</label>
                                    <select 
                                        value={sortOption} 
                                        onChange={(e) => setSortOption(e.target.value)}
                                        style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', outline: 'none', fontSize: '0.9rem', cursor: 'pointer', flexGrow: 1 }}
                                    >
                                        <option value="newest">{t('store.sort_newest', 'الأحدث')}</option>
                                        <option value="highest">{t('store.sort_highest', 'الأعلى تقييماً')}</option>
                                        <option value="lowest">{t('store.sort_lowest', 'الأقل تقييماً')}</option>
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>

                    {!showForm && (
                        <button onClick={() => setShowForm(true)} className="submit-button" style={{margin: '15px 0', width: '100%'}}>
                            {t('store.add_review', 'أضف تقييمك')}
                        </button>
                    )}

                    {showForm && (
                        <ReviewForm 
                            productId={productId} 
                            productName={productName}
                            onSubmitted={handleReviewSubmitted}
                            onCancel={() => setShowForm(false)}
                        />
                    )}

                    <div className="reviews-list" style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: '5px', scrollbarWidth: 'thin' }}>
                        {loading ? <p>{t('store.loading_reviews', 'جاري تحميل التقييمات...')}</p> : reviews.length > 0 ? (
                            sortedReviews.map(review => (
                                <div key={review.id} className="review-item" style={{ backgroundColor: 'var(--hover-bg)', padding: '15px', borderRadius: '12px', marginBottom: '15px', display: 'flex', flexDirection: 'column' }}>
                                    <div className="review-author" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                                        <FontAwesomeIcon icon={faUserCircle} style={{ fontSize: '1.5rem', color: 'var(--text-secondary)' }} />
                                        <strong>{review.customer_name}</strong>
                                        {review.is_verified ? <span className="verified-badge" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>{t('store.verified_buyer', 'مشتري موثوق')}</span> : ''}
                                    </div>
                                    <div className="review-rating" style={{ color: '#f59e0b', marginBottom: '8px', fontSize: '0.9rem' }}>
                                        {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                                    </div>
                                    <p className="review-comment" style={{ margin: '0 0 10px 0', lineHeight: '1.6', wordBreak: 'break-word', fontSize: '0.95rem' }}>{review.comment}</p>
                                    {(() => {
                                        let parsedImg = review.image_url;
                                        if (!parsedImg) return null;
                                        
                                        if (typeof parsedImg === 'string') {
                                            parsedImg = parsedImg.trim();
                                            try {
                                                const parsedJson = JSON.parse(parsedImg);
                                                if (Array.isArray(parsedJson)) {
                                                    parsedImg = parsedJson.length > 0 ? parsedJson[0] : null;
                                                } else if (typeof parsedJson === 'string') {
                                                    parsedImg = parsedJson;
                                                }
                                            } catch (e) {
                                                // 🔴 استخراج الرابط بالقوة باستخدام التعبيرات النمطية في حال فشل فك التشفير
                                                const match = parsedImg.match(/(\/uploads\/[^"'\s\]\[\\]+)/);
                                                if (match) {
                                                    parsedImg = match[1];
                                                }
                                            }
                                        }

                                        if (Array.isArray(parsedImg) && parsedImg.length > 0) {
                                            parsedImg = parsedImg[0];
                                        }

                                        if (typeof parsedImg === 'string') {
                                            parsedImg = parsedImg.replace(/^["'\\]+|["'\\]+$/g, '').trim();
                                            parsedImg = parsedImg.replace(/\\/g, '/');
                                            
                                            if (parsedImg && !parsedImg.startsWith('http') && !parsedImg.startsWith('/') && !parsedImg.startsWith('data:') && !parsedImg.startsWith('blob:')) {
                                                parsedImg = '/' + parsedImg;
                                            }
                                            
                                            // إضافة رابط الخادم المحلي في بيئة التطوير لضمان عرض الصورة
                                            const baseUrl = import.meta.env.VITE_API_BASE_URL;
                                            if (parsedImg.startsWith('/uploads/') && baseUrl && baseUrl.startsWith('http')) {
                                                const cleanBaseUrl = baseUrl.replace(/\/$/, '');
                                                if (!parsedImg.startsWith(cleanBaseUrl)) {
                                                    parsedImg = cleanBaseUrl + parsedImg;
                                                }
                                            }
                                        }

                                        if (!parsedImg || parsedImg === 'null' || parsedImg === 'undefined') return null;

                                        return (
                                            <img src={sanitizeUrl(parsedImg)} alt={t('store.review_image', 'صورة التقييم')} className="review-image" onClick={() => setEnlargedImage(parsedImg)} style={{ cursor: 'zoom-in', width: '80px', height: '80px', borderRadius: '8px', objectFit: 'cover', marginTop: '5px' }} />
                                        );
                                    })()}
                                    <div className="review-date" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '10px' }}>{formatRelativeTime(review.created_at)}</div>
                                </div>
                            ))
                        ) : !showForm && <p style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)' }}>{t('store.no_reviews_yet', 'لا توجد تقييمات لهذا المنتج بعد. كن أول من يضع تقييماً!')}</p>}
                    </div>
                </div>
            </KidaModal>

            {enlargedImage && (
                <div className="lightbox-overlay" onClick={() => setEnlargedImage(null)} style={{ zIndex: 4000 }}>
                    <span className="lightbox-close" onClick={() => setEnlargedImage(null)}>&times;</span>
                    <img src={sanitizeUrl(enlargedImage)} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="Enlarged review" />
                </div>
            )}
        </div>
    );
};

export default ProductReviews;