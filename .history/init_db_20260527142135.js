import * as db from './db.js';

const schema = `
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'customer',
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

    -- فهارس (Indexes) لتسريع عمليات الفلترة وجلب المنتجات في المتجر
    CREATE INDEX IF NOT EXISTS idx_products_status ON products(is_active, is_deleted);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

    -- فهارس العلاقات (Foreign Keys) لتسريع جلب بيانات المنتجات والطلبات الصاروخي
    CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants(product_id);
    CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
`;

async function init() {
    try {
        // تنفيذ الاستعلامات بشكل متسلسل في SQLite
        const queries = schema.split(';').filter(q => q.trim() !== '');
        for (let q of queries) {
            await db.run(q);
        }

        process.exit(0);
    } catch (err) {
        console.error("خطأ أثناء إنشاء الجداول:", err.message);
        process.exit(1);
    }
}

init();