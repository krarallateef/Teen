import React, { createContext, useContext, useState, useEffect } from 'react';

const ProductsDictContext = createContext();

export const useProductsDict = () => useContext(ProductsDictContext);

export const ProductsDictProvider = ({ children }) => {
    const [productsDict, setProductsDict] = useState({});
    const [isDictLoaded, setIsDictLoaded] = useState(false);

    useEffect(() => {
        const fetchProductsDict = async () => {
            try {
                let token = null;
                try {
                    token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
                } catch (e) {}
                
                const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
                const res = await fetch('/api/products?all=true', { headers });
                if (res.ok) {
                    const data = await res.json();
                    const list = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
                    const dict = {};
                    list.forEach(p => {
                        const mainImg = p.image_url;
                        if (mainImg) {
                            dict[String(p.id)] = mainImg;
                            if (p.sku) dict[String(p.sku)] = mainImg;
                        }
                        if (p.variants) {
                            p.variants.forEach(v => {
                                const vImg = v.image_url || mainImg;
                                if (vImg) {
                                    dict[`${p.id}-${v.id}`] = vImg;
                                    dict[String(v.id)] = vImg;
                                    if (v.sku) dict[String(v.sku)] = vImg;
                                }
                            });
                        }
                    });
                    setProductsDict(dict);
                    setIsDictLoaded(true);
                }
            } catch (err) {
                console.error('Error fetching products dictionary:', err);
            }
        };
        fetchProductsDict();
    }, []);

    return (
        <ProductsDictContext.Provider value={{ productsDict, isDictLoaded }}>
            {children}
        </ProductsDictContext.Provider>
    );
};