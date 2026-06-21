import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

// تحديد مسار ملف قاعدة البيانات SQLite
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, 'dress_store.db');

// إنشاء اتصال بقاعدة البيانات
const db = new (sqlite3.verbose()).Database(DB_PATH, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
    if (err) {
        console.error('❌ Error connecting to SQLite database:', err.message);
    } else {
        console.log('✅ Connected to SQLite database successfully!');
        
        // تمكين المفاتيح الخارجية
        db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL DEFAULT '',
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'customer',
                is_active INTEGER DEFAULT 1,
                permissions TEXT DEFAULT '[]',
                phone TEXT,
                page_name TEXT,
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
                product_link TEXT,
                slug TEXT UNIQUE,
                seo_title TEXT,
                seo_description TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS product_variants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                sku TEXT,
                cost_price REAL,
                selling_price REAL NOT NULL,
                stock_quantity INTEGER NOT NULL,
                image_url TEXT,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS product_images (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                image_url TEXT NOT NULL,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                parent_id INTEGER,
                description TEXT,
                image_url TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS properties (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                type TEXT NOT NULL DEFAULT 'text' -- 'text', 'color'
            );

            CREATE TABLE IF NOT EXISTS attributes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER NOT NULL,
                value TEXT NOT NULL,
                display_value TEXT, -- e.g., hex code for color
                FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS product_variant_attributes (
                variant_id INTEGER NOT NULL,
                attribute_id INTEGER NOT NULL,
                FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
                FOREIGN KEY (attribute_id) REFERENCES attributes(id) ON DELETE CASCADE,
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
                product_id INTEGER NOT NULL,
                collection_id INTEGER NOT NULL,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
                FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
                PRIMARY KEY (product_id, collection_id)
            );

            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT NOT NULL UNIQUE,
                value TEXT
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
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                fcm_token TEXT,
                platform TEXT DEFAULT 'web'
            );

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

            CREATE TABLE IF NOT EXISTS coupons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT NOT NULL UNIQUE,
                discount_type TEXT NOT NULL, -- 'percentage' or 'fixed'
                discount_value REAL NOT NULL,
                expiry_date TEXT,
                usage_count INTEGER DEFAULT 0,
                usage_limit INTEGER,
                is_active INTEGER DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS shipments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tracking_code TEXT UNIQUE NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS shipment_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                shipment_id INTEGER NOT NULL,
                variant_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL,
                cost_price REAL NOT NULL,
                selling_price REAL NOT NULL,
                sold_quantity INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                amount REAL NOT NULL,
                category TEXT,
                tracking_code TEXT,
                note TEXT,
                expense_date TEXT DEFAULT CURRENT_TIMESTAMP,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            
            -- فهارس (Indexes) لتسريع عمليات الفلترة وجلب المنتجات في المتجر
            CREATE INDEX IF NOT EXISTS idx_products_status ON products(is_active, is_deleted);
            CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
            
            -- فهارس العلاقات (Foreign Keys) لتسريع جلب بيانات المنتجات والطلبات الصاروخي
            CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants(product_id);
            CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id);
            CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
        `, (err) => {
            if (err) {
                console.error('❌ Error initializing SQLite tables:', err.message);
            } else {
                console.log('✅ SQLite tables initialized or already exist.');

                // ترحيل البيانات: محاولة إضافة الأعمدة الجديدة إذا لم تكن موجودة
                // هذا يعالج قواعد البيانات الموجودة مسبقاً
                const columns = ['sub_category', 'brand', 'settings', 'product_link', 'slug', 'seo_title', 'seo_description'];
                columns.forEach(col => {
                    db.run(`ALTER TABLE products ADD COLUMN ${col} TEXT`, (err) => {
                        // تجاهل الخطأ إذا كان العمود موجوداً بالفعل
                        if (err && !err.message.includes('duplicate column name')) {
                            // console.error(`Migration warning for ${col}:`, err.message);
                        }
                    });
                });

                // ترحيل البيانات: إضافة عمود image_url لجدول product_variants
                db.run(`ALTER TABLE product_variants ADD COLUMN image_url TEXT`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for product_variants image_url:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود sale_price لجدول product_variants
                db.run(`ALTER TABLE product_variants ADD COLUMN sale_price REAL`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for product_variants sale_price:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود slug لجدول properties
                db.run(`ALTER TABLE properties ADD COLUMN slug TEXT`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for properties slug:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود sort_order لجدول properties
                db.run(`ALTER TABLE properties ADD COLUMN sort_order INTEGER DEFAULT 0`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for properties sort_order:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود sort_order لجدول categories
                db.run(`ALTER TABLE categories ADD COLUMN sort_order INTEGER DEFAULT 0`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for categories sort_order:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود sort_order لجدول attributes
                db.run(`ALTER TABLE attributes ADD COLUMN sort_order INTEGER DEFAULT 0`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for attributes sort_order:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود is_default لجدول attributes
                db.run(`ALTER TABLE attributes ADD COLUMN is_default INTEGER DEFAULT 0`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for attributes is_default:`, err.message);
                    }
                });

                // ترحيل البيانات: إضافة عمود is_deleted لجدول products
                db.run(`ALTER TABLE products ADD COLUMN is_deleted INTEGER DEFAULT 0`, (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        // console.error(`Migration warning for products is_deleted:`, err.message);
                    }
                });

                // ترحيل البيانات: حذف أعمدة size و color القديمة لتجنب أخطاء القيود (Constraints)
                // هذا ضروري لأن الجدول القديم يحتوي على هذه الأعمدة كـ NOT NULL بينما النظام الجديد لا يستخدمها
                db.run(`ALTER TABLE product_variants DROP COLUMN size`, (err) => {});
                db.run(`ALTER TABLE product_variants DROP COLUMN color`, (err) => {});

                // ترحيل البيانات: التأكد من وجود أعمدة جدول orders (لحل مشكلة customer_phone)
                db.run(`ALTER TABLE orders ADD COLUMN customer_phone TEXT`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN governorate TEXT`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN landmark TEXT`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN total_amount REAL`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN payment_method TEXT`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN notes TEXT`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN is_read INTEGER DEFAULT 0`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'قيد التجهيز'`, (err) => {});
            db.run(`ALTER TABLE orders ADD COLUMN fcm_token TEXT`, (err) => {});
            db.run(`ALTER TABLE orders ADD COLUMN platform TEXT DEFAULT 'web'`, (err) => {});

                // ترحيل البيانات: التأكد من وجود أعمدة جدول order_items
                db.run(`ALTER TABLE order_items ADD COLUMN product_name TEXT`, (err) => {});
                db.run(`ALTER TABLE order_items ADD COLUMN variant_details TEXT`, (err) => {});
                db.run(`ALTER TABLE order_items ADD COLUMN price REAL`, (err) => {});
                db.run(`ALTER TABLE order_items ADD COLUMN variant_id INTEGER`, (err) => {});

                // ترحيل البيانات: تحديث جدول الكوبونات والطلبات
                db.run(`ALTER TABLE coupons ADD COLUMN usage_count INTEGER DEFAULT 0`, (err) => {});
                db.run(`ALTER TABLE coupons ADD COLUMN usage_limit INTEGER`, (err) => {});
                db.run(`ALTER TABLE orders ADD COLUMN coupon_code TEXT`, (err) => {});

                // ترحيل البيانات: إضافة أعمدة phone و page_name لجدول users
                db.run(`ALTER TABLE users ADD COLUMN phone TEXT`, (err) => {
                    if (err && !err.message.includes('duplicate column name') && !err.message.includes('no such table')) {
                        // console.error('Migration warning for users phone:', err.message);
                    }
                });
                db.run(`ALTER TABLE users ADD COLUMN page_name TEXT`, (err) => {
                    if (err && !err.message.includes('duplicate column name') && !err.message.includes('no such table')) {
                        // console.error('Migration warning for users page_name:', err.message);
                    }
                });

                // ترحيل البيانات: التأكد من وجود عمود tracking_code في جدول expenses
                db.run(`ALTER TABLE expenses ADD COLUMN tracking_code TEXT`, (err) => {
                    if (err && !err.message.includes('duplicate column name') && !err.message.includes('no such table')) {
                        // console.error('Migration warning for expenses tracking_code:', err.message);
                    }
                });

                // إصلاح مشكلة user_id في جدول orders (إذا كان موجوداً من نسخة سابقة)
                db.all("PRAGMA table_info(orders)", (err, rows) => {
                    if (!err && rows) {
                        const hasUserId = rows.some(r => r.name === 'user_id');
                        if (hasUserId) {
                            console.log('⚠️ Detected incompatible "orders" table schema (contains user_id). Recreating table...');
                            db.serialize(() => {
                                db.run("ALTER TABLE orders RENAME TO orders_backup_" + Date.now(), (err) => {
                                    if (!err) {
                                        db.run(`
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
                                            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                                            fcm_token TEXT,
                                            platform TEXT DEFAULT 'web'
                                            )
                                        `, () => console.log('✅ "orders" table recreated successfully.'));
                                    }
                                });
                            });
                        }
                    }
                });

                // إصلاح مشكلة order_items (variant_id constraint)
                db.all("PRAGMA table_info(order_items)", (err, rows) => {
                    if (!err && rows) {
                        const variantIdCol = rows.find(r => r.name === 'variant_id');
                        // إذا كان العمود موجوداً ولديه قيد NOT NULL (notnull === 1)
                        if (variantIdCol && variantIdCol.notnull === 1) {
                            console.log('⚠️ Detected incompatible "order_items" table schema (variant_id is NOT NULL). Recreating table...');
                            db.serialize(() => {
                                db.run("ALTER TABLE order_items RENAME TO order_items_backup_" + Date.now(), (err) => {
                                    if (!err) {
                                        db.run(`
                                            CREATE TABLE IF NOT EXISTS order_items (
                                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                order_id INTEGER,
                                                product_name TEXT,
                                                variant_details TEXT,
                                                quantity INTEGER,
                                                price REAL,
                                                variant_id INTEGER,
                                                FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
                                            )
                                        `, () => console.log('✅ "order_items" table recreated successfully.'));
                                    }
                                });
                            });
                        }
                    }
                });

                // إضافة كوبون تجريبي
                db.run("INSERT OR IGNORE INTO coupons (code, discount_type, discount_value) VALUES ('WELCOME10', 'percentage', 10)");
                db.run("INSERT OR IGNORE INTO coupons (code, discount_type, discount_value) VALUES ('SAVE5000', 'fixed', 5000)");

                // إعداد كلمة مرور افتراضية للمدير (123456) إذا لم تكن موجودة
                db.get("SELECT value FROM settings WHERE key = 'admin_password'", (err, row) => {
                    if (!row) {
                        console.log('⚙️ Setting default admin password...');
                        const hash = bcrypt.hashSync('123456', 10);
                        db.run("INSERT INTO settings (key, value) VALUES ('admin_password', ?)", [hash], (err) => {
                            if (err) console.error('❌ Error setting default password:', err.message);
                            else console.log('✅ Default admin password set to: 123456');
                        });
                    }
                });

                // إضافة بيانات تجريبية إذا كانت الجداول فارغة
                db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
                    if (err) {
                        console.error('❌ Error checking product count:', err.message);
                        return;
                    }
                    if (row.count === 0) {
                        console.log('🌱 Seeding database with sample data...');
                        db.serialize(() => {
                            // إضافة الأقسام
                            db.run("INSERT INTO categories (name, image_url) VALUES ('فساتين', 'https://placehold.co/100x100/ff99cc/ffffff?text=Dresses')");
                            db.run("INSERT INTO categories (name, image_url) VALUES ('أطقم', 'https://placehold.co/100x100/99ccff/ffffff?text=Sets')");

                            // إضافة الخصائص
                            db.run("INSERT INTO properties (name, type) VALUES ('المقاس', 'text')", function(err) {
                                const sizeId = this.lastID;
                                db.run("INSERT INTO attributes (property_id, value) VALUES (?, '3-4 سنوات')", [sizeId]);
                                db.run("INSERT INTO attributes (property_id, value) VALUES (?, '5-6 سنوات')", [sizeId]);
                                // إضافة القياسات الجديدة (12، 13، 14 سنة)
                                db.run("INSERT INTO attributes (property_id, value) VALUES (?, '12 سنة')", [sizeId]);
                                db.run("INSERT INTO attributes (property_id, value) VALUES (?, '13 سنة')", [sizeId]);
                                db.run("INSERT INTO attributes (property_id, value) VALUES (?, '14 سنة')", [sizeId]);
                            });
                            db.run("INSERT INTO properties (name, type) VALUES ('اللون', 'color')", function(err) {
                                const colorId = this.lastID;
                                db.run("INSERT INTO attributes (property_id, value, display_value) VALUES (?, 'وردي', '#FFC0CB')", [colorId]);
                                db.run("INSERT INTO attributes (property_id, value, display_value) VALUES (?, 'أزرق', '#87CEEB')", [colorId]);
                                // إضافة الألوان الجديدة (أحمر، بيج)
                                db.run("INSERT INTO attributes (property_id, value, display_value) VALUES (?, 'أحمر', '#D32F2F')", [colorId]);
                                db.run("INSERT INTO attributes (property_id, value, display_value) VALUES (?, 'بيج', '#F5F5DC')", [colorId]);
                            });

                            // إضافة التصنيفات الافتراضية
                            db.run("INSERT INTO collections (name, sort_order) VALUES ('وصل حديثاً', 1)");
                            db.run("INSERT INTO collections (name, sort_order) VALUES ('الأكثر مبيعاً', 2)");
                            db.run("INSERT INTO collections (name, sort_order) VALUES ('مميز', 3)");

                            // إضافة إعدادات افتراضية
                            db.run("INSERT INTO settings (key, value) VALUES ('notification_email', 'admin@example.com')");
                            db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('shipping_cost', '5000')");
                            db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('free_shipping_threshold', '50000')");

                            // إضافة منتج تجريبي
                            db.run(`INSERT INTO products (name, description, image_url, category, brand, is_active) VALUES (?, ?, ?, ?, ?, 1)`, 
                                ['فستان أميرة وردي', 'فستان رائع للحفلات.', 'https://placehold.co/300x400/ff99cc/ffffff?text=Pink+Dress', 'فساتين', 'Chicco'], 
                                function(err) {
                                    if (err) return console.error(err.message);
                                    const productId = this.lastID;

                                    // إضافة متغير 1: مقاس 3-4، لون وردي
                                    db.run(`INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity) VALUES (?, ?, ?, ?, ?)`,
                                        [productId, 'SKU001', 150, 250, 10],
                                        function(err) {
                                            const variant1Id = this.lastID;
                                            // ربط السمات (مقاس 1، لون 3)
                                            db.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (?, 1)", [variant1Id]);
                                            db.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (?, 3)", [variant1Id]);
                                        }
                                    );

                                    // إضافة متغير 2: مقاس 5-6، لون وردي
                                    db.run(`INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity) VALUES (?, ?, ?, ?, ?)`,
                                        [productId, 'SKU002', 160, 260, 8],
                                        function(err) {
                                            const variant2Id = this.lastID;
                                            // ربط السمات (مقاس 2، لون 3)
                                            db.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (?, 2)", [variant2Id]);
                                            db.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES (?, 3)", [variant2Id]);
                                        }
                                    );
                                }
                            );
                        });
                        console.log('✅ Seed data inserted successfully.');
                    }
                });
            }
        });
    }
});

// Wrapper for db.all to return a Promise, compatible with pg.Pool.query for SELECTs (returns rows)
const query = function(sql, params = []) { // For SELECT statements
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) {
                reject(err);
            } else {
                resolve({ rows: rows });
            }
        });
    });
};

// Wrapper for db.run to return a Promise, for INSERT/UPDATE/DELETE (returns lastID/changes)
const run = function(sql, params = []) { // For INSERT, UPDATE, DELETE statements
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) { // Use 'function' to get 'this.lastID'
            if (err) {
                reject(err);
            } else {
                resolve({ lastID: this.lastID, changes: this.changes });
            }
        });
    });
};

// Expose a transactional client-like interface to mimic pg.Pool
const connect = () => {
    return new Promise((resolve) => {
        // In SQLite, we don't really "connect" a client from a pool in the same way.
        // We just use the global 'db' object.
        // This 'client' object will mimic the pg client for transaction methods.
        let transactionActive = false; // Track transaction state for this "client"
        const client = {
            query: query, // Use the query wrapper for SELECT/ALL
            run: run,   // Use the run wrapper for INSERT/UPDATE/DELETE
            release: () => { /* No-op for SQLite, as there's no pool to release to */ },
            // Mimic transaction methods
            begin: () => {
                return run('BEGIN TRANSACTION').then(() => {
                transactionActive = true;
                });
            },
            commit: () => {
                if (!transactionActive) {
                    console.warn('SQLite Transaction: COMMIT called but no transaction active. This might indicate an issue.');
                    return; // Prevent error if already committed/rolled back
                }
                return run('COMMIT').then(() => {
                transactionActive = false;
                });
            },
            rollback: () => {
                if (!transactionActive) {
                    console.warn('SQLite Transaction: ROLLBACK called but no transaction active. This might indicate an issue.');
                    return; // Prevent error if no transaction is active
                }
                return run('ROLLBACK').then(() => {
                transactionActive = false;
                });
            },
        };
        resolve(client);
    });
};

export { query, run, connect };