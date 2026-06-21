PRAGMA foreign_keys = OFF;

-- KIDAPro D1 Initialization Script
-- This file combines schema creation and data seeding for a one-step setup.

-- =================================================================
-- Schema Definition (from schema_full.sql)
-- =================================================================

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'customer',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    category TEXT,
    sub_category TEXT,
    brand TEXT,
    settings TEXT,
    is_active INTEGER DEFAULT 1,
    is_deleted INTEGER DEFAULT 0,
    product_link TEXT,
    slug TEXT UNIQUE,
    seo_title TEXT,
    seo_description TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    sku TEXT UNIQUE,
    cost_price REAL,
    selling_price REAL NOT NULL,
    sale_price REAL,
    stock_quantity INTEGER NOT NULL,
    image_url TEXT,
    is_default INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT UNIQUE,
    parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    description TEXT,
    image_url TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT,
    type TEXT NOT NULL DEFAULT 'text',
    sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS attributes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    value TEXT NOT NULL,
    display_value TEXT,
    sort_order INTEGER DEFAULT 0,
    is_default INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_variant_attributes (
    variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE,
    attribute_id INTEGER REFERENCES attributes(id) ON DELETE CASCADE,
    PRIMARY KEY (variant_id, attribute_id)
);

CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    image_url TEXT,
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_collections (
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    collection_id INTEGER REFERENCES collections(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, collection_id)
);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE,
    value TEXT
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_phone TEXT NOT NULL DEFAULT '',
    governorate TEXT,
    landmark TEXT,
    total_amount REAL,
    status TEXT DEFAULT 'قيد التجهيز',
    payment_method TEXT,
    notes TEXT,
    coupon_code TEXT,
    is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    product_name TEXT,
    variant_details TEXT,
    quantity INTEGER,
    price REAL,
    variant_id INTEGER
);

CREATE TABLE IF NOT EXISTS blocked_numbers (
    phone TEXT PRIMARY KEY,
    reason TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL,
    discount_value REAL NOT NULL,
    expiry_date TEXT,
    usage_count INTEGER DEFAULT 0,
    usage_limit INTEGER,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- =================================================================
-- Data Insertion (from d1_data_export.sql)
-- =================================================================

-- Data for categories
INSERT OR IGNORE INTO categories (id, name, slug, parent_id, description, image_url, created_at, sort_order) VALUES (1, 'فساتين حفلات', 'party-dresses', NULL, '', '/uploads/1772698980469-378949608.png', '2026-03-02 10:36:12', 0);
INSERT OR IGNORE INTO categories (id, name, slug, parent_id, description, image_url, created_at, sort_order) VALUES (2, 'فساتين كجول', 'casual-dresses', NULL, '', '/uploads/1772699087371-920562816.webp', '2026-03-02 16:02:03', 1);
INSERT OR IGNORE INTO categories (id, name, slug, parent_id, description, image_url, created_at, sort_order) VALUES (3, 'احذية وحقايب', 'shoes-and-bags', NULL, '', '/uploads/1772699178102-732243604.png', '2026-03-05 08:26:19', 2);

-- Data for properties
INSERT OR IGNORE INTO properties (id, name, type, slug, sort_order) VALUES (1, 'اللون', 'color', 'color', 1);
INSERT OR IGNORE INTO properties (id, name, type, slug, sort_order) VALUES (2, 'العمر', 'text', 'age', 0);
INSERT OR IGNORE INTO properties (id, name, type, slug, sort_order) VALUES (3, 'الحجم', 'text', 'size', 2);

-- Data for attributes
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (3, 1, 'اخضر', '#21de2e', 1, 1);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (4, 2, '12 سنة', NULL, 0, 1);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (5, 2, '10 سنوات', NULL, 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (6, 1, 'بيج', '#f0e80f', 2, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (8, 1, 'احمر', '#e50606', 3, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (9, 1, 'اسود', '#000000', 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (10, 2, '8 سنة', '#000000', 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (11, 1, 'ابيض', '#ffffff', 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (12, 2, '7 سنوات', NULL, 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (13, 2, '5 سنوات', NULL, 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (14, 2, '11 سنة', NULL, 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (15, 1, 'وردي', '#d490d5', 0, 0);
INSERT OR IGNORE INTO attributes (id, property_id, value, display_value, sort_order, is_default) VALUES (16, 2, '14 سنة', NULL, 0, 0);

-- Data for collections
INSERT OR IGNORE INTO collections (id, name, is_active, sort_order, created_at) VALUES (1, 'وصل حديثا', 1, 1, '2026-03-02 14:50:52');

-- Data for products
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (5, 'فستان كجول قطعتين', '', '/uploads/1772483549183-32138687.jpg', '["فساتين كجول"]', 1, '2026-03-02 20:32:29', '', '', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', NULL, NULL, NULL, NULL, 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (6, 'فستان كجول قطعتين (نسخة)', '', '/uploads/1772483549126-750118256.jpg', '["فساتين كجول"]', 1, '2026-03-03 04:46:04', '', '', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', NULL, NULL, NULL, NULL, 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (7, 'حذاء اديداس رياضي', '- متوفر بللون واحد فقط
- قاعدة مرنة ومريحة
- يتم توفيرة خلال 24 ساعة', '/uploads/1772603309998-396271929.jpg', '["فساتين حفلات"]', 1, '2026-03-04 05:48:30', '', '', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', '/shose', NULL, NULL, NULL, 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (8, 'عطر ماركة Armani Stronger', '- Armani Stronger
- Armani Stronger
-Armani Stronger', '/uploads/1772603725823-430663760.jpg', '["فساتين كجول"]', 1, '2026-03-04 05:55:25', '', '', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', NULL, 'Armani-Stronger', '', '', 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (10, 'فستان اكمام قصيرة اسود', '<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان كجول تصميم راقي</li>
<li tabindex="0" data-sleek-node-id="dc4f4d">خامة ليكرا باللون اسود</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر بقياسات 13 و 14 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1', '["فساتين كجول"]', 1, '2026-03-04 22:52:21', '', '', '{"show_price":true}', NULL, 'sk2404030953097285', 'فستان اكمام قصيرة اسود', '', 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (11, 'فستان قديفة اخضر', '<ul>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">فستان بخامه قديفه شتائي</li>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">متوفر باللون الاخضر</li>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">متوفر بقياسات 5 و 7 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1', '["فساتين حفلات"]', 1, '2026-03-04 22:56:49', 'شي ان', 'صيفي', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', NULL, 'sk2410143141116188-2-2', 'فستان قديفة اخضر', 'فستان بخامه قديفه شتائي متوفر باللون الاخضر متوفر بقياسات 5 و 7 سنة ...', 0);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (12, 'فستان حفلات وردي', '<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', '["فساتين حفلات"]', 1, '2026-03-04 23:15:14', '', '', '{"show_price":true,"free_shipping":false,"allow_reviews":true}', 'https://kida-iq.com/product/pink-mesh-party-dress/', 'pink-mesh-party-dress', 'فستان حفلات وردي', '', 1);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (13, 'فستان حفلات وردي (نسخة)', '<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', '["فساتين حفلات"]', 0, '2026-03-05 06:42:41', '', '', '{"show_price":true}', NULL, 'pink-mesh-party-dress-copy-1772692961955', 'فستان حفلات وردي', '', 1);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (14, 'فستان حفلات وردي (نسخة)', '<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', '["فساتين حفلات"]', 0, '2026-03-05 07:16:55', '', '', '{"show_price":true}', NULL, 'pink-mesh-party-dress-copy-1772695015981', 'فستان حفلات وردي', '', 1);
INSERT OR IGNORE INTO products (id, name, description, image_url, category, is_active, created_at, brand, sub_category, settings, product_link, slug, seo_title, seo_description, is_deleted) VALUES (15, 'كلابية قرقيعان باللون اسود', '<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">دراعة طويلة للمناسبات</li>
<li tabindex="0" data-sleek-node-id="dc4f4d">خامة شيفون</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر بقياسات14 سنة</li>
</ul>
', 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1', '["رمضان"]', 1, '2026-03-05 11:11:01', '', '', '{"show_price":true}', 'https://kida-iq.com/product/leap-crew/', 'leap-crew', 'كلابية قرقيعان باللون اسود', '', 0);

-- Data for product_variants
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (7, 5, 'sk25080149757478249', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (11, 5, 'sk25080149757478249-11', 12000, 24000, 5, NULL, 22000, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (12, 5, 'sk25080149757478249-12', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (13, 5, 'sk25080149757478249-13', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (14, 5, 'sk25080149757478249-14', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (15, 5, 'sk25080149757478249-15', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (16, 5, 'sk25080149757478249-16', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (17, 5, 'sk25080149757478249-17', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (18, 5, 'sk25080149757478249-18', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (19, 6, 'sk25080149757478249-COPY-1772513164439', 12000, 24000, 0, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (20, 6, 'sk25080149757478249-COPY-1772513164445', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (23, 6, 'sk25080149757478249-COPY-1772513164454', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (28, 6, 'sk25080149757478249-COPY-1772513164439-28', 12000, 24000, 5, NULL, NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (29, 7, 'sx2501091718715215', 12000, 24000, 2, '', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (30, 8, 'sb25070240907883036', 133000, 250000, 2, '', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (32, 10, 'sk251118778486696964-1', 0, 28000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (33, 11, 'sk2408203269495248', 20000, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (34, 12, 'sk2408020320619637', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (35, 13, 'sk2408020320619637-COPY-1772692961960', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (36, 14, 'sk2408020320619637-COPY-1772695015986', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (37, 12, 'sk2408020320619637-37', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (39, 12, 'sk2408020320619637-39', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1', NULL, 0);
INSERT OR IGNORE INTO product_variants (id, product_id, sku, cost_price, selling_price, stock_quantity, image_url, sale_price, is_default) VALUES (40, 15, 'sk251227163792273635929-1', 0, 25000, 0, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1', NULL, 0);

-- Data for product_images
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (51, 5, '/uploads/1772483549183-32138687.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (52, 5, '/uploads/1772483549126-750118256.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (53, 5, '/uploads/1772483549106-953161336.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (54, 5, '/uploads/1772483549199-788395164.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (55, 5, '/uploads/1772483549144-921343192.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (56, 5, '/uploads/1772483549171-228951462.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (75, 6, '/uploads/1772483549126-750118256.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (76, 6, '/uploads/1772483549183-32138687.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (77, 6, '/uploads/1772483549106-953161336.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (78, 6, '/uploads/1772483549199-788395164.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (79, 6, '/uploads/1772483549144-921343192.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (80, 6, '/uploads/1772483549171-228951462.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (81, 7, '/uploads/1772603309998-396271929.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (82, 7, '/uploads/1772603309998-421959800.png');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (83, 7, '/uploads/1772603310004-934995758.png');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (84, 7, '/uploads/1772603310011-970657406.png');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (85, 7, '/uploads/1772603310015-735839447.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (88, 10, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (89, 10, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758563fb323d9775fe8de58fc1a5626002e24.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (90, 10, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1716775864d575f7f4af4edc397a4e2d764fad4dbf.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (91, 10, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/171677585396cba0a1b16c483965eafe854dc0d31d.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (92, 10, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/171677586038fc30bc5300d07a7f83ca344696955d.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (101, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (102, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163006.jpg?fit=1440%2C1921&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (103, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163005-1.jpg?fit=1440%2C1921&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (104, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162824.jpg?fit=1324%2C1771&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (105, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162822.jpg?fit=1440%2C1920&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (106, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162823.jpg?fit=1440%2C2160&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (107, 11, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163008.jpg?fit=1440%2C1921&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (112, 8, '/uploads/1772603725823-430663760.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (113, 8, '/uploads/1772603725824-570840817.jpg');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (114, 13, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (115, 13, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (116, 13, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (117, 13, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/17253453708bc89b542860f6bb90a7eabe444e2d3b.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (118, 14, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (119, 14, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (120, 14, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (121, 14, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/17253453708bc89b542860f6bb90a7eabe444e2d3b.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (125, 12, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (126, 12, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (127, 12, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (128, 15, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (129, 15, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165016131a171cde31ff08d2567e3589b30538.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (130, 15, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165027339fc77dfb048422b3839245c59ad6dc.jpg?fit=1340%2C1785&ssl=1');
INSERT OR IGNORE INTO product_images (id, product_id, image_url) VALUES (131, 15, 'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/170416501259dde43487b23d37e72610701a0a9baa.jpg?fit=1340%2C1785&ssl=1');

-- Data for product_variant_attributes
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (7, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (11, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (11, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (13, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (14, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (14, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (15, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (15, 5);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (16, 8);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (17, 8);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (17, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (18, 8);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (18, 5);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (19, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (28, 6);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (20, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (20, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (23, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (23, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (29, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (29, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (33, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (33, 13);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (30, 3);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (30, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (34, 11);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (34, 5);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (37, 11);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (37, 4);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (39, 9);
INSERT OR IGNORE INTO product_variant_attributes (variant_id, attribute_id) VALUES (39, 4);

-- Data for settings
INSERT OR IGNORE INTO settings (id, key, value) VALUES (1, 'announcement_text', 'اهلا وسهلا بكم ');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (2, 'announcement_direction', 'ltr');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (3, 'announcement_bg_color', '#E58E4F');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (4, 'announcement_text_color', '#FFFFFF');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (5, 'announcement_height', '30');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (6, 'notification_email', 'krar.allateef@gmail.com');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (7, 'social_facebook', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (8, 'social_instagram', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (9, 'social_whatsapp', '07801424149');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (14, 'admin_password', '$2b$10$ytmn7GxFDMDh7KkJosL0xeYdwz0h.bQuuCok281EliH9DYmdITuVe');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (19, 'shipping_cost', '3000');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (20, 'free_shipping_threshold', '50000');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (28, 'store_logo', '/uploads/1772622641178-929212476.png');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (32, 'store_phone', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (33, 'social_tiktok', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (38, 'page_title', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (39, 'theme_color', '#E58E4F');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (40, 'maintenance_mode', 'false');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (41, 'maintenance_message', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (49, 'shipping_type', 'fixed');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (50, 'governorate_shipping_costs', '{}');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (51, 'facebook_pixel_id', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (52, 'woocommerce_url', 'https://kida-iq.com/');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (53, 'meta_test_event_code', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (54, 'enable_conversions_api', 'false');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (55, 'meta_access_token', '');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (56, 'woocommerce_consumer_key', 'ck_7300e6a111ee9904b24f8b1a625d4648980b1fed');
INSERT OR IGNORE INTO settings (id, key, value) VALUES (57, 'woocommerce_consumer_secret', 'cs_44e2df293d788be812b5a20624f85b0d700d3360');

-- Data for orders
INSERT OR IGNORE INTO orders (id, customer_phone, governorate, landmark, total_amount, status, payment_method, notes, is_read, created_at, coupon_code) VALUES (1, '07801424149', 'المثنى', 'المول', 39000, 'قيد التجهيز', 'cash_on_delivery', '', 0, '2026-03-04 05:38:40', NULL);
INSERT OR IGNORE INTO orders (id, customer_phone, governorate, landmark, total_amount, status, payment_method, notes, is_read, created_at, coupon_code) VALUES (2, '07801424149', 'كركوك', 'You ', 48000, 'تم استلام الطلب', 'cash_on_delivery', '', 0, '2026-03-04 09:46:54', 'SAVE5000');
INSERT OR IGNORE INTO orders (id, customer_phone, governorate, landmark, total_amount, status, payment_method, notes, is_read, created_at, coupon_code) VALUES (3, '07801424149', 'النجف', 'وعليكم ', 72000, 'قيد التجهيز', 'cash_on_delivery', '', 0, '2026-03-05 11:35:42', NULL);

-- Data for order_items
INSERT OR IGNORE INTO order_items (id, order_id, product_name, variant_details, quantity, price, variant_id) VALUES (2, 1, 'فستان كجول قطعتين (نسخة)', 'اخضر - 12 سنة', 1, 24000, 20);
INSERT OR IGNORE INTO order_items (id, order_id, product_name, variant_details, quantity, price, variant_id) VALUES (3, 2, 'حذاء اديداس رياضي', 'اخضر - 12 سنة', 2, 24000, 29);
INSERT OR IGNORE INTO order_items (id, order_id, product_name, variant_details, quantity, price, variant_id) VALUES (4, 3, 'حذاء اديداس رياضي', 'اخضر - 12 سنة', 3, 24000, 29);

-- Data for coupons
INSERT OR IGNORE INTO coupons (id, code, discount_type, discount_value, expiry_date, is_active, created_at, usage_limit, usage_count) VALUES (1, 'WELCOME10', 'percentage', 10, NULL, 1, '2026-03-04 07:00:48', NULL, 0);
INSERT OR IGNORE INTO coupons (id, code, discount_type, discount_value, expiry_date, is_active, created_at, usage_limit, usage_count) VALUES (2, 'SAVE5000', 'fixed', 5000, '', 0, '2026-03-04 07:00:48', '', 1);

PRAGMA foreign_keys = ON;