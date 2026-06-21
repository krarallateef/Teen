import { useState, useMemo } from 'react';

/**
 * Custom Hook for Advanced Client-Side Filtering
 * يتيح لك تصفية المنتجات في الواجهة الأمامية بدون إعادة تحميل الصفحة
 */
export const useFilters = (initialProducts = []) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [priceRange, setPriceRange] = useState({ min: 0, max: 1000000 });
    const [selectedSizes, setSelectedSizes] = useState([]);
    const [selectedColors, setSelectedColors] = useState([]);
    const [sortBy, setSortBy] = useState('newest'); // newest, price-asc, price-desc

    const filteredProducts = useMemo(() => {
        let result = [...initialProducts];

        // 1. تصفية بالبحث السريع (اسم أو وصف)
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            result = result.filter(p => p.name?.toLowerCase().includes(query) || p.description?.toLowerCase().includes(query));
        }

        // 2. تصفية بالقسم
        if (selectedCategory && selectedCategory !== 'all') {
            result = result.filter(p => {
                const cat = Array.isArray(p.category) ? p.category : (typeof p.category === 'string' ? JSON.parse(p.category || '[]') : [p.category]);
                return cat.includes(selectedCategory);
            });
        }

        // 3. ترتيب المنتجات الفوري (Sort)
        if (sortBy === 'price-asc') {
            result.sort((a, b) => (a.price || 0) - (b.price || 0));
        } else if (sortBy === 'price-desc') {
            result.sort((a, b) => (b.price || 0) - (a.price || 0));
        } else if (sortBy === 'newest') {
            result.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        }

        return result;
    }, [initialProducts, searchQuery, selectedCategory, priceRange, selectedSizes, selectedColors, sortBy]);

    return {
        filteredProducts,
        searchQuery, setSearchQuery,
        selectedCategory, setSelectedCategory,
        priceRange, setPriceRange,
        selectedSizes, setSelectedSizes,
        selectedColors, setSelectedColors,
        sortBy, setSortBy
    };
};