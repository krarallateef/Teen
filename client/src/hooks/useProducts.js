import { useState, useEffect } from 'react';

const useProducts = (showArchived) => {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [minMaxPrice, setMinMaxPrice] = useState([0, 10000]);

    useEffect(() => {
        const fetchProducts = async () => {
            try {
                const url = showArchived ? '/api/products?archived=true' : '/api/products';
                const response = await fetch(url);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const data = await response.json();

                let productsList = [];
                if (data.products && Array.isArray(data.products)) {
                    productsList = data.products;
                } else if (Array.isArray(data)) {
                    productsList = data;
                }

                const processedData = productsList.map(product => {
                    let category = product.category;
                    try {
                        if (typeof category === 'string' && category.trim().startsWith('[')) {
                            category = JSON.parse(category);
                        }
                    } catch (e) {}
                    return { ...product, category };
                });

                setProducts(processedData);

                if (processedData.length > 0) {
                    const prices = processedData.map(p => {
                        if (p.variants && p.variants.length > 0) {
                            return Math.min(...p.variants.map(v => {
                                return (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price;
                            }));
                        }
                        return 0;
                    }).filter(p => p > 0);

                    const min = prices.length > 0 ? Math.min(...prices) : 0;
                    const max = prices.length > 0 ? Math.max(...prices) : 10000;

                    // Add a tiny margin to ensure sliders work correctly
                    setMinMaxPrice([min, Math.max(max, min + 1)]);
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchProducts();
    }, [showArchived]);

    return { products, loading, error, minMaxPrice };
};

export default useProducts;
