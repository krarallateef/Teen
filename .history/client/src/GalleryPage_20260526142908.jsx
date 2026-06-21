import React, { useState, useEffect, useRef, useMemo } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faImages, faCopy, faTrash, faTimes, faHdd, faUpload, faSpinner } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from './LoadingSpinner.jsx';
import { toast } from 'react-toastify';
import KidaSwal from './swalUtils';
import './App.css';
import { compressImage } from './helpers.js';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.toLowerCase().startsWith('javascript:')) {
        return 'https://placehold.co/150x150?text=Invalid+Image';
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/') && !trimmed.startsWith('blob:') && !trimmed.startsWith('data:')) {
        if (!trimmed.startsWith('uploads/')) return `/uploads/${trimmed}`;
        return `/${trimmed}`;
    }
    return trimmed;
};

const GalleryPage = () => {
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [enlargedImage, setEnlargedImage] = useState(null);
    const [selectedImages, setSelectedImages] = useState([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(50);
    const [sortOrder, setSortOrder] = useState('newest');
    const dragState = useRef({ isDragging: false, action: null, hasDragged: false, startKey: null, startX: 0, startY: 0 });

    const sortedImages = useMemo(() => {
        let sorted = [...images];
        switch (sortOrder) {
            case 'newest':
                sorted.sort((a, b) => new Date(b.uploaded) - new Date(a.uploaded));
                break;
            case 'oldest':
                sorted.sort((a, b) => new Date(a.uploaded) - new Date(b.uploaded));
                break;
            case 'largest':
                sorted.sort((a, b) => (b.size || 0) - (a.size || 0));
                break;
            case 'smallest':
                sorted.sort((a, b) => (a.size || 0) - (b.size || 0));
                break;
            default:
                break;
        }
        return sorted;
    }, [images, sortOrder]);

    useEffect(() => {
        fetchGallery();
    }, []);

    const fetchGallery = async () => {
        setLoading(true);
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch('/api/gallery', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setImages(data.files || []);
                setSelectedImages([]); // تفريغ التحديد عند التحديث
            } else {
                toast.error('فشل جلب الصور');
            }
        } catch (error) {
            console.error('Error fetching gallery:', error);
            toast.error('حدث خطأ أثناء الاتصال بالخادم');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const handleGlobalMouseUp = () => {
            dragState.current.isDragging = false;
            dragState.current.action = null;
            // تأخير بسيط لإعادة الضبط حتى لا يتداخل مع حدث النقر العادي (Click)
            setTimeout(() => {
                dragState.current.hasDragged = false;
            }, 50);
        };
        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, []);

    // إضافة دعم لإغلاق الصورة المكبرة باستخدام زر Escape
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && enlargedImage) {
                setEnlargedImage(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [enlargedImage]);

    const copyUrl = (url) => {
        const fullUrl = `${window.location.origin}${url}`;
        navigator.clipboard.writeText(fullUrl).then(() => {
            toast.success('تم نسخ الرابط بنجاح 📋');
        });
    };

    const handleDelete = async (key) => {
        const result = await KidaSwal.fire({
            title: 'حذف الصورة؟',
            text: 'هل أنت متأكد؟ إذا كانت الصورة مستخدمة في منتج ما، فستتوقف عن الظهور.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، احذف',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            try {
                const res = await fetch('/api/gallery', {
                    method: 'DELETE',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}` 
                    },
                    body: JSON.stringify({ key })
                });

                if (res.ok) {
                    toast.success('تم حذف الصورة بنجاح');
                    setImages(prev => prev.filter(img => img.key !== key));
                } else {
                    toast.error('فشل الحذف');
                }
            } catch (error) {
                toast.error('حدث خطأ أثناء الحذف');
            }
        }
    };

    const toggleSelect = (key) => {
        setSelectedImages(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    };

    const toggleSelectAll = () => {
        const indexOfLast = currentPage * itemsPerPage;
        const indexOfFirst = indexOfLast - itemsPerPage;
        const currImages = sortedImages.slice(indexOfFirst, indexOfLast);
        const currentKeys = currImages.map(img => img.key);
        const allCurrentSelected = currentKeys.every(k => selectedImages.includes(k));
        
        if (allCurrentSelected && currentKeys.length > 0) {
            setSelectedImages(selectedImages.filter(k => !currentKeys.includes(k)));
        } else {
            setSelectedImages([...new Set([...selectedImages, ...currentKeys])]);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedImages.length === 0) return;
        const result = await KidaSwal.fire({
            title: `حذف ${selectedImages.length} صورة؟`,
            text: 'هل أنت متأكد؟ إذا كانت هذه الصور مستخدمة في أي منتج، فستتوقف عن الظهور.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، احذف',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
            try {
                const res = await fetch('/api/gallery', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ keys: selectedImages })
                });

                if (res.ok) {
                    toast.success('تم حذف الصور المحددة بنجاح 🗑️');
                    setImages(prev => prev.filter(img => !selectedImages.includes(img.key)));
                    setSelectedImages([]);
                } else {
                    toast.error('فشل الحذف');
                }
            } catch (error) {
                toast.error('حدث خطأ أثناء الحذف');
            }
        }
    };

    const formatSize = (bytes) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const totalSize = images.reduce((acc, img) => acc + (img.size || 0), 0);

    const handleFileUpload = async (e) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        setUploading(true);

        try {
            const uploadData = new FormData();
            
            // ضغط جميع الصور المحددة قبل وضعها في الـ FormData
            const compressedFiles = await Promise.all(
                Array.from(files).map(async (file) => {
                    try {
                        return await compressImage(file);
                    } catch (err) {
                        console.warn(`فشل ضغط الصورة ${file.name}، سيتم رفعها بحجمها الأصلي`, err);
                        return file; // خطة بديلة: استخدام الملف الأصلي
                    }
                })
            );

            compressedFiles.forEach(file => {
                uploadData.append('images', file);
            });

            const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

            await new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', '/api/upload');
                xhr.setRequestHeader('Authorization', `Bearer ${token}`);
                
                xhr.upload.onprogress = (event) => {
                    if (event.lengthComputable) {
                        const percentComplete = Math.round((event.loaded / event.total) * 100);
                        setUploadProgress(percentComplete);
                    }
                };

                xhr.onload = () => {
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            const data = JSON.parse(xhr.responseText);
                            if (data.urls) {
                                toast.success(`تم رفع ${data.urls.length} صورة بنجاح 🖼️`);
                                fetchGallery(); // تحديث المعرض لعرض الصور الجديدة
                            } else {
                                toast.error(data.error || data.message || 'فشل رفع الصور');
                            }
                            resolve();
                        } catch (err) { reject(err); }
                    } else { reject(new Error('Upload failed')); }
                };

                xhr.onerror = () => reject(new Error('Network error'));
                xhr.send(uploadData);
            });
        } catch (error) {
            toast.error('حدث خطأ أثناء الرفع');
        } finally {
            setUploading(false);
            setUploadProgress(0);
            e.target.value = null; // تفريغ الحقل لتتمكن من رفع نفس الملفات مرة أخرى إن أردت
        }
    };

    // دوال التعامل مع السحب لتحديد الصور
    const handleMouseDown = (e, key) => {
        if (e.button !== 0) return; // تفعيل السحب بالزر الأيسر فقط
        e.preventDefault(); // منع السحب الافتراضي للمتصفح للصور
        const isSelected = selectedImages.includes(key);
        dragState.current = {
            isDragging: true,
            action: isSelected ? 'deselect' : 'select',
            hasDragged: false,
            startKey: key,
            startX: e.clientX,
            startY: e.clientY
        };
    };

    const handleMouseMove = (e) => {
        if (dragState.current.isDragging && !dragState.current.hasDragged) {
            const moveX = Math.abs(e.clientX - dragState.current.startX);
            const moveY = Math.abs(e.clientY - dragState.current.startY);
            // عتبة 5 بكسل لتأكيد أن الحركة هي سحب وليست مجرد نقرة عادية متذبذبة
            if (moveX > 5 || moveY > 5) {
                dragState.current.hasDragged = true;
                updateSelection(dragState.current.startKey, dragState.current.action); // تنفيذ الأمر على الصورة الأولى عند بدء السحب فعلياً
            }
        }
    };

    const handleMouseEnter = (key) => {
        if (dragState.current.isDragging) {
            if (!dragState.current.hasDragged) {
                dragState.current.hasDragged = true;
                updateSelection(dragState.current.startKey, dragState.current.action);
            }
            updateSelection(key, dragState.current.action);
        }
    };

    const updateSelection = (key, action) => {
        setSelectedImages(prev => {
            if (action === 'select' && !prev.includes(key)) return [...prev, key];
            if (action === 'deselect' && prev.includes(key)) return prev.filter(k => k !== key);
            return prev;
        });
    };

    const handleImageClick = (e, url) => {
        if (dragState.current.hasDragged) {
            e.stopPropagation();
            return; // إلغاء فتح الصورة إذا كان المستخدم يقوم بالسحب للتحديد
        }
        setEnlargedImage(url);
    };

    if (loading) return <LoadingSpinner />;

    // حساب بيانات الصفحة الحالية للصور
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentImages = sortedImages.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(sortedImages.length / itemsPerPage);

    return (
        <div className="container admin-product-list-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h1 style={{ margin: 0 }}><FontAwesomeIcon icon={faImages} /> معرض الصور السحابي</h1>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <input 
                        type="file" 
                        id="gallery-upload" 
                        multiple 
                        accept="image/*" 
                        onChange={handleFileUpload} 
                        style={{ display: 'none' }} 
                    />
                    <button onClick={() => document.getElementById('gallery-upload').click()} className="add-product-button" style={{ margin: 0, padding: '8px 15px' }} disabled={uploading}>
                        <FontAwesomeIcon icon={uploading ? faSpinner : faUpload} spin={uploading} /> {uploading ? 'جاري الرفع...' : 'رفع صور'}
                    </button>
                    <button onClick={fetchGallery} className="action-button edit" style={{ margin: 0, padding: '8px 15px' }}>
                        تحديث
                    </button>
                </div>
            </div>
            
        {/* شريط تقدم الرفع */}
        {uploading && uploadProgress > 0 && (
            <div style={{ marginBottom: '20px', backgroundColor: 'var(--bg-card)', padding: '15px', borderRadius: '12px', border: '1px solid var(--primary-color)', animation: 'fadeInUp 0.3s ease' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', marginBottom: '10px', fontWeight: 'bold' }}>
                    <span style={{ color: 'var(--primary-color)' }}>جاري رفع الصور للسيرفر...</span>
                    <span>{uploadProgress}%</span>
                </div>
                <div style={{ width: '100%', height: '10px', backgroundColor: 'var(--hover-bg)', borderRadius: '5px', overflow: 'hidden', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)' }}>
                    <div style={{ width: `${uploadProgress}%`, height: '100%', backgroundColor: 'var(--primary-color)', transition: 'width 0.3s ease' }}></div>
                </div>
            </div>
        )}

            {/* شريط الإحصائيات الذكي */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginBottom: '30px' }}>
                <div style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', display: 'flex', alignItems: 'center', gap: '15px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                    <div style={{ width: '55px', height: '55px', borderRadius: '50%', backgroundColor: 'rgba(52, 152, 219, 0.1)', color: '#3498db', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faImages} />
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <h3 style={{ margin: '0 0 5px 0', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>إجمالي الصور المرفوعة</h3>
                        <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--text-main)' }}>{images.length} <span style={{fontSize: '1rem', fontWeight: 'normal'}}>صورة</span></p>
                    </div>
                </div>
                <div style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', display: 'flex', alignItems: 'center', gap: '15px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                    <div style={{ width: '55px', height: '55px', borderRadius: '50%', backgroundColor: 'rgba(39, 174, 96, 0.1)', color: '#27ae60', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', flexShrink: 0 }}>
                        <FontAwesomeIcon icon={faHdd} />
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <h3 style={{ margin: '0 0 5px 0', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>مساحة التخزين المستهلكة</h3>
                        <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--text-main)' }} dir="ltr">{formatSize(totalSize)}</p>
                    </div>
                </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', padding: '15px', backgroundColor: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-color)', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', flexWrap: 'wrap', gap: '15px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <label style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 'bold', margin: 0 }}>عرض:</label>
                        <select 
                            value={itemsPerPage} 
                            onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.85rem', width: 'auto', margin: 0 }}
                        >
                            <option value={30}>30 صورة</option>
                            <option value={50}>50 صورة</option>
                            <option value={100}>100 صورة</option>
                        </select>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <label style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: 'bold', margin: 0 }}>ترتيب حسب:</label>
                        <select 
                            value={sortOrder} 
                            onChange={(e) => { setSortOrder(e.target.value); setCurrentPage(1); }}
                            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-body)', color: 'var(--text-main)', fontSize: '0.85rem', width: 'auto', margin: 0 }}
                        >
                            <option value="newest">الأحدث أولاً</option>
                            <option value="oldest">الأقدم أولاً</option>
                            <option value="largest">الأكبر حجماً</option>
                            <option value="smallest">الأصغر حجماً</option>
                        </select>
                    </div>
                </div>
                
                {selectedImages.length > 0 && (
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button onClick={toggleSelectAll} className="action-button edit" style={{ margin: 0, padding: '8px 20px', backgroundColor: 'var(--text-secondary)' }}>
                            {currentImages.every(img => selectedImages.includes(img.key)) && currentImages.length > 0 ? 'إلغاء التحديد' : 'تحديد الكل في الصفحة'}
                        </button>
                        <button onClick={handleBulkDelete} className="action-button delete" style={{ margin: 0, padding: '8px 20px' }}>
                            <FontAwesomeIcon icon={faTrash} /> حذف المحدد ({selectedImages.length})
                        </button>
                    </div>
                )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '20px' }}>
                {currentImages.map((img) => (
                <div 
                    key={img.key} 
                    style={{ backgroundColor: 'var(--bg-card)', border: selectedImages.includes(img.key) ? '2px solid var(--primary-color)' : '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', boxShadow: selectedImages.includes(img.key) ? '0 0 0 4px rgba(229,142,79,0.1)' : '0 4px 10px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', position: 'relative', transition: 'all 0.2s', userSelect: 'none' }}
                    onMouseDown={(e) => handleMouseDown(e, img.key)}
                    onMouseMove={handleMouseMove}
                    onMouseEnter={() => handleMouseEnter(img.key)}
                >
                    
                    <div style={{ position: 'absolute', top: '10px', right: '10px', zIndex: 10 }} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                        <input 
                            type="checkbox" 
                            checked={selectedImages.includes(img.key)} 
                            onChange={() => toggleSelect(img.key)} 
                            style={{ transform: 'scale(1.5)', cursor: 'pointer', margin: 0 }}
                        />
                    </div>

                        <div style={{ position: 'relative', width: '100%', paddingTop: '100%', cursor: 'zoom-in' }} onClick={(e) => handleImageClick(e, img.url)}>
                            <img 
                                src={sanitizeUrl(img.url)} 
                                alt={img.key} 
                                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                                loading="lazy"
                                draggable="false"
                            />
                        </div>
                        <div style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', direction: 'ltr', textAlign: 'right' }} title={img.key}>
                                {img.key.split('/').pop()}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>{formatSize(img.size)}</span>
                                <span dir="ltr">{new Date(img.uploaded).toLocaleDateString('ar-IQ', { timeZone: 'Asia/Baghdad' })}</span>
                            </div>
                            <div style={{ display: 'flex', gap: '5px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                                <button onClick={() => copyUrl(img.url)} className="action-btn-icon view" style={{ flex: 1 }} title="نسخ الرابط">
                                    <FontAwesomeIcon icon={faCopy} />
                                </button>
                                <button onClick={() => handleDelete(img.key)} className="action-btn-icon delete" style={{ flex: 1 }} title="حذف الصورة">
                                    <FontAwesomeIcon icon={faTrash} />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
                {images.length === 0 && (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '50px', color: '#888' }}>
                        لا توجد صور مرفوعة حالياً.
                    </div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="pagination" style={{ marginTop: '30px' }}>
                    <button onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1}>
                        &laquo; السابق
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => (
                        <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={currentPage === i + 1 ? 'active' : ''}>
                            {i + 1}
                        </button>
                    ))}
                    <button onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages}>
                        التالي &raquo;
                    </button>
                </div>
            )}

            {enlargedImage && (
                <div className="lightbox-overlay" onClick={() => setEnlargedImage(null)} style={{ zIndex: 3000 }}>
                    <span className="lightbox-close" onClick={() => setEnlargedImage(null)}><FontAwesomeIcon icon={faTimes} /></span>
                    <img src={sanitizeUrl(enlargedImage)} className="lightbox-image" onClick={(e) => e.stopPropagation()} alt="Enlarged" />
                </div>
            )}
        </div>
    );
};

export default GalleryPage;