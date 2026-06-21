import * as db from './db.js';

async function seed() {
    const client = await db.connect();
    try {
        console.log("🌱 بدء عملية إدخال البيانات التجريبية...");

        // 1. إضافة الأقسام (Categories)
        console.log("📂 إضافة الأقسام...");
        const cat1 = await client.run(
            "INSERT INTO categories (name, description, image_url) VALUES ($1, $2, $3)",
            ['فساتين بناتي', 'أجمل الفساتين للمناسبات السعيدة', 'https://placehold.co/400x400?text=Dresses']
        );
        const cat2 = await client.run(
            "INSERT INTO categories (name, description, image_url) VALUES ($1, $2, $3)",
            ['أطقم ولادي', 'أطقم رسمية وكاجوال للأولاد', 'https://placehold.co/400x400?text=Sets']
        );

        console.log("⚙️ إضافة الخصائص (المقاس واللون)...");
        const propSize = await client.run("INSERT INTO properties (name, type, slug) VALUES ($1, $2, $3)", ['المقاس', 'text', 'size']);
        const propColor = await client.run("INSERT INTO properties (name, type, slug) VALUES ($1, $2, $3)", ['اللون', 'color', 'color']);

        // 3. إضافة السمات (Attributes)
        console.log("🎨 إضافة قيم السمات...");
        const attrSize34 = await client.run("INSERT INTO attributes (property_id, value) VALUES ($1, $2)", [propSize.lastID, '3-4 سنوات']);
        const attrSize56 = await client.run("INSERT INTO attributes (property_id, value) VALUES ($1, $2)", [propSize.lastID, '5-6 سنوات']);
        
        const attrColorPink = await client.run("INSERT INTO attributes (property_id, value, display_value) VALUES ($1, $2, $3)", [propColor.lastID, 'وردي', '#FFC0CB']);
        const attrColorBlue = await client.run("INSERT INTO attributes (property_id, value, display_value) VALUES ($1, $2, $3)", [propColor.lastID, 'أزرق', '#0000FF']);

        // 4. إضافة منتج تجريبي (Product)
        console.log("🛍️ إضافة منتج تجريبي...");
        const product = await client.run(
            `INSERT INTO products (name, description, image_url, category, brand, is_active, slug) 
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
                'فستان الأميرة المخملي', 
                'فستان شتوي رائع مصنوع من أفضل أنواع المخمل التركي.', 
                'https://placehold.co/600x800?text=Velvet+Dress', 
                'فساتين بناتي', 
                'KIDA Brand', 
                1, 
                'velvet-princess-dress'
            ]
        );
        const productId = product.lastID;

        // 5. إضافة متغيرات المنتج (Variants)
        console.log("🔢 إضافة متغيرات المنتج...");
        
        // المتغير الأول: وردي، مقاس 3-4
        const variant1 = await client.run(
            `INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity, is_default) 
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [productId, 'KIDA-DR-PNK-34', 15000, 25000, 10, 1]
        );
        await client.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES ($1, $2)", [variant1.lastID, attrSize34.lastID]);
        await client.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES ($1, $2)", [variant1.lastID, attrColorPink.lastID]);

        // المتغير الثاني: وردي، مقاس 5-6
        const variant2 = await client.run(
            `INSERT INTO product_variants (product_id, sku, cost_price, selling_price, stock_quantity, is_default) 
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [productId, 'KIDA-DR-PNK-56', 15000, 25000, 5, 0]
        );
        await client.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES ($1, $2)", [variant2.lastID, attrSize56.lastID]);
        await client.run("INSERT INTO product_variant_attributes (variant_id, attribute_id) VALUES ($1, $2)", [variant2.lastID, attrColorPink.lastID]);

        // 6. إضافة صور المعرض
        console.log("🖼️ إضافة صور المعرض...");
        await client.run("INSERT INTO product_images (product_id, image_url) VALUES ($1, $2)", [productId, 'https://placehold.co/600x800?text=Side+View']);
        await client.run("INSERT INTO product_images (product_id, image_url) VALUES ($1, $2)", [productId, 'https://placehold.co/600x800?text=Back+View']);

        // 7. إضافة إعدادات افتراضية
        console.log("⚙️ إضافة الإعدادات...");
        await client.run("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING", ['store_name', 'متجر كيدا للأطفال']);
        await client.run("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING", ['shipping_cost', '5000']);

        console.log("✅ تمت عملية إدخال البيانات التجريبية بنجاح!");
    } catch (err) {
        console.error("❌ فشل إدخال البيانات التجريبية:", err.message);
    } finally {
        client.release();
        process.exit();
    }
}

seed();