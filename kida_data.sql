BEGIN TRANSACTION;
CREATE TABLE IF NOT EXISTS attributes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER NOT NULL,
                value TEXT NOT NULL,
                display_value TEXT, sort_order INTEGER DEFAULT 0, is_default INTEGER DEFAULT 0, -- e.g., hex code for color
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
            );
CREATE TABLE IF NOT EXISTS blocked_numbers (phone TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                parent_id INTEGER,
                description TEXT,
                image_url TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP, sort_order INTEGER DEFAULT 0,
                FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
            );
CREATE TABLE IF NOT EXISTS collections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                is_active INTEGER DEFAULT 1,
                sort_order INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
CREATE TABLE IF NOT EXISTS coupons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT NOT NULL UNIQUE,
                discount_type TEXT NOT NULL, -- 'percentage' or 'fixed'
                discount_value REAL NOT NULL,
                expiry_date TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            , usage_limit INTEGER, usage_count INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS order_items (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                order_id INTEGER,
                                                product_name TEXT,
                                                variant_details TEXT,
                                                quantity INTEGER,
                                                price REAL,
                                                variant_id INTEGER,
                                                FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
                                            );
CREATE TABLE IF NOT EXISTS "order_items_backup_1772602703148" (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                variant_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL,
                price_at_order REAL NOT NULL, product_name TEXT, variant_details TEXT, price REAL,
                FOREIGN KEY (order_id) REFERENCES "orders_backup_1772540370279"(id) ON DELETE CASCADE,
                FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
            );
CREATE TABLE IF NOT EXISTS orders (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                customer_phone TEXT,
                                                governorate TEXT,
                                                landmark TEXT,
                                                total_amount REAL,
                                                status TEXT DEFAULT 'قيد التجهيز',
                                                payment_method TEXT,
                                                notes TEXT,
                                                is_read INTEGER DEFAULT 0,
                                                created_at TEXT DEFAULT CURRENT_TIMESTAMP
                                            , coupon_code TEXT);
CREATE TABLE IF NOT EXISTS "orders_backup_1772540370279" (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                order_date TEXT DEFAULT CURRENT_TIMESTAMP,
                total_amount REAL NOT NULL,
                status TEXT DEFAULT 'pending', customer_phone TEXT, notes TEXT, is_read INTEGER DEFAULT 0, payment_method TEXT, landmark TEXT, governorate TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
CREATE TABLE IF NOT EXISTS product_images (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                image_url TEXT NOT NULL,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );
CREATE TABLE IF NOT EXISTS product_variant_attributes (
                variant_id INTEGER NOT NULL,
                attribute_id INTEGER NOT NULL,
                FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
                FOREIGN KEY (attribute_id) REFERENCES attributes(id) ON DELETE CASCADE,
                PRIMARY KEY (variant_id, attribute_id)
            );
CREATE TABLE IF NOT EXISTS product_variants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                sku TEXT, -- إضافة SKU
                cost_price REAL, -- إضافة سعر التكلفة
                selling_price REAL NOT NULL, -- إضافة سعر البيع
                stock_quantity INTEGER NOT NULL, image_url TEXT, sale_price REAL, is_default INTEGER DEFAULT 0,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );
CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT,
                image_url TEXT,
                category TEXT,
                is_active INTEGER DEFAULT 1, -- SQLite uses INTEGER for BOOLEAN (0 for false, 1 for true)
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            , brand TEXT, collections TEXT, sub_category TEXT, settings TEXT, product_link TEXT, slug TEXT, seo_title TEXT, seo_description TEXT, is_deleted INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS properties (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                type TEXT NOT NULL DEFAULT 'text' -- 'text', 'color'
            , slug TEXT, sort_order INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT NOT NULL UNIQUE,
                value TEXT
            );
CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'user',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
INSERT INTO "attributes" VALUES (3,1,'اخضر','#21de2e',1,1),
 (4,2,'12 سنة',NULL,0,1),
 (5,2,'10 سنوات',NULL,0,0),
 (6,1,'بيج','#f0e80f',2,0),
 (8,1,'احمر','#e50606',3,0),
 (9,1,'اسود','#000000',0,0),
 (10,2,'8 سنة','#000000',0,0),
 (11,1,'ابيض','#ffffff',0,0),
 (12,2,'7 سنوات',NULL,0,0),
 (13,2,'5 سنوات',NULL,0,0),
 (14,2,'11 سنة',NULL,0,0),
 (15,1,'وردي','#d490d5',0,0),
 (16,2,'14 سنة',NULL,0,0);
INSERT INTO "categories" VALUES (1,'فساتين حفلات',NULL,'','/uploads/1772698980469-378949608.png','2026-03-02 10:36:12',0),
 (2,'فساتين كجول',NULL,'','/uploads/1772699087371-920562816.webp','2026-03-02 16:02:03',1),
 (3,'احذية وحقايب',NULL,'','/uploads/1772699178102-732243604.png','2026-03-05 08:26:19',2);
INSERT INTO "collections" VALUES (1,'وصل حديثا',1,1,'2026-03-02 14:50:52');
INSERT INTO "coupons" VALUES (1,'WELCOME10','percentage',10.0,NULL,1,'2026-03-04 07:00:48',NULL,0),
 (2,'SAVE5000','fixed',5000.0,'',0,'2026-03-04 07:00:48','',1);
INSERT INTO "order_items" VALUES (1,1,'فستان سهرة أنيق','',1,15000.0,6),
 (2,1,'فستان كجول قطعتين (نسخة)','اخضر - 12 سنة',1,24000.0,20),
 (3,2,'حذاء اديداس رياضي','اخضر - 12 سنة',2,24000.0,29),
 (4,3,'حذاء اديداس رياضي','اخضر - 12 سنة',3,24000.0,29);
INSERT INTO "orders" VALUES (1,'07801424149','المثنى','المول',39000.0,'قيد التجهيز','cash_on_delivery','',0,'2026-03-04 05:38:40',NULL),
 (2,'07801424149','كركوك','You ',48000.0,'تم استلام الطلب','cash_on_delivery','',0,'2026-03-04 09:46:54','SAVE5000'),
 (3,'07801424149','النجف','وعليكم ',72000.0,'قيد التجهيز','cash_on_delivery','',0,'2026-03-05 11:35:42',NULL);
INSERT INTO "product_images" VALUES (51,5,'/uploads/1772483549183-32138687.jpg'),
 (52,5,'/uploads/1772483549126-750118256.jpg'),
 (53,5,'/uploads/1772483549106-953161336.jpg'),
 (54,5,'/uploads/1772483549199-788395164.jpg'),
 (55,5,'/uploads/1772483549144-921343192.jpg'),
 (56,5,'/uploads/1772483549171-228951462.jpg'),
 (75,6,'/uploads/1772483549126-750118256.jpg'),
 (76,6,'/uploads/1772483549183-32138687.jpg'),
 (77,6,'/uploads/1772483549106-953161336.jpg'),
 (78,6,'/uploads/1772483549199-788395164.jpg'),
 (79,6,'/uploads/1772483549144-921343192.jpg'),
 (80,6,'/uploads/1772483549171-228951462.jpg'),
 (81,7,'/uploads/1772603309998-396271929.jpg'),
 (82,7,'/uploads/1772603309998-421959800.png'),
 (83,7,'/uploads/1772603310004-934995758.png'),
 (84,7,'/uploads/1772603310011-970657406.png'),
 (85,7,'/uploads/1772603310015-735839447.jpg'),
 (88,10,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1'),
 (89,10,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758563fb323d9775fe8de58fc1a5626002e24.jpg?fit=1340%2C1785&ssl=1'),
 (90,10,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1716775864d575f7f4af4edc397a4e2d764fad4dbf.jpg?fit=1340%2C1785&ssl=1'),
 (91,10,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/171677585396cba0a1b16c483965eafe854dc0d31d.jpg?fit=1340%2C1785&ssl=1'),
 (92,10,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/171677586038fc30bc5300d07a7f83ca344696955d.jpg?fit=1340%2C1785&ssl=1'),
 (101,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1'),
 (102,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163006.jpg?fit=1440%2C1921&ssl=1'),
 (103,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163005-1.jpg?fit=1440%2C1921&ssl=1'),
 (104,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162824.jpg?fit=1324%2C1771&ssl=1'),
 (105,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162822.jpg?fit=1440%2C1920&ssl=1'),
 (106,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000162823.jpg?fit=1440%2C2160&ssl=1'),
 (107,11,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163008.jpg?fit=1440%2C1921&ssl=1'),
 (112,8,'/uploads/1772603725823-430663760.jpg'),
 (113,8,'/uploads/1772603725824-570840817.jpg'),
 (114,13,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1'),
 (115,13,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1'),
 (116,13,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1'),
 (117,13,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/17253453708bc89b542860f6bb90a7eabe444e2d3b.jpg?fit=1340%2C1785&ssl=1'),
 (118,14,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1'),
 (119,14,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1'),
 (120,14,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1'),
 (121,14,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/17253453708bc89b542860f6bb90a7eabe444e2d3b.jpg?fit=1340%2C1785&ssl=1'),
 (125,12,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1'),
 (126,12,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1'),
 (127,12,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1'),
 (128,15,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1'),
 (129,15,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165016131a171cde31ff08d2567e3589b30538.jpg?fit=1340%2C1785&ssl=1'),
 (130,15,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165027339fc77dfb048422b3839245c59ad6dc.jpg?fit=1340%2C1785&ssl=1'),
 (131,15,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/170416501259dde43487b23d37e72610701a0a9baa.jpg?fit=1340%2C1785&ssl=1');
INSERT INTO "product_variant_attributes" VALUES (7,3),
 (11,3),
 (11,4),
 (13,4),
 (14,3),
 (14,4),
 (15,3),
 (15,5),
 (16,8),
 (17,8),
 (17,4),
 (18,8),
 (18,5),
 (19,3),
 (28,6),
 (20,3),
 (20,4),
 (23,3),
 (23,4),
 (29,3),
 (29,4),
 (33,3),
 (33,13),
 (30,3),
 (30,4),
 (38,9),
 (38,5),
 (34,11),
 (34,5),
 (37,11),
 (37,4),
 (39,9),
 (39,4);
INSERT INTO "product_variants" VALUES (7,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (11,5,'sk25080149757478249',12000.0,24000.0,5,NULL,22000.0,0),
 (12,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (13,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (14,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (15,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (16,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (17,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (18,5,'sk25080149757478249',12000.0,24000.0,5,NULL,NULL,0),
 (19,6,'sk25080149757478249-COPY-1772513164439',12000.0,24000.0,0,NULL,NULL,0),
 (20,6,'sk25080149757478249-COPY-1772513164445',12000.0,24000.0,5,NULL,NULL,0),
 (23,6,'sk25080149757478249-COPY-1772513164454',12000.0,24000.0,5,NULL,NULL,0),
 (28,6,'sk25080149757478249-COPY-1772513164439',12000.0,24000.0,5,NULL,NULL,0),
 (29,7,'sx2501091718715215',12000.0,24000.0,2,'',NULL,0),
 (30,8,'sb25070240907883036',133000.0,250000.0,2,'',NULL,0),
 (32,10,'sk251118778486696964-1',0.0,28000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (33,11,'sk2408203269495248',20000.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1',NULL,0),
 (34,12,'sk2408020320619637',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (35,13,'sk2408020320619637-COPY-1772692961960',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (36,14,'sk2408020320619637-COPY-1772695015986',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (37,12,'sk2408020320619637',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345373f1bb9ac4e8e128853de4cda4a820cf80.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (39,12,'sk2408020320619637',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345367db5832db4512fb7453a4b566a123b741.jpg?fit=1340%2C1785&ssl=1',NULL,0),
 (40,15,'sk251227163792273635929-1',0.0,25000.0,0,'https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1',NULL,0);
INSERT INTO "products" VALUES (5,'فستان كجول قطعتين','','/uploads/1772483549183-32138687.jpg','["فساتين كجول"]',1,'2026-03-02 20:32:29','','[]','','{"show_price":true,"free_shipping":false,"allow_reviews":true}',NULL,NULL,NULL,NULL,0),
 (6,'فستان كجول قطعتين (نسخة)','','/uploads/1772483549126-750118256.jpg','["فساتين كجول"]',1,'2026-03-03 04:46:04','','[]','','{"show_price":true,"free_shipping":false,"allow_reviews":true}',NULL,NULL,NULL,NULL,0),
 (7,'حذاء اديداس رياضي','- متوفر بللون واحد فقط
- قاعدة مرنة ومريحة
- يتم توفيرة خلال 24 ساعة','/uploads/1772603309998-396271929.jpg','["فساتين حفلات"]',1,'2026-03-04 05:48:30','','[]','','{"show_price":true,"free_shipping":false,"allow_reviews":true}','/shose',NULL,NULL,NULL,0),
 (8,'عطر ماركة Armani Stronger','- Armani Stronger
- Armani Stronger
-Armani Stronger','/uploads/1772603725823-430663760.jpg','["فساتين كجول"]',1,'2026-03-04 05:55:25','','[]','','{"show_price":true,"free_shipping":false,"allow_reviews":true}',NULL,'Armani-Stronger','','',0),
 (10,'فستان اكمام قصيرة اسود','<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان كجول تصميم راقي</li>
<li tabindex="0" data-sleek-node-id="dc4f4d">خامة ليكرا باللون اسود</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر بقياسات 13 و 14 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/17167758680798f4f536033befe1eef1955aa2a21f.jpg?fit=1340%2C1785&ssl=1','["فساتين كجول"]',1,'2026-03-04 22:52:21','','[]','','{"show_price":true}',NULL,'sk2404030953097285','فستان اكمام قصيرة اسود','',0),
 (11,'فستان قديفة اخضر','<ul>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">فستان بخامه قديفه شتائي</li>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">متوفر باللون الاخضر</li>
<li class="title-line-camp product-intro__head-name" data-sleek-node-id="dc4f4d" style="text-align:right">متوفر بقياسات 5 و 7 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/01/1000163001.jpg?fit=1440%2C1921&ssl=1','["فساتين حفلات"]',1,'2026-03-04 22:56:49','شي ان','["وصل حديثا"]','صيفي','{"show_price":true,"free_shipping":false,"allow_reviews":true}',NULL,'sk2410143141116188-2-2','فستان قديفة اخضر','فستان بخامه قديفه شتائي متوفر باللون الاخضر متوفر بقياسات 5 و 7 سنة ...',0),
 (12,'فستان حفلات وردي','<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1','["فساتين حفلات"]',1,'2026-03-04 23:15:14','','[]','','{"show_price":true,"free_shipping":false,"allow_reviews":true}','https://kida-iq.com/product/pink-mesh-party-dress/','pink-mesh-party-dress','فستان حفلات وردي','',0),
 (13,'فستان حفلات وردي (نسخة)','<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1','["فساتين حفلات"]',0,'2026-03-05 06:42:41','','[]','','{"show_price":true}',NULL,'pink-mesh-party-dress-copy-1772692961955','فستان حفلات وردي','',1),
 (14,'فستان حفلات وردي (نسخة)','<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">فستان حفلات وردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر باللون الوردي</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">بقياسات 11 و 12 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2025/11/1725345364559610842897d793415da73c85ff20c5.jpg?fit=1340%2C1785&ssl=1','["فساتين حفلات"]',0,'2026-03-05 07:16:55','','[]','','{"show_price":true}',NULL,'pink-mesh-party-dress-copy-1772695015981','فستان حفلات وردي','',1),
 (15,'كلابية قرقيعان باللون اسود','<ul>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">دراعة طويلة للمناسبات</li>
<li tabindex="0" data-sleek-node-id="dc4f4d">خامة شيفون</li>
<li class="title-line-camp product-intro__head-name" style="text-align: right;" tabindex="0" data-sleek-node-id="dc4f4d">متوفر بقياسات14 سنة</li>
</ul>
','https://i0.wp.com/kida-iq.com/wp-content/uploads/2026/02/1704165023055339375a7ab9225e1bc77e5cf9852a.jpg?fit=1340%2C1785&ssl=1','["رمضان"]',1,'2026-03-05 11:11:01','','[]','','{"show_price":true}','https://kida-iq.com/product/leap-crew/','leap-crew','كلابية قرقيعان باللون اسود','',0);
INSERT INTO "properties" VALUES (1,'اللون','color','color',1),
 (2,'العمر','text','age',0),
 (3,'الحجم','text','size',2);
INSERT INTO "settings" VALUES (1,'announcement_text','اهلا وسهلا بكم '),
 (2,'announcement_direction','ltr'),
 (3,'announcement_bg_color','#E58E4F'),
 (4,'announcement_text_color','#FFFFFF'),
 (5,'announcement_height','30'),
 (6,'notification_email','krar.allateef@gmail.com'),
 (7,'social_facebook',''),
 (8,'social_instagram',''),
 (9,'social_whatsapp','07801424149'),
 (14,'admin_password','$2b$10$ytmn7GxFDMDh7KkJosL0xeYdwz0h.bQuuCok281EliH9DYmdITuVe'),
 (19,'shipping_cost','3000'),
 (20,'free_shipping_threshold','50000'),
 (28,'store_logo','/uploads/1772622641178-929212476.png'),
 (32,'store_phone',''),
 (33,'social_tiktok',''),
 (38,'page_title',''),
 (39,'theme_color','#E58E4F'),
 (40,'maintenance_mode','false'),
 (41,'maintenance_message',''),
 (49,'shipping_type','fixed'),
 (50,'governorate_shipping_costs','{}'),
 (51,'facebook_pixel_id',''),
 (52,'woocommerce_url','https://kida-iq.com/'),
 (53,'meta_test_event_code',''),
 (54,'enable_conversions_api','false'),
 (55,'meta_access_token',''),
 (56,'woocommerce_consumer_key','ck_7300e6a111ee9904b24f8b1a625d4648980b1fed'),
 (57,'woocommerce_consumer_secret','cs_44e2df293d788be812b5a20624f85b0d700d3360');
COMMIT;
