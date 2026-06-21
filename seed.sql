-- إضافة الأقسام
INSERT INTO categories (name, description, image_url) VALUES ('فساتين بناتي', 'أجمل الفساتين للمناسبات السعيدة', 'https://placehold.co/400x400?text=Dresses');
INSERT INTO categories (name, description, image_url) VALUES ('أطقم ولادي', 'أطقم رسمية وكاجوال للأولاد', 'https://placehold.co/400x400?text=Sets');

-- إضافة الخصائص
INSERT INTO properties (name, type, slug) VALUES ('المقاس', 'text', 'size');
INSERT INTO properties (name, type, slug) VALUES ('اللون', 'color', 'color');

-- إضافة السمات (بناءً على المعرفات المتوقعة)
INSERT INTO attributes (property_id, value) VALUES (1, '3-4 سنوات');
INSERT INTO attributes (property_id, value) VALUES (1, '5-6 سنوات');
INSERT INTO attributes (property_id, value, display_value) VALUES (2, 'وردي', '#FFC0CB');
INSERT INTO attributes (property_id, value, display_value) VALUES (2, 'أزرق', '#0000FF');

-- إضافة منتج تجريبي
INSERT INTO products (name, description, image_url, category, brand, is_active, slug) 
VALUES ('فستان الأميرة المخملي', 'فستان شتوي رائع مصنوع من أفضل أنواع المخمل التركي.', 'https://placehold.co/600x800?text=Velvet+Dress', 'فساتين بناتي', 'KIDA Brand', 1, 'velvet-princess-dress');

-- إضافة متغيرات المنتج
INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity, is_default) 
VALUES (1, 'KIDA-DR-PNK-34', 15000, 25000, 10, 1);
INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity, is_default) 
VALUES (1, 'KIDA-DR-PNK-56', 15000, 25000, 5, 0);

-- ربط السمات بالمتغيرات
INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (1, 1);
INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (1, 3);
INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (2, 2);
INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (2, 3);

-- إضافة الإعدادات
INSERT OR IGNORE INTO settings (key, value) VALUES ('store_name', 'متجر كيدا للأطفال');
INSERT OR IGNORE INTO settings (key, value) VALUES ('shipping_cost', '3000');