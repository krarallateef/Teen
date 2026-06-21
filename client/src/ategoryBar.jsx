// t:\KIDAPro\client\src\CategoryBar.jsx
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './App.css';

// دالة لتأمين الروابط وحماية الموقع من ثغرات XSS
const sanitizeUrl = (url) => {
    if (!url) return '';
    // السماح فقط بالروابط الآمنة
    return /^(https?:\/\/|\/|blob:|data:image\/|mailto:|tel:)/i.test(url) ? url : '#';
};

const CategoryBar = () => {
    const [items, setItems] = useState([]);

    useEffect(() => {
        const fetchItems = async () => {
            try {
                const res = await fetch('/api/category-bar');
                if (res.ok) {
                    const data = await res.json();
                    setItems(data.filter(item => item.is_active));
                }
            } catch (error) {
                console.error('Error fetching category bar items:', error);
            }
        };
        fetchItems();
    }, []);

    if (items.length === 0) return null;

    return (
        <div className="category-bar-container">
            <div className="category-bar">
                {items.map(item => (
                    <Link to={sanitizeUrl(item.link_url) || '#'} key={item.id} className="category-bar-item">
                        <img src={sanitizeUrl(item.image_url) || 'https://placehold.co/80x80?text=?'} alt={item.title} className="category-bar-img" loading="lazy" decoding="async" width="80" height="80" />
                        <span className="category-bar-title">{item.title}</span>
                    </Link>
                ))}
            </div>
        </div>
    );
};

export default CategoryBar;
