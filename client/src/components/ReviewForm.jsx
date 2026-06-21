import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStar, faImage } from '@fortawesome/free-solid-svg-icons';
import { compressImage } from '../helpers.js';

const StarRating = ({ rating, setRating }) => {
    const [hover, setHover] = useState(0);

    return (
        <div className="star-rating-input" style={{ display: 'flex', direction: 'rtl', justifyContent: 'flex-start', margin: '10px 0' }}>
            {[...Array(5)].map((_, index) => {
                const ratingValue = index + 1;
                return (
                    <label 
                        key={ratingValue}
                    style={{ cursor: 'pointer', padding: '5px' }}
                        onMouseEnter={() => setHover(ratingValue)}
                        onMouseLeave={() => setHover(0)}
                    >
                        <input 
                            type="radio" 
                            name="rating" 
                            value={ratingValue} 
                            onClick={() => setRating(ratingValue)} 
                        style={{ display: 'none' }}
                        />
                        <FontAwesomeIcon 
                            icon={faStar} 
                        style={{ fontSize: '2rem', transition: 'color 0.2s' }}
                            color={ratingValue <= (hover || rating) ? "#ffc107" : "#e4e5e9"}
                        />
                    </label>
                );
            })}
        </div>
    );
};

const ReviewForm = ({ productId, productName, onSubmitted, onCancel }) => {
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleImageChange = async (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            const preview = URL.createObjectURL(file);
            setImagePreview(preview);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (rating === 0) {
            toast.error('يرجى تحديد تقييم (عدد النجوم)');
            return;
        }
        if (!customerName.trim()) {
            toast.error('يرجى إدخال اسمك');
            return;
        }

        setSubmitting(true);
        const formData = new FormData();
        formData.append('product_id', productId);
        formData.append('rating', rating);
        formData.append('comment', comment);
        formData.append('customer_name', customerName);

        if (imageFile) {
            try {
                const compressed = await compressImage(imageFile);
                formData.append('image', compressed, compressed.name);
            } catch (err) {
                console.error("Image compression failed", err);
                formData.append('image', imageFile);
            }
        }

        try {
            const res = await fetch('/api/reviews', {
                method: 'POST',
                body: formData,
            });

            if (res.ok) {
                onSubmitted();
            } else {
                const data = await res.json();
                toast.error(data.message || 'فشل إرسال التقييم');
            }
        } catch (error) {
            toast.error('فشل الاتصال بالخادم');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="review-form-container">
            <h3>تقييمك لـ "{productName}"</h3>
            <form onSubmit={handleSubmit}>
                <div className="form-group"><label>تقييمك العام *</label><StarRating rating={rating} setRating={setRating} /></div>
                <div className="form-group">
                    <label>اسمك *</label>
                    <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="اكتب اسمك هنا" required />
                </div>
                <div className="form-group">
                    <label>مراجعتك (اختياري)</label>
                    <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows="4" placeholder="اكتب عن تجربتك مع المنتج..."></textarea>
                </div>
                <div className="form-group">
                    <label>إضافة صورة (اختياري)</label>
                    <input type="file" accept="image/*" onChange={handleImageChange} id="review-image-upload" style={{display: 'none'}} />
                    <label htmlFor="review-image-upload" className="image-upload-label"><FontAwesomeIcon icon={faImage} /> اختر صورة</label>
                {imagePreview && <img src={imagePreview} alt="Preview" className="image-preview" style={{ marginTop: '10px', maxWidth: '100%', borderRadius: '8px' }} />}
                </div>
            <div className="form-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '20px' }}>
                <button type="submit" className="submit-button" disabled={submitting} style={{ flexGrow: 1 }}>{submitting ? 'جاري الإرسال...' : 'إرسال التقييم'}</button>
                <button type="button" className="action-button delete" onClick={onCancel} style={{ flexGrow: 1, padding: '12px' }}>إلغاء</button>
                </div>
            </form>
        </div>
    );
};

export default ReviewForm;