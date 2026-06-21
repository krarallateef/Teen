import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { getLocalizedFeedValue } from '../server.js'; // استيراد الدالة المساعدة
import { escapeHTML } from './helpers.js';
import { drizzle } from 'drizzle-orm/d1';
import { products, productVariants, productImages, productVariantAttributes, orderItems, orders, attributes, properties, collections as collectionsTable, productCollections, shipments, shipmentItems, expenses, users } from './schema.js';
import { eq, inArray, sql, desc, asc, and, or, like, ne, lte, count, max } from 'drizzle-orm';

const router = new Hono();

// دالة لتفريغ كاش الخلاصات (Feeds) من KV لضمان تحديث البيانات في فيسبوك وجوجل فوراً عند أي تغيير
export const invalidateFeedCache = async (kv) => {
    if (!kv) return;
    const langs = ['ar', 'en', 'ku'];
    const keys = [];
    langs.forEach(lang => {
        keys.push(`google_feed_${lang}`);
        keys.push(`facebook_feed_${lang}`);
    });
    keys.push('site_settings');
    return Promise.all(keys.map(key => kv.delete(key).catch(() => {})));
};

// دالة مساعدة لمسح الكاش عند التحديث
const purgeProductCache = async (c, productId = null) => {
    const cache = caches.default;
    const origin = new URL(c.req.url).origin;
    const promises = [
        cache.delete(origin + '/api/products'),
        cache.delete(origin + '/api/products?all=true')
    ];
    if (productId) {
        promises.push(cache.delete(origin + `/api/products/${productId}`));
        try {
            const db = drizzle(c.env.DB);
            const [product] = await db.select({ slug: products.slug }).from(products).where(eq(products.id, productId)).limit(1);
            if (product && product.slug) {
                promises.push(cache.delete(origin + `/api/products/${product.slug}`));
            }
        } catch (e) {}
    }
    return Promise.all(promises);
};

// API لإضافة منتج جديد مع متغيراته
router.post('/', authenticateToken, async (c) => {
    try {
        const user = c.get('jwtPayload');
        if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') {
            return c.json({ message: 'غير مصرح لك للقيام بهذه العملية' }, 403);
        }

        const { name, name_en, name_ku, description, description_en, description_ku, image_url, category, sub_category, brand, collections, settings, is_active, variants, images, slug, seo_title, seo_title_en, seo_title_ku, seo_description, seo_description_en, seo_description_ku } = await c.req.json();
        if (!name || !category || !variants || variants.length === 0) {
            return c.json({ message: 'الرجاء إدخال اسم المنتج، الفئة، ومتغيرات المنتج.' }, 400);
        }

        const settingsJson = settings ? JSON.stringify(settings) : JSON.stringify({ show_price: true, free_shipping: false, allow_reviews: true });
        const categoryJson = Array.isArray(category) ? JSON.stringify(category) : category;

        // 🛡️ حماية XSS: تعقيم المدخلات وتحديد أطوالها لمنع استنزاف قاعدة البيانات
        const safeName = escapeHTML(String(name).substring(0, 200));
        const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 200)) : null;
        const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 200)) : null;
        const safeDesc = description ? escapeHTML(String(description).substring(0, 5000)) : null;
        const safeDescEn = description_en ? escapeHTML(String(description_en).substring(0, 5000)) : null;
        const safeDescKu = description_ku ? escapeHTML(String(description_ku).substring(0, 5000)) : null;
        const safeSubCat = sub_category ? escapeHTML(String(sub_category).substring(0, 100)) : null;
        const safeBrand = brand ? escapeHTML(String(brand).substring(0, 100)) : null;
        const safeSeoTitle = seo_title ? escapeHTML(String(seo_title).substring(0, 200)) : null;
        const safeSeoTitleEn = seo_title_en ? escapeHTML(String(seo_title_en).substring(0, 200)) : null;
        const safeSeoTitleKu = seo_title_ku ? escapeHTML(String(seo_title_ku).substring(0, 200)) : null;
        const safeSeoDesc = seo_description ? escapeHTML(String(seo_description).substring(0, 500)) : null;
        const safeSeoDescEn = seo_description_en ? escapeHTML(String(seo_description_en).substring(0, 500)) : null;
        const safeSeoDescKu = seo_description_ku ? escapeHTML(String(seo_description_ku).substring(0, 500)) : null;
        const productSlug = slug && slug.trim() ? escapeHTML(slug.trim().replace(/\s+/g, '-').substring(0, 200)) : safeName.trim().replace(/\s+/g, '-') + '-' + Date.now();

        const db = drizzle(c.env.DB);
        
        const [productResult] = await db.insert(products).values({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            description: safeDesc,
            descriptionEn: safeDescEn,
            descriptionKu: safeDescKu,
            imageUrl: image_url,
            category: categoryJson,
            subCategory: safeSubCat,
            brand: safeBrand,
            settings: settingsJson,
            isActive: (user.role === 'vendor') ? 0 : (is_active === false || is_active === 0 || is_active === '0' ? 0 : 1),
            slug: productSlug,
            seoTitle: safeSeoTitle,
            seoTitleEn: safeSeoTitleEn,
            seoTitleKu: safeSeoTitleKu,
            seoDescription: safeSeoDesc,
            seoDescriptionEn: safeSeoDescEn,
            seoDescriptionKu: safeSeoDescKu,
            vendorId: user.role === 'vendor' ? user.id : null
        }).returning({ id: products.id });
        
        const productId = productResult.id;

        if (collections && Array.isArray(collections) && collections.length > 0) {
            // Fetch all relevant collection IDs in one go
            const existingCollections = await db.select({ id: collectionsTable.id, name: collectionsTable.name })
                .from(collectionsTable)
                .where(inArray(collectionsTable.name, collections));
            const collectionMap = new Map(existingCollections.map(col => [col.name, col.id]));

            const productCollectionInserts = [];
            for (const colName of collections) {
                const colId = collectionMap.get(colName);
                if (colId) {
                    productCollectionInserts.push({ productId: productId, collectionId: colId });
                }
            }
            if (productCollectionInserts.length > 0) {
                await db.insert(productCollections).values(productCollectionInserts).onConflictDoNothing();
            }
        }

        if (variants && variants.length > 0) {
            for (const variant of variants) {
                if (!variant.sku || variant.selling_price == null || variant.stock_quantity == null) {
                    return c.json({ message: 'حقول SKU، سعر البيع، والكمية مطلوبة لكل متغير.' }, 400);
                }
                const { sku, cost_price, selling_price, sale_price, stock_quantity, attribute_ids, image_url, is_default } = variant;
                
                const safeSku = escapeHTML(String(sku).substring(0, 100));
                const safeSellingPrice = Math.max(0, parseFloat(selling_price) || 0);
                const safeStockQuantity = Math.max(0, parseInt(stock_quantity) || 0);

                const [variantResult] = await db.insert(productVariants).values({
                    productId: productId,
                    sku: safeSku,
                    costPrice: user.role === 'vendor' ? 0 : (cost_price ? parseFloat(cost_price) : null),
                    sellingPrice: safeSellingPrice,
                    salePrice: sale_price ? parseFloat(sale_price) : null,
                    stockQuantity: safeStockQuantity,
                    imageUrl: image_url,
                    isDefault: is_default ? 1 : 0
                }).returning({ id: productVariants.id });
                
                const variantId = variantResult.id;

                // Collect all unique property names and attribute values from variants
                const uniquePropertyNames = new Set();
                const uniqueAttributeValues = new Set();
                if (attribute_ids && Array.isArray(attribute_ids)) {
                    // Assuming attribute_ids are actual attribute IDs, we need to fetch their property names and values
                    // This is a simplification; a more robust solution would involve fetching properties and attributes in bulk
                    // based on the incoming attribute_ids or their values/names.
                }

                // For now, let's assume attribute_ids are already existing attribute IDs.
                // If new attributes/properties can be created on the fly, the logic needs to be more complex.

                if (attribute_ids && Array.isArray(attribute_ids)) {
                    const validAttrIds = attribute_ids.filter(Boolean);
                    if (validAttrIds.length > 0) {
                        // Fetch existing attributes to ensure they are valid
                        const existingAttributes = await db.select({ id: attributes.id })
                            .from(attributes)
                            .where(inArray(attributes.id, validAttrIds));
                        const existingAttributeIds = new Set(existingAttributes.map(attr => attr.id));

                        const attrInserts = validAttrIds
                            .filter(attrId => existingAttributeIds.has(attrId)) // Only insert if attribute exists
                            .map(attrId => ({ variantId: variantId, attributeId: attrId }));

                        await db.insert(productVariantAttributes).values(attrInserts).onConflictDoNothing();
                    }
                }
            }
        }

        if (images && Array.isArray(images) && images.length > 0) {
            const imgInserts = images.map(imgUrl => ({ productId: productId, imageUrl: imgUrl }));
            await db.insert(productImages).values(imgInserts);
        }

        await db.batch(productVariantInserts); // Execute all variant inserts

        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        
        // إرسال إشعار للمدير عبر تيليجرام عند رفع منتج جديد من قبل التاجر
        if (user.role === 'vendor') {
            const TELEGRAM_BOT_TOKEN = c.env.TELEGRAM_BOT_TOKEN;
            const TELEGRAM_CHAT_ID = c.env.TELEGRAM_CHAT_ID;
            if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
                const msg = `🏬 *منتج جديد بحاجة للموافقة*\n\nقام أحد التجار برفع منتج جديد وهو الآن في حالة (قيد الانتظار).\n\n📌 *اسم المنتج:* ${safeName}\n\nيرجى مراجعة لوحة الإدارة للموافقة عليه ونشره.`;
                c.executionCtx.waitUntil(
                    fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg, parse_mode: 'Markdown' })
                    }).catch(e => console.error('Telegram error:', e))
                );
            }
        }

        return c.json({ message: 'Product added successfully!', productId: productId }, 201);

    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث كمية المخزون لمتغير معين
router.put('/variants/:id/stock', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);

    const variantId = parseInt(c.req.param('id'));
    const { stock_quantity } = await c.req.json();

    const safeStock = parseInt(stock_quantity);
    if (isNaN(safeStock) || safeStock < 0) {
        return c.json({ message: 'الكمية في المخزون مطلوبة ويجب أن تكون رقماً صحيحاً (0 أو أكثر).' }, 400);
    }

    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(eq(productVariants.id, variantId)).limit(1);
            if (!existing || existing.vendorId !== user.id) {
                return c.json({ message: 'غير مصرح لك بتعديل هذا المخزون' }, 403);
            }
        }

        const result = await db.update(productVariants)
            .set({ stockQuantity: safeStock })
            .where(eq(productVariants.id, variantId))
            .returning({ productId: productVariants.productId });

        if (result.length === 0) {
            return c.json({ message: 'لم يتم العثور على المتغير.' }, 404);
        }

        const productId = result[0].productId;
        if (productId) {
            // التحقق من المخزون الإجمالي للمنتج وإخفائه/إظهاره تلقائياً باستخدام Drizzle SQL helper
            await db.run(sql`UPDATE products SET is_active = 0 WHERE is_active = 1 AND id = ${productId} AND (SELECT COALESCE(SUM(CAST(stock_quantity AS INTEGER)), 0) FROM product_variants WHERE product_id = ${productId}) <= 0`);
            await db.run(sql`UPDATE products SET is_active = 1 WHERE is_active = 0 AND id = ${productId} AND (SELECT COALESCE(SUM(CAST(stock_quantity AS INTEGER)), 0) FROM product_variants WHERE product_id = ${productId}) > 0`);
            
            c.executionCtx.waitUntil(purgeProductCache(c, productId));
            c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        }

        return c.json({ message: 'تم تحديث الكمية في المخزون بنجاح!', variant: { id: variantId, stock_quantity: safeStock } });

    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث أسعار متغير معين
router.put('/variants/:id/price', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);

    const variantId = parseInt(c.req.param('id'));
    const { selling_price, sale_price, cost_price } = await c.req.json();

    const safeSellingPrice = parseFloat(selling_price);
    if (isNaN(safeSellingPrice) || safeSellingPrice < 0) {
        return c.json({ message: 'سعر البيع مطلوب ويجب أن يكون رقماً صالحاً.' }, 400);
    }

    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(eq(productVariants.id, variantId)).limit(1);
            if (!existing || existing.vendorId !== user.id) {
                return c.json({ message: 'غير مصرح لك بتعديل هذا السعر' }, 403);
            }
        }

        const updateData = {
            sellingPrice: safeSellingPrice,
            salePrice: sale_price ? parseFloat(sale_price) : null
        };
        if (user.role !== 'vendor') updateData.costPrice = cost_price ? parseFloat(cost_price) : null;

        const result = await db.update(productVariants)
            .set(updateData)
            .where(eq(productVariants.id, variantId))
            .returning({ productId: productVariants.productId });

        if (result.length === 0) {
            return c.json({ message: 'لم يتم العثور على المتغير.' }, 404);
        }

        if (result[0].productId) {
            c.executionCtx.waitUntil(purgeProductCache(c, result[0].productId));
        }
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV

        return c.json({ message: 'تم تحديث الأسعار بنجاح!' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لجلب تنبيهات المخزون المنخفض
router.get('/inventory/low-stock', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const threshold = Number(c.req.query('threshold')) || 2; 
        const db = drizzle(c.env.DB);
        const results = await db.select({
            product_id: products.id,
            name: products.name,
            name_en: products.nameEn,
            name_ku: products.nameKu,
            variant_id: productVariants.id,
            stock_quantity: productVariants.stockQuantity,
            variant_details: sql`group_concat(${attributes.value}, ' - ')`
        }).from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
          .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
          .where(and(lte(productVariants.stockQuantity, threshold), isNull(products.vendorId)))
          .groupBy(productVariants.id)
          .orderBy(asc(productVariants.stockQuantity))
          .limit(100);
          
        return c.json(results);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث حالة مجموعة من المنتجات (Bulk Status Update)
router.put('/bulk/status', authenticateToken, requireRole('admin'), async (c) => {
    const { ids, is_active } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0 || is_active === undefined) {
        return c.json({ message: 'No product IDs or status provided.' }, 400);
    }
    
    const db = drizzle(c.env.DB);
    try {
        const chunkSize = 90; // الحد الأقصى لمتغيرات D1 هو 100
        for (let i = 0; i < ids.length; i += chunkSize) {
            const chunkIds = ids.slice(i, i + chunkSize);
            await db.update(products)
                .set({ isActive: is_active ? 1 : 0 })
                .where(inArray(products.id, chunkIds));
        }
        
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: `تم تحديث حالة المنتجات بنجاح.` });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لإضافة مجموعة من المنتجات إلى تصنيف معين (Bulk Add to Collection)
router.put('/bulk/collections', authenticateToken, requireRole('admin'), async (c) => {
    const { ids, collectionName } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0 || !collectionName) {
        return c.json({ message: 'No product IDs or collection name provided.' }, 400);
    }
    try {
        const db = drizzle(c.env.DB);
        const [colRes] = await db.select({ id: collectionsTable.id }).from(collectionsTable).where(eq(collectionsTable.name, collectionName)).limit(1);
        if (!colRes) return c.json({ message: 'Collection not found' }, 404);
        const collectionId = colRes.id;

        if (ids.length > 0) {
            const chunkSize = 50;
            for (let i = 0; i < ids.length; i += chunkSize) {
                const chunkIds = ids.slice(i, i + chunkSize);
                const inserts = chunkIds.map(id => ({ productId: id, collectionId: collectionId }));
                await db.insert(productCollections).values(inserts).onConflictDoNothing();
            }
        }

        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: `Successfully added products to collection: ${collectionName}` });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث المخزن لمجموعة من المنتجات (Bulk Update Warehouse)
router.put('/bulk/warehouse', authenticateToken, requireRole('admin'), async (c) => {
    const { ids, warehouse } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return c.json({ message: 'No product IDs provided.' }, 400);
    }
    try {
        const db = drizzle(c.env.DB);

        // Fetch all product settings in one query
        const existingProducts = await db.select({ id: products.id, settings: products.settings })
            .from(products)
            .where(inArray(products.id, ids));

        const updates = existingProducts.map(product => {
            let settingsObj = {};
            try { settingsObj = typeof product.settings === 'string' ? JSON.parse(product.settings) : (product.settings || {}); } catch(e) {}
            settingsObj.warehouse = warehouse ? escapeHTML(String(warehouse).substring(0, 100)) : '';
            
            return db.update(products)
                .set({ settings: JSON.stringify(settingsObj) })
                .where(eq(products.id, product.id));
        });

        // Execute all updates in a single batch
        if (updates.length > 0) {
            await db.batch(updates);
        }
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم تحديث المخزن للمنتجات المحددة بنجاح.' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتطبيق أو إزالة تخفيض شامل (Sales) على قسم أو تصنيف بالكامل
router.put('/bulk/discount', authenticateToken, requireRole('admin'), async (c) => {
    const { target_type, target_name, discount_percentage, action } = await c.req.json();
    
    if (!target_type || !target_name || !action) {
        return c.json({ message: 'بيانات غير مكتملة' }, 400);
    }
    
    try {
        const db = drizzle(c.env.DB);
        let productIdsToUpdate = [];

        if (target_type === 'collection') {
            const [colRes] = await db.select({ id: collectionsTable.id }).from(collectionsTable).where(eq(collectionsTable.name, target_name)).limit(1);
            if (!colRes) return c.json({ message: 'التصنيف غير موجود' }, 404);
            
            const pcRows = await db.select({ productId: productCollections.productId }).from(productCollections).where(eq(productCollections.collectionId, colRes.id));
            productIdsToUpdate = pcRows.map(r => r.productId);
        } else if (target_type === 'category') {
            // Optimize category filtering to happen in SQL if possible, or fetch only relevant products
            // D1 (SQLite) has limited JSON functions, so a direct JSON_EXTRACT might not be performant or available.
            // A simpler approach for D1 is to search for the category name within the category string.
            // This assumes category is stored as a simple string or a JSON string that can be LIKE-matched.
            const categoryProds = await db.select({ id: products.id })
                .from(products)
                .where(like(products.category, `%${target_name}%`)); // Assuming category is stored as a string that can be LIKE-matched
            productIdsToUpdate = categoryProds.map(p => p.id);
        }

        if (productIdsToUpdate.length === 0) {
            return c.json({ message: 'لا توجد منتجات مطابقة لهذا الهدف' }, 404);
        }

        const chunkSize = 50;
        for (let i = 0; i < productIdsToUpdate.length; i += chunkSize) {
            const chunkIds = productIdsToUpdate.slice(i, i + chunkSize);
            if (action === 'apply') {
                const percentage = parseFloat(discount_percentage);
                if (isNaN(percentage) || percentage <= 0 || percentage >= 100) return c.json({ message: 'نسبة خصم غير صالحة' }, 400);
                await db.update(productVariants).set({ salePrice: sql`CAST(ROUND(selling_price - (selling_price * ${percentage} / 100.0)) AS REAL)` }).where(inArray(productVariants.productId, chunkIds));
            } else if (action === 'remove') {
                await db.update(productVariants).set({ salePrice: null }).where(inArray(productVariants.productId, chunkIds));
            }
        }

        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: action === 'apply' ? `تم تطبيق خصم ${discount_percentage}% بنجاح` : 'تم إزالة التخفيضات بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في الخادم (خصم شامل):", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لحذف مجموعة من المنتجات (Bulk Delete)
router.delete('/bulk', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') {
        return c.json({ message: 'Forbidden' }, 403);
    }

    const { ids } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return c.json({ message: 'No product IDs provided.' }, 400);
    }
    
    const db = drizzle(c.env.DB);
    try {
        let targetIds = ids;
        if (user.role === 'vendor') {
            const vendorProducts = await db.select({ id: products.id }).from(products).where(and(inArray(products.id, ids), eq(products.vendorId, user.id)));
            targetIds = vendorProducts.map(p => p.id);
            if (targetIds.length === 0) return c.json({ message: 'لا تملك صلاحية لحذف هذه المنتجات.' }, 403);
        }

        const chunkSize = 90;
        for (let i = 0; i < targetIds.length; i += chunkSize) {
            const chunkIds = targetIds.slice(i, i + chunkSize);
            await db.update(products)
                .set({ isDeleted: 1 })
                .where(inArray(products.id, chunkIds));
        }
        
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: `تم نقل المنتجات المحددة إلى سلة المحذوفات.` });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لاستعادة مجموعة منتجات من سلة المحذوفات (Bulk Restore)
router.put('/bulk/restore-trash', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') {
        return c.json({ message: 'Forbidden' }, 403);
    }

    const { ids } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return c.json({ message: 'No product IDs provided.' }, 400);
    }
    
    const db = drizzle(c.env.DB);
    try {
        let targetIds = ids;
        if (user.role === 'vendor') {
            const vendorProducts = await db.select({ id: products.id }).from(products).where(and(inArray(products.id, ids), eq(products.vendorId, user.id)));
            targetIds = vendorProducts.map(p => p.id);
            if (targetIds.length === 0) return c.json({ message: 'لا تملك صلاحية لاستعادة هذه المنتجات.' }, 403);
        }

        const chunkSize = 90;
        for (let i = 0; i < targetIds.length; i += chunkSize) {
            const chunkIds = targetIds.slice(i, i + chunkSize);
            await db.update(products)
                .set({ isDeleted: 0 })
                .where(inArray(products.id, chunkIds));
        }
        
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: 'تم استعادة المنتجات المحددة بنجاح.' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API للحذف النهائي لمجموعة منتجات (Bulk Hard Delete)
router.delete('/bulk/force', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') {
        return c.json({ message: 'Forbidden' }, 403);
    }

    const { ids } = await c.req.json();
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return c.json({ message: 'No product IDs provided.' }, 400);
    }
    
    const db = drizzle(c.env.DB);
    try {
        let targetIds = ids;
        if (user.role === 'vendor') {
            const vendorProducts = await db.select({ id: products.id }).from(products).where(and(inArray(products.id, ids), eq(products.vendorId, user.id)));
            targetIds = vendorProducts.map(p => p.id);
            if (targetIds.length === 0) return c.json({ message: 'لا تملك صلاحية لحذف هذه المنتجات.' }, 403);
        }

        const chunkSize = 90;
        for (let i = 0; i < targetIds.length; i += chunkSize) {
            const chunkIds = targetIds.slice(i, i + chunkSize);
            
            // --- تنظيف التخزين السحابي (R2 Bucket) للصور قبل حذف البيانات ---
            if (c.env.BUCKET) {
                const [prods, imgs, vars] = await Promise.all([
                    db.select({ imageUrl: products.imageUrl }).from(products).where(inArray(products.id, chunkIds)),
                    db.select({ imageUrl: productImages.imageUrl }).from(productImages).where(inArray(productImages.productId, chunkIds)),
                    db.select({ imageUrl: productVariants.imageUrl }).from(productVariants).where(inArray(productVariants.productId, chunkIds))
                ]);
                
                const allUrls = [...prods.map(p=>p.imageUrl), ...imgs.map(img=>img.imageUrl), ...vars.map(v=>v.imageUrl)].filter(Boolean);
                const keysToDelete = allUrls.filter(url => url.startsWith('/uploads/')).map(url => url.replace('/uploads/', ''));
                    
                if (keysToDelete.length > 0) {
                    c.executionCtx.waitUntil(Promise.all(keysToDelete.map(key => c.env.BUCKET.delete(key).catch(()=>{}))));
                }
            }
            // -------------------------------------------------------------
            
            // حذف المنتجات من القاعدة (تلقائياً بفضل ON DELETE CASCADE سيتم تنظيف المتغيرات والصور والسمات)
            await db.delete(products).where(inArray(products.id, chunkIds));
        }
        
        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: `تم حذف المنتجات المحددة نهائياً.` });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لجلب مجموعة منتجات محددة بطلب واحد (Batch Fetching)
router.post('/batch', async (c) => {
    try {
        const { ids } = await c.req.json();
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return c.json([]);
        }

        const db = drizzle(c.env.DB);
        
        // 1. جلب المنتجات مع التصنيفات المرتبطة (Collections) في استعلام واحد مجمع (Batching)
        const productsList = await db.select({
            id: products.id,
            name: products.name,
            name_en: products.nameEn,
            name_ku: products.nameKu,
            image_url: products.imageUrl,
            slug: products.slug,
            category: products.category,
            brand: products.brand,
            settings: products.settings,
            collections: sql`(SELECT json_group_array(c.name) FROM product_collections pc JOIN collections c ON pc.collection_id = c.id WHERE pc.product_id = ${products.id})`
        }).from(products).where(inArray(products.id, ids));

        if (productsList.length === 0) return c.json([]);

        const foundIds = productsList.map(p => p.id);

        // 2. جلب المتغيرات مع السمات بطلب واحد
        const variantsList = await db.select({
            id: productVariants.id,
            product_id: productVariants.productId,
            sku: productVariants.sku,
            selling_price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            image_url: productVariants.imageUrl,
            is_default: productVariants.isDefault,
            attributes_json: sql`json_group_array(json_object('id', ${attributes.id}, 'property_id', ${attributes.propertyId}, 'value', ${attributes.value}, 'value_en', ${attributes.valueEn}, 'value_ku', ${attributes.valueKu}, 'display_value', ${attributes.displayValue}, 'property_name', ${properties.name}, 'property_name_en', ${properties.nameEn}, 'property_name_ku', ${properties.nameKu}, 'property_type', ${properties.type}))`
        })
        .from(productVariants)
        .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
        .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
        .leftJoin(properties, eq(attributes.propertyId, properties.id))
        .where(inArray(productVariants.productId, foundIds))
        .groupBy(productVariants.id);

        const processedVariants = variantsList.map(variant => {
            let attrs = [];
            try {
                const parsedAttrs = typeof variant.attributes_json === 'string' ? JSON.parse(variant.attributes_json) : variant.attributes_json;
                attrs = Array.isArray(parsedAttrs) ? parsedAttrs.filter(a => a.id !== null) : [];
            } catch (e) {}
            return { ...variant, attributes: attrs };
        });

        const finalProducts = productsList.map(product => {
            try { product.settings = typeof product.settings === 'string' ? JSON.parse(product.settings) : product.settings; } catch(e){}
            try { product.category = typeof product.category === 'string' && (product.category.startsWith('[') || product.category.startsWith('{')) ? JSON.parse(product.category) : product.category; } catch(e){}
            try { product.collections = typeof product.collections === 'string' ? JSON.parse(product.collections) : product.collections; } catch(e){}
            
            return {
                ...product,
                variants: processedVariants.filter(v => v.product_id === product.id)
            };
        });

        return c.json(finalProducts);
    } catch (error) {
        console.error('Batch fetch error:', error.message);
        return c.json({ error: 'Failed to fetch batch products' }, 500);
    }
});

// API لتوثيق شحنة جديدة (شراء / توريد) وتحديث المخزون
router.post('/shipments', authenticateToken, requireRole('admin'), async (c) => {
    const { trackingCode, items } = await c.req.json();
    if (!trackingCode || !items || items.length === 0) {
        return c.json({ message: 'بيانات الشحنة غير مكتملة' }, 400);
    }

    try {
        const db = drizzle(c.env.DB);
        // 1. إنشاء الجداول تلقائياً إذا لم تكن موجودة (Auto-Migration)
        await db.run(sql`
            CREATE TABLE IF NOT EXISTS shipments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tracking_code TEXT UNIQUE NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await db.run(sql`
            CREATE TABLE IF NOT EXISTS shipment_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                shipment_id INTEGER NOT NULL,
                variant_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL,
                cost_price REAL NOT NULL,
                selling_price REAL NOT NULL,
                sold_quantity INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (shipment_id) REFERENCES shipments(id)
            )
        `);

        try { await db.run(sql`ALTER TABLE shipment_items ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP`); } catch(e) {}

        // تحديث جدول المصروفات القديم ليقبل رمز التتبع
        try { await db.run(sql`ALTER TABLE expenses ADD COLUMN tracking_code TEXT`); } catch(e) {}

        // 2. التحقق مما إذا كان رمز التتبع موجوداً مسبقاً لإضافة الدفعة إليه أو إنشاء سجل جديد
        let shipmentId;
        const [existingShipment] = await db.select({ id: shipments.id }).from(shipments).where(eq(shipments.trackingCode, trackingCode)).limit(1);
        
        if (existingShipment) {
            // إذا وجدنا الرمز، نستخدم نفس المعرف لإضافة المنتجات الجديدة كدفعة إضافية
            shipmentId = existingShipment.id;
        } else {
            // إذا كان الرمز جديداً، نقوم بإنشائه
            const [shipmentRes] = await db.insert(shipments).values({ trackingCode: trackingCode }).returning({ id: shipments.id });
            shipmentId = shipmentRes.id;
        }

        // 3. تحديث كل منتج وتسجيل تفاصيل الشحنة
        const productIdsToUpdate = new Set();

        for (const item of items) {
            const { variantId, qty, cost, price } = item;
            
            // أ. تسجيل العنصر في جدول تفاصيل الشحنات للاحتفاظ به للتقارير
            await db.insert(shipmentItems).values({
                shipmentId: shipmentId,
                variantId: variantId,
                quantity: qty,
                costPrice: cost,
                sellingPrice: price
            });

            // ب. تحديث المخزون الكلي للمتغير وتحديث أسعار التكلفة والبيع الجديدة
            await db.update(productVariants).set({
                stockQuantity: sql`${productVariants.stockQuantity} + ${qty}`,
                costPrice: cost,
                sellingPrice: price
            }).where(eq(productVariants.id, variantId));

            const [variantInfo] = await db.select({ productId: productVariants.productId }).from(productVariants).where(eq(productVariants.id, variantId)).limit(1);
            if (variantInfo) productIdsToUpdate.add(variantInfo.productId);
        }

        // 5. مسح الكاش
        c.executionCtx.waitUntil(purgeProductCache(c));

        return c.json({ message: 'تم حفظ الشحنة وتحديث المخزون بنجاح', shipmentId });
    } catch (error) {
        console.error("💥 خطأ في حفظ الشحنة:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لحذف شحنة بضاعة (سجل الشحنة)
router.delete('/shipments/:id', authenticateToken, requireRole('admin'), async (c) => {
    const id = c.req.param('id');
    try {
        const db = drizzle(c.env.DB);
        await db.delete(shipmentItems).where(eq(shipmentItems.shipmentId, parseInt(id)));
        await db.delete(shipments).where(eq(shipments.id, parseInt(id)));
        return c.json({ message: 'تم حذف الشحنة بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في حذف الشحنة:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// مسار جديد: تعديل كمية أو سعر دفعة معينة في الشحنة وتصحيح المخزون تلقائياً
router.put('/shipment-items/:id', authenticateToken, requireRole('admin'), async (c) => {
    const id = c.req.param('id');
    const { quantity, cost_price, selling_price } = await c.req.json();
    try {
        const db = drizzle(c.env.DB);
        const [item] = await db.select({ variantId: shipmentItems.variantId, quantity: shipmentItems.quantity }).from(shipmentItems).where(eq(shipmentItems.id, parseInt(id))).limit(1);
        if (!item) return c.json({ error: 'لم يتم العثور على الدفعة' }, 404);

        // حساب الفرق لتعديل المخزون الكلي
        const diff = Number(quantity) - item.quantity;
        
        // تحديث سجل الشحنة
        await db.update(shipmentItems).set({ quantity: Number(quantity), costPrice: cost_price, sellingPrice: selling_price }).where(eq(shipmentItems.id, parseInt(id)));

        // تصحيح المخزون في المتغيرات
        await db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} + ${diff}` }).where(eq(productVariants.id, item.variantId));

        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: 'تم تحديث الدفعة وتصحيح المخزون بنجاح' });
    } catch (e) { return c.json({ error: e.message }, 500); }
});

// مسار جديد: حذف دفعة من الشحنة وخصم كميتها من المخزون الحالي
router.delete('/shipment-items/:id', authenticateToken, requireRole('admin'), async (c) => {
    const id = c.req.param('id');
    try {
        const db = drizzle(c.env.DB);
        const [item] = await db.select({ variantId: shipmentItems.variantId, quantity: shipmentItems.quantity }).from(shipmentItems).where(eq(shipmentItems.id, parseInt(id))).limit(1);
        if (!item) return c.json({ error: 'الدفعة غير موجودة' }, 404);

        // حذف من الشحنة
        await db.delete(shipmentItems).where(eq(shipmentItems.id, parseInt(id)));

        // خصم الكمية التي حذفت من المخزون الحالي
        await db.update(productVariants).set({ stockQuantity: sql`${productVariants.stockQuantity} - ${item.quantity}` }).where(eq(productVariants.id, item.variantId));

        c.executionCtx.waitUntil(purgeProductCache(c));
        return c.json({ message: 'تم حذف الدفعة وتصحيح المخزون' });
    } catch (e) { return c.json({ error: e.message }, 500); }
});

// API لجلب جميع المنتجات للإدارة (المخزون)
router.get('/admin/all', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const isTrash = c.req.query('trash') === 'true' ? 1 : 0;
        const db = drizzle(c.env.DB);
        
        // إضافة أعمدة جدول المستخدمين تلقائياً لتفادي أخطاء 500 في D1
        try {
            await db.run(sql`ALTER TABLE users ADD COLUMN phone TEXT`);
            await db.run(sql`ALTER TABLE users ADD COLUMN page_name TEXT`);
        } catch(e) {}

        const productsList = await db.select({
            id: products.id,
            name: products.name,
            name_en: products.nameEn,
            name_ku: products.nameKu,
            image_url: products.imageUrl,
            settings: products.settings,
            is_active: products.isActive,
            category: products.category,
            slug: products.slug,
            vendor_id: products.vendorId,
            vendor_page_name: users.pageName
        })
        .from(products)
        .leftJoin(users, eq(products.vendorId, users.id))
        .where(eq(products.isDeleted, isTrash))
        .orderBy(desc(products.createdAt));

        const productIds = productsList.map(p => p.id);
        let variants = [];

        if (productIds.length > 0) {
            variants = await db.select({
                id: productVariants.id,
                product_id: productVariants.productId,
                sku: productVariants.sku,
                selling_price: productVariants.sellingPrice,
                sale_price: productVariants.salePrice,
                stock_quantity: productVariants.stockQuantity,
                cost_price: productVariants.costPrice,
                image_url: productVariants.imageUrl,
                attributes_json: sql`json_group_array(json_object('id', ${attributes.id}, 'property_id', ${attributes.propertyId}, 'value', ${attributes.value}, 'value_en', ${attributes.valueEn}, 'value_ku', ${attributes.valueKu}, 'display_value', ${attributes.displayValue}, 'property_name', ${properties.name}, 'property_name_en', ${properties.nameEn}, 'property_name_ku', ${properties.nameKu}, 'property_type', ${properties.type}))`
            })
            .from(productVariants)
            .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
            .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
            .leftJoin(properties, eq(attributes.propertyId, properties.id))
            .where(inArray(productVariants.productId, productIds))
            .groupBy(productVariants.id);
        }

        const processedVariants = variants.map(variant => {
            let attributes = [];
            try {
                const parsedAttrs = typeof variant.attributes_json === 'string' ? JSON.parse(variant.attributes_json) : variant.attributes_json;
                attributes = Array.isArray(parsedAttrs) ? parsedAttrs.filter(a => a.id !== null) : [];
            } catch (e) {}
            return { ...variant, attributes };
        });

        const productsWithVariants = productsList.map(product => {
            try {
                product.settings = typeof product.settings === 'string' ? JSON.parse(product.settings) : product.settings;
            } catch (e) {}
            
            return {
                ...product,
                variants: processedVariants.filter(v => v.product_id === product.id)
            };
        });

        return c.json({ products: productsWithVariants });

    } catch (error) {
        console.error("💥 خطأ في الخادم (المخزون):", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لجلب بيانات مبسطة للمنتجات (SKU, الكمية, إلخ) لخدمات أخرى
router.get('/simple-feed', async (c) => {
    const cache = caches.default;
    const cacheKey = new Request(c.req.url);
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const db = drizzle(c.env.DB);
        // 1. جلب جميع المنتجات النشطة
        const productsData = await db.select({
            id: products.id, name: products.name, name_en: products.nameEn, name_ku: products.nameKu, description: products.description, description_en: products.descriptionEn, description_ku: products.descriptionKu, image_url: products.imageUrl
        }).from(products).where(and(eq(products.isActive, 1), eq(products.isDeleted, 0))).limit(1000);

        if (!productsData || productsData.length === 0) {
            return c.json([]);
        }

        const productIds = productsData.map(p => p.id);

        // 2. جلب جميع المتغيرات والسمات المرتبطة بها دفعة واحدة
        const variantsWithAttrs = await db.select({
            product_id: productVariants.productId,
            sku: productVariants.sku,
            stock_quantity: productVariants.stockQuantity,
            property_name: properties.name,
            attribute_value: attributes.value,
            attribute_display_value: attributes.displayValue
        }).from(productVariants)
          .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
          .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
          .leftJoin(properties, eq(attributes.propertyId, properties.id))
          .where(inArray(productVariants.productId, productIds));

        // 3. تجميع البيانات في الهيكل المطلوب
        const productMap = new Map();

        productsData.forEach(p => {
            productMap.set(p.id, {
                id: p.id,
                name: p.name,
                main_image: p.image_url,
                short_description: p.description ? p.description.replace(/<[^>]*>?/gm, '').substring(0, 150) : '',
                variants: {} // استخدام كائن لتجميع السمات لكل SKU مؤقتاً
            });
        });

        variantsWithAttrs.forEach(row => {
            const product = productMap.get(row.product_id);
            if (product && row.sku) {
                if (!product.variants[row.sku]) {
                    product.variants[row.sku] = { sku: row.sku, quantity: row.stock_quantity };
                }
                if (row.property_name === 'العمر' || row.property_name === 'المقاس') {
                    product.variants[row.sku].age = row.attribute_value;
                } else if (row.property_name === 'اللون') {
                    product.variants[row.sku].color = row.attribute_value;
                    product.variants[row.sku].color_hex = row.attribute_display_value;
                }
            }
        });

        const finalFeed = Array.from(productMap.values()).map(p => ({ ...p, variants: Object.values(p.variants) }));
        const response = c.json(finalFeed);
        response.headers.set('Cache-Control', 'public, max-age=1800'); // حفظ في الكاش لمدة نصف ساعة
        c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لجلب إحصائيات المبيعات والأرباح لمنتج محدد
router.get('/:id/stats', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);
    
    const productId = parseInt(c.req.param('id'));
    try {
        const db = drizzle(c.env.DB);
        
        if (user.role === 'vendor') {
            const [productCheck] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.vendorId, user.id))).limit(1);
            if (!productCheck) return c.json({ message: 'Forbidden' }, 403);
        }
        
        const [stats] = await db.select({
            total_sold: sql`SUM(${orderItems.quantity})`,
            total_revenue: sql`SUM(${orderItems.quantity} * ${orderItems.price})`,
            total_profit: sql`SUM(${orderItems.quantity} * (${orderItems.price} - COALESCE(${orderItems.costPrice}, ${productVariants.costPrice}, 0)))`
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .where(
            and(
                eq(productVariants.productId, productId),
                ne(orders.status, 'تم رفض الطلب'),
                ne(orders.status, 'ملغي')
            )
        );
        
        return c.json({
            total_sold: stats?.total_sold || 0,
            total_revenue: stats?.total_revenue || 0,
            total_profit: user.role === 'vendor' ? 0 : (stats?.total_profit || 0)
        });
    } catch (e) {
        console.error("💥 خطأ في الخادم:", e.message);
        return c.json({ error: 'فشل جلب الإحصائيات' }, 500);
    }
});

// API لجلب تفاصيل منتج واحد محدد مع متغيراته
router.get('/:id', async (c) => {
    const idOrSlug = c.req.param('id');
    const cache = caches.default;
    const cacheKey = c.req.url;
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const db = drizzle(c.env.DB);
        
        // إضافة أعمدة جدول المستخدمين تلقائياً لتفادي أخطاء 500
        try {
            await db.run(sql`ALTER TABLE users ADD COLUMN phone TEXT`);
            await db.run(sql`ALTER TABLE users ADD COLUMN page_name TEXT`);
        } catch(e) {}

        let product;
                
                // 👈 إضافة هذه المصفوفة لتوحيد أسماء الحقول (Mapping) ليفهمها الفرونت إند
                const productSelectFields = {
                    id: products.id,
                    name: products.name,
                    name_en: products.nameEn,
                    name_ku: products.nameKu,
                    description: products.description,
                    description_en: products.descriptionEn,
                    description_ku: products.descriptionKu,
                    image_url: products.imageUrl,
                    category: products.category,
                    sub_category: products.subCategory,
                    brand: products.brand,
                    settings: products.settings,
                    is_active: products.isActive,
                    is_deleted: products.isDeleted,
                    product_link: products.productLink,
                    slug: products.slug,
                    seo_title: products.seoTitle,
                    seo_title_en: products.seoTitleEn,
                    seo_title_ku: products.seoTitleKu,
                    seo_description: products.seoDescription,
                    seo_description_en: products.seoDescriptionEn,
                    seo_description_ku: products.seoDescriptionKu,
                    sort_order: products.sortOrder,
                    sales_count: products.salesCount,
                    created_at: products.createdAt,
                    vendor_page_name: users.pageName
                };

        if (/^\d+$/.test(idOrSlug)) {
                    const [p] = await db.select(productSelectFields)
                        .from(products)
                        .leftJoin(users, eq(products.vendorId, users.id))
                        .where(eq(products.id, parseInt(idOrSlug)))
                        .limit(1);
            product = p;
        } 
        if (!product) {
                    const [p] = await db.select(productSelectFields)
                        .from(products)
                        .leftJoin(users, eq(products.vendorId, users.id))
                        .where(eq(products.slug, idOrSlug))
                        .limit(1);
            product = p;
        }
        if (!product) return c.json({ message: 'Product not found.' }, 404);

        const productId = product.id;
        
        const collectionsRes = await db.select({ name: collectionsTable.name })
            .from(collectionsTable)
            .innerJoin(productCollections, eq(collectionsTable.id, productCollections.collectionId))
            .where(eq(productCollections.productId, productId));
        
        product.collections = collectionsRes.map(r => r.name);

        try { product.settings = typeof product.settings === 'string' ? JSON.parse(product.settings) : product.settings; } catch (e) {}

        const variantsResult = await db.select({
            id: productVariants.id,
            product_id: productVariants.productId,
            sku: productVariants.sku,
            selling_price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            image_url: productVariants.imageUrl,
            is_default: productVariants.isDefault,
            attributes_json: sql`json_group_array(json_object('id', ${attributes.id}, 'property_id', ${attributes.propertyId}, 'value', ${attributes.value}, 'value_en', ${attributes.valueEn}, 'value_ku', ${attributes.valueKu}, 'display_value', ${attributes.displayValue}, 'property_name', ${properties.name}, 'property_name_en', ${properties.nameEn}, 'property_name_ku', ${properties.nameKu}, 'property_type', ${properties.type}))`
        }).from(productVariants)
          .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
          .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
          .leftJoin(properties, eq(attributes.propertyId, properties.id))
          .where(eq(productVariants.productId, productId))
          .groupBy(productVariants.id);
        
        const variants = variantsResult.map(variant => {
            const parsedAttrs = variant.attributes_json ? JSON.parse(variant.attributes_json) : [];
            return {
                ...variant,
                attributes: Array.isArray(parsedAttrs) ? parsedAttrs.filter(a => a.id !== null) : []
            };
        });

        const imagesResult = await db.select({ image_url: productImages.imageUrl }).from(productImages).where(eq(productImages.productId, productId));
        const images = imagesResult.map(row => row.image_url);

        const relatedProducts = await db.select({
            id: products.id, name: products.name, image_url: products.imageUrl, category: products.category, brand: products.brand
        }).from(products).where(and(or(eq(products.category, product.category), eq(products.brand, product.brand)), ne(products.id, productId))).limit(4);

        const productWithVariants = { ...product, variants: variants, images: images, related_products: relatedProducts };
        const response = c.json(productWithVariants);
        response.headers.set('Cache-Control', 'public, max-age=300');
        c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));

        return response;
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتثبيت/تمييز المنتج ليعرض في المقدمة (Pin to Top)
router.put('/:id/pin', authenticateToken, requireRole('admin'), async (c) => {
    const productId = parseInt(c.req.param('id'));
    const { is_pinned } = await c.req.json();
    const db = drizzle(c.env.DB);
    try {
        const [product] = await db.select({ settings: products.settings }).from(products).where(eq(products.id, productId));
        if (!product) return c.json({ message: 'Product not found.' }, 404);
        
        let settingsObj = {};
        try { settingsObj = typeof product.settings === 'string' ? JSON.parse(product.settings) : (product.settings || {}); } catch(e) {}
        
        settingsObj.is_pinned = is_pinned;
        
        await db.update(products).set({ settings: JSON.stringify(settingsObj) }).where(eq(products.id, productId));
        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        
        return c.json({ message: is_pinned ? 'تم تثبيت المنتج في المقدمة' : 'تم إلغاء التثبيت' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم.' }, 500);
    }
});

// API لتحديث منتج موجود مع متغيراته
router.put('/:id', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') {
        return c.json({ message: 'غير مصرح لك للقيام بهذه العملية' }, 403);
    }
    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(products).where(eq(products.id, productId)).limit(1);
            if (!existing || existing.vendorId !== user.id) return c.json({ message: 'غير مصرح لك بتعديل هذا المنتج' }, 403);
        }

        const { name, name_en, name_ku, description, description_en, description_ku, image_url, category, sub_category, brand, collections, settings, is_active, variants, images, slug, seo_title, seo_title_en, seo_title_ku, seo_description, seo_description_en, seo_description_ku } = await c.req.json();
        if (!name || !category) return c.json({ message: 'الرجاء إدخال اسم المنتج والفئة.' }, 400);

        const settingsJson = settings ? JSON.stringify(settings) : JSON.stringify({ show_price: true, free_shipping: false, allow_reviews: true });
        const categoryJson = Array.isArray(category) ? JSON.stringify(category) : category;

        // 🛡️ حماية XSS: تعقيم المدخلات وتحديد أطوالها
        const safeName = escapeHTML(String(name).substring(0, 200));
        const safeNameEn = name_en ? escapeHTML(String(name_en).substring(0, 200)) : null;
        const safeNameKu = name_ku ? escapeHTML(String(name_ku).substring(0, 200)) : null;
        const safeDesc = description ? escapeHTML(String(description).substring(0, 5000)) : null;
        const safeDescEn = description_en ? escapeHTML(String(description_en).substring(0, 5000)) : null;
        const safeDescKu = description_ku ? escapeHTML(String(description_ku).substring(0, 5000)) : null;
        const safeSubCat = sub_category ? escapeHTML(String(sub_category).substring(0, 100)) : null;
        const safeBrand = brand ? escapeHTML(String(brand).substring(0, 100)) : null;
        const safeSeoTitle = seo_title ? escapeHTML(String(seo_title).substring(0, 200)) : null;
        const safeSeoTitleEn = seo_title_en ? escapeHTML(String(seo_title_en).substring(0, 200)) : null;
        const safeSeoTitleKu = seo_title_ku ? escapeHTML(String(seo_title_ku).substring(0, 200)) : null;
        const safeSeoDesc = seo_description ? escapeHTML(String(seo_description).substring(0, 500)) : null;
        const safeSeoDescEn = seo_description_en ? escapeHTML(String(seo_description_en).substring(0, 500)) : null;
        const safeSeoDescKu = seo_description_ku ? escapeHTML(String(seo_description_ku).substring(0, 500)) : null;
        const productSlug = slug && slug.trim() ? escapeHTML(slug.trim().replace(/\s+/g, '-').substring(0, 200)) : safeName.trim().replace(/\s+/g, '-') + '-' + productId;

        const [productUpdateResult] = await db.update(products).set({
            name: safeName,
            nameEn: safeNameEn,
            nameKu: safeNameKu,
            description: safeDesc,
            descriptionEn: safeDescEn,
            descriptionKu: safeDescKu,
            imageUrl: image_url,
            category: categoryJson,
            subCategory: safeSubCat,
            brand: safeBrand,
            settings: settingsJson,
            isActive: (user.role === 'vendor') ? 0 : (is_active === false || is_active === 0 || is_active === '0' ? 0 : 1),
            slug: productSlug,
            seoTitle: safeSeoTitle,
            seoTitleEn: safeSeoTitleEn,
            seoTitleKu: safeSeoTitleKu,
            seoDescription: safeSeoDesc,
            seoDescriptionEn: safeSeoDescEn,
            seoDescriptionKu: safeSeoDescKu
        }).where(eq(products.id, productId)).returning({ id: products.id });

        await db.delete(productCollections).where(eq(productCollections.productId, productId));
        if (collections && Array.isArray(collections)) {
            for (const colName of collections) {
                const [colRes] = await db.select({ id: collectionsTable.id }).from(collectionsTable).where(eq(collectionsTable.name, colName)).limit(1);
                if (colRes) {
                    await db.insert(productCollections).values({ productId: productId, collectionId: colRes.id }).onConflictDoNothing();
                }
            }
        }

        if (!productUpdateResult) return c.json({ message: 'Product not found.' }, 404);

        if (variants && variants.length > 0) {
            const existingVariantsResult = await db.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, productId));
            const existingVariants = existingVariantsResult.map(v => v.id);
            const incomingVariantIds = [];
            for (const variant of variants) {
                if (!variant.sku || variant.selling_price == null || variant.stock_quantity == null) return c.json({ message: 'حقول مطلوبة' }, 400);
                const { id: variantId, sku, cost_price, selling_price, sale_price, stock_quantity, attribute_ids, image_url, is_default } = variant;
                let currentVariantId = variantId;

                const safeSku = escapeHTML(String(sku).substring(0, 100));
                const safeSellingPrice = Math.max(0, parseFloat(selling_price) || 0);
                const safeStockQuantity = Math.max(0, parseInt(stock_quantity) || 0);

                if (variantId) { 
                    incomingVariantIds.push(variantId);
                    const variantUpdateData = {
                        sku: safeSku,
                        sellingPrice: safeSellingPrice,
                        salePrice: sale_price ? parseFloat(sale_price) : null,
                        stockQuantity: safeStockQuantity,
                        imageUrl: image_url,
                        isDefault: is_default ? 1 : 0
                    };
                    if (user.role !== 'vendor') variantUpdateData.costPrice = cost_price ? parseFloat(cost_price) : null;

                    await db.update(productVariants).set(variantUpdateData).where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)));
                    
                    await db.delete(productVariantAttributes).where(eq(productVariantAttributes.variantId, variantId));
                    if (attribute_ids && Array.isArray(attribute_ids)) {
                        const validAttrIds = attribute_ids.filter(Boolean);
                        if (validAttrIds.length > 0) {
                            const attrInserts = validAttrIds.map(attrId => ({ variantId: variantId, attributeId: attrId }));
                            await db.insert(productVariantAttributes).values(attrInserts).onConflictDoNothing();
                        }
                    }
                } else { 
                    const newVariantData = {
                        productId: productId,
                        sku: safeSku,
                        sellingPrice: safeSellingPrice,
                        salePrice: sale_price ? parseFloat(sale_price) : null,
                        stockQuantity: safeStockQuantity,
                        imageUrl: image_url,
                        isDefault: is_default ? 1 : 0
                    };
                    if (user.role !== 'vendor') newVariantData.costPrice = cost_price ? parseFloat(cost_price) : null;

                    const [newVariantResult] = await db.insert(productVariants).values({
                        ...newVariantData
                    }).returning({ id: productVariants.id });
                    
                    currentVariantId = newVariantResult.id;
                    incomingVariantIds.push(currentVariantId);
                    if (attribute_ids && Array.isArray(attribute_ids)) {
                        const validAttrIds = attribute_ids.filter(Boolean);
                        if (validAttrIds.length > 0) {
                            const attrInserts = validAttrIds.map(attrId => ({ variantId: currentVariantId, attributeId: attrId }));
                            await db.insert(productVariantAttributes).values(attrInserts).onConflictDoNothing();
                        }
                    }
                }
            }
            const variantsToDelete = existingVariants.filter(id => !incomingVariantIds.includes(id));
            if (variantsToDelete.length > 0) {
                await db.delete(productVariants).where(inArray(productVariants.id, variantsToDelete));
            }
        } else {
             await db.delete(productVariants).where(eq(productVariants.productId, productId));
        }

        // تحديث حالة المنتج تلقائياً بناءً على المخزون المدخل
        await db.run(sql`UPDATE products SET is_active = 0 WHERE is_active = 1 AND id = ${productId} AND (SELECT COALESCE(SUM(CAST(stock_quantity AS INTEGER)), 0) FROM product_variants WHERE product_id = ${productId}) <= 0`);
        await db.run(sql`UPDATE products SET is_active = 1 WHERE is_active = 0 AND id = ${productId} AND (SELECT COALESCE(SUM(CAST(stock_quantity AS INTEGER)), 0) FROM product_variants WHERE product_id = ${productId}) > 0`);

        if (images && Array.isArray(images)) {
            await db.delete(productImages).where(eq(productImages.productId, productId));
            if (images.length > 0) {
                const imgInserts = images.map(imgUrl => ({ productId: productId, imageUrl: imgUrl }));
                await db.insert(productImages).values(imgInserts);
            }
        }

        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'Product updated successfully!', productId: productId });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لحذف منتج معين (مع جميع متغيراته)
router.delete('/:id', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);
    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(products).where(eq(products.id, productId)).limit(1);
            if (!existing || existing.vendorId !== user.id) {
                return c.json({ message: 'غير مصرح لك بحذف هذا المنتج' }, 403);
            }
        }

        const result = await db.update(products)
            .set({ isDeleted: 1 })
            .where(eq(products.id, productId))
            .returning({ id: products.id });
            
        if (result.length === 0) {
            return c.json({ message: 'Product not found.' }, 404);
        }
        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم حذف المنتج بنجاح!' }, 200);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لاستعادة منتج محذوف (من سلة المحذوفات)
router.put('/:id/restore-trash', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);

    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(products).where(eq(products.id, productId)).limit(1);
            if (!existing || existing.vendorId !== user.id) {
                return c.json({ message: 'غير مصرح لك باستعادة هذا المنتج' }, 403);
            }
        }

        const result = await db.update(products)
            .set({ isDeleted: 0 })
            .where(eq(products.id, productId))
            .returning({ id: products.id });
            
        if (result.length === 0) {
            return c.json({ message: 'Product not found.' }, 404);
        }
        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم استعادة المنتج بنجاح.' }, 200);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API للحذف النهائي لمنتج (Hard Delete)
router.delete('/:id/force', authenticateToken, async (c) => {
    const user = c.get('jwtPayload');
    if (user.role !== 'admin' && user.role !== 'super_admin' && user.role !== 'vendor') return c.json({ message: 'Forbidden' }, 403);

    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        if (user.role === 'vendor') {
            const [existing] = await db.select({ vendorId: products.vendorId }).from(products).where(eq(products.id, productId)).limit(1);
            if (!existing || existing.vendorId !== user.id) {
                return c.json({ message: 'غير مصرح لك بحذف هذا المنتج نهائياً' }, 403);
            }
        }

        // --- سحب جميع الصور المرتبطة بالمنتج لحذفها من التخزين السحابي R2 ---
        const [product] = await db.select({ imageUrl: products.imageUrl }).from(products).where(eq(products.id, productId));
        const images = await db.select({ imageUrl: productImages.imageUrl }).from(productImages).where(eq(productImages.productId, productId));
        const variants = await db.select({ imageUrl: productVariants.imageUrl }).from(productVariants).where(eq(productVariants.productId, productId));
        
        const allUrls = [
            product?.imageUrl,
            ...images.map(img => img.imageUrl),
            ...variants.map(v => v.imageUrl)
        ].filter(Boolean); // إزالة القيم الفارغة

        const keysToDelete = allUrls
            .filter(url => url.startsWith('/uploads/'))
            .map(url => url.replace('/uploads/', '')); // استخراج اسم الملف (Key)

        if (keysToDelete.length > 0 && c.env.BUCKET) {
            // حذف الملفات فعلياً من R2 في الخلفية لعدم إبطاء استجابة الزبون
            c.executionCtx.waitUntil(Promise.all(keysToDelete.map(key => c.env.BUCKET.delete(key).catch(()=>{}))));
        }
        // -------------------------------------------------------------

        const result = await db.delete(products)
            .where(eq(products.id, productId))
            .returning({ id: products.id });
            
        if (result.length === 0) {
            return c.json({ message: 'Product not found.' }, 404);
        }
        
        // 💡 ملاحظة: بفضل خاصية (ON DELETE CASCADE) التي أضفناها في ملف التهجير مؤخراً، 
        // سيقوم السيرفر بحذف جميع الصور والمتغيرات والسمات المرتبطة تلقائياً، لذلك تم حذف الكود المعقد!
        
        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم حذف المنتج نهائياً.' }, 200);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لأرشفة منتج (تعطيله)
router.put('/:id/archive', authenticateToken, requireRole('admin'), async (c) => {
    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        const result = await db.update(products)
            .set({ isActive: 0 })
            .where(eq(products.id, productId))
            .returning({ id: products.id });
            
        if (result.length === 0) {
            return c.json({ message: 'Product not found.' }, 404);
        }
        c.executionCtx.waitUntil(purgeProductCache(c, productId));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'Product archived successfully.' }, 200);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتكرار منتج
router.post('/:id/duplicate', authenticateToken, requireRole('admin'), async (c) => {
    const productId = parseInt(c.req.param('id'));
    const db = drizzle(c.env.DB);
    try {
        const [p] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
        if (!p) return c.json({ message: 'Product not found' }, 404);

        const newSlug = `${p.slug || p.name}-copy-${Date.now()}`;
        const [newProductRes] = await db.insert(products).values({
            name: p.name + ' (نسخة)',
            nameEn: p.nameEn ? p.nameEn + ' (Copy)' : null,
            nameKu: p.nameKu ? p.nameKu + ' (کۆپی)' : null,
            description: p.description,
            descriptionEn: p.descriptionEn,
            descriptionKu: p.descriptionKu,
            imageUrl: p.imageUrl,
            category: p.category,
            subCategory: p.subCategory,
            brand: p.brand,
            settings: p.settings,
            isActive: 0,
            isDeleted: 0,
            slug: newSlug,
            seoTitle: p.seoTitle,
            seoTitleEn: p.seoTitleEn,
            seoTitleKu: p.seoTitleKu,
            seoDescription: p.seoDescription,
            seoDescriptionEn: p.seoDescriptionEn,
            seoDescriptionKu: p.seoDescriptionKu
        }).returning({ id: products.id });
        
        const newProductId = newProductRes.id;
        const variantsRes = await db.select().from(productVariants).where(eq(productVariants.productId, productId));
        
        for (const variant of variantsRes) {
            const [newVariantRes] = await db.insert(productVariants).values({
                productId: newProductId,
                sku: `${variant.sku}-COPY-${Date.now()}`,
                costPrice: variant.costPrice,
                sellingPrice: variant.sellingPrice,
                salePrice: variant.salePrice,
                stockQuantity: variant.stockQuantity,
                imageUrl: variant.imageUrl
            }).returning({ id: productVariants.id });
            
            const newVariantId = newVariantRes.id;
            const attributesRes = await db.select({ attributeId: productVariantAttributes.attributeId }).from(productVariantAttributes).where(eq(productVariantAttributes.variantId, variant.id));
            if (attributesRes.length > 0) {
                const attrInserts = attributesRes.map(attr => ({ variantId: newVariantId, attributeId: attr.attributeId }));
                await db.insert(productVariantAttributes).values(attrInserts).onConflictDoNothing();
            }
        }
        
        const imagesRes = await db.select({ imageUrl: productImages.imageUrl }).from(productImages).where(eq(productImages.productId, productId));
        if (imagesRes.length > 0) {
            const imgInserts = imagesRes.map(img => ({ productId: newProductId, imageUrl: img.imageUrl }));
            await db.insert(productImages).values(imgInserts);
        }

        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم تكرار المنتج بنجاح', newProductId }, 201);
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لتحديث ترتيب المنتجات (Drag and Drop)
router.post('/reorder', authenticateToken, requireRole('admin'), async (c) => {
    const { items } = await c.req.json(); // يتوقع مصفوفة [{id: 1, sort_order: 0}, ...]
    if (!items || !Array.isArray(items)) return c.json({ message: 'بيانات غير صالحة' }, 400);

    const db = drizzle(c.env.DB);
    try {
        try {
            const chunkSize = 50;
            for (let i = 0; i < items.length; i += chunkSize) {
                const chunkItems = items.slice(i, i + chunkSize);
                for (const item of chunkItems) {
                    await db.update(products).set({ sortOrder: Number(item.sort_order) || 0 }).where(eq(products.id, item.id));
                }
            }
        } catch (dbErr) {
            // إنشاء العمود تلقائياً إذا كان مفقوداً لتفادي الأخطاء
            if (dbErr.message && dbErr.message.includes('sort_order')) {
                await db.run(sql`ALTER TABLE products ADD COLUMN sort_order INTEGER DEFAULT 0`);
                const chunkSize = 50;
                for (let i = 0; i < items.length; i += chunkSize) {
                    const chunkItems = items.slice(i, i + chunkSize);
                    for (const item of chunkItems) {
                        await db.update(products).set({ sortOrder: Number(item.sort_order) || 0 }).where(eq(products.id, item.id));
                    }
                }
            } else {
                throw dbErr;
            }
        }
        c.executionCtx.waitUntil(purgeProductCache(c));
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح الكاش من KV
        return c.json({ message: 'تم تحديث الترتيب بنجاح' });
    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// API لجلب جميع المنتجات مع متغيراتها وسماتها
router.get('/', async (c) => {
    const cache = caches.default;
    const cacheKey = c.req.url; 
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;

    try {
        const page = parseInt(c.req.query('page') || '1');
        let limit = parseInt(c.req.query('limit') || '1000');
        limit = Math.min(limit, 1000);
        const offset = (page - 1) * limit;

        const search = c.req.query('search');
        const sort = c.req.query('sort');
        const orderDir = c.req.query('order') === 'asc' ? 'asc' : 'desc';

        const db = drizzle(c.env.DB);

        // إضافة أعمدة جدول المستخدمين تلقائياً لتفادي أخطاء 500
        try {
            await db.run(sql`ALTER TABLE users ADD COLUMN phone TEXT`);
            await db.run(sql`ALTER TABLE users ADD COLUMN page_name TEXT`);
        } catch(e) {}

        const conditions = [
            eq(products.isActive, 1),
            eq(products.isDeleted, 0),
            sql`(SELECT COALESCE(SUM(CAST(stock_quantity AS INTEGER)), 0) FROM product_variants WHERE product_id = ${products.id}) > 0`
        ];

        if (search) {
            conditions.push(or(
                like(products.name, `%${search}%`),
                sql`EXISTS (SELECT 1 FROM product_variants WHERE product_variants.product_id = ${products.id} AND sku LIKE ${`%${search}%`})`
            ));
        }

        const finalWhere = and(...conditions);

        const [countResult] = await db.select({ count: count() }).from(products).where(finalWhere);
        const totalProducts = countResult.count;

        let orderByClause = [desc(products.salesCount), asc(products.sortOrder), desc(products.createdAt)];

        if (sort === 'price' || sort === 'price-asc' || sort === 'price-desc') {
            const isAsc = sort === 'price-asc' || (sort === 'price' && orderDir === 'asc');
            orderByClause = [isAsc ? asc(sql`(SELECT MIN(selling_price) FROM product_variants WHERE product_id = ${products.id})`) : desc(sql`(SELECT MIN(selling_price) FROM product_variants WHERE product_id = ${products.id})`)];
        } else if (sort === 'stock') {
            orderByClause = [orderDir === 'asc' ? asc(sql`(SELECT SUM(stock_quantity) FROM product_variants WHERE product_id = ${products.id})`) : desc(sql`(SELECT SUM(stock_quantity) FROM product_variants WHERE product_id = ${products.id})`)];
        } else if (sort === 'name' || sort === 'name-asc' || sort === 'name-desc') {
            const isAsc = sort === 'name-asc' || (sort === 'name' && orderDir === 'asc');
            orderByClause = [isAsc ? asc(products.name) : desc(products.name)];
        } else if (sort === 'newest') {
            orderByClause = [desc(products.createdAt)];
        } else if (sort === 'oldest') {
            orderByClause = [asc(products.createdAt)];
        } else if (sort === 'best-selling') {
            orderByClause = [desc(products.salesCount)];
        }

        const productsList = await db.select({
            id: products.id,
            name: products.name,
            name_en: products.nameEn,
            name_ku: products.nameKu,
            description: products.description,
            description_en: products.descriptionEn,
            description_ku: products.descriptionKu,
            image_url: products.imageUrl,
            category: products.category,
            sub_category: products.subCategory,
            brand: products.brand,
            settings: products.settings,
            is_active: products.isActive,
            is_deleted: products.isDeleted,
            product_link: products.productLink,
            slug: products.slug,
            seo_title: products.seoTitle,
            seo_title_en: products.seoTitleEn,
            seo_title_ku: products.seoTitleKu,
            seo_description: products.seoDescription,
            seo_description_en: products.seoDescriptionEn,
            seo_description_ku: products.seoDescriptionKu,
            sort_order: products.sortOrder,
            sales_count: products.salesCount,
            created_at: products.createdAt,
            collections: sql`(SELECT json_group_array(c.name) FROM product_collections pc JOIN collections c ON pc.collection_id = c.id WHERE pc.product_id = ${products.id})`,
            vendor_page_name: users.pageName
        })
        .from(products)
        .leftJoin(users, eq(products.vendorId, users.id))
        .where(finalWhere)
        .orderBy(...orderByClause)
        .limit(limit)
        .offset(offset);

        const productIds = productsList.map(p => p.id);
        let variants = [];

        if (productIds.length > 0) {
            variants = await db.select({
                id: productVariants.id,
                product_id: productVariants.productId,
                sku: productVariants.sku,
                selling_price: productVariants.sellingPrice,
                sale_price: productVariants.salePrice,
                stock_quantity: productVariants.stockQuantity,
                image_url: productVariants.imageUrl,
                is_default: productVariants.isDefault,
                attributes_json: sql`json_group_array(json_object('id', ${attributes.id}, 'property_id', ${attributes.propertyId}, 'value', ${attributes.value}, 'value_en', ${attributes.valueEn}, 'value_ku', ${attributes.valueKu}, 'display_value', ${attributes.displayValue}, 'property_name', ${properties.name}, 'property_name_en', ${properties.nameEn}, 'property_name_ku', ${properties.nameKu}, 'property_type', ${properties.type}))`
            })
            .from(productVariants)
            .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
            .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
            .leftJoin(properties, eq(attributes.propertyId, properties.id))
            .where(inArray(productVariants.productId, productIds))
            .groupBy(productVariants.id);
        }

        const processedVariants = variants.map(variant => {
            let attributes = [];
            try {
                const parsedAttrs = typeof variant.attributes_json === 'string' ? JSON.parse(variant.attributes_json) : variant.attributes_json;
                attributes = Array.isArray(parsedAttrs) ? parsedAttrs.filter(a => a.id !== null) : [];
            } catch (e) {}
            return { ...variant, attributes };
        });

        const productsWithVariants = productsList.map(product => {
            try {
                product.settings = typeof product.settings === 'string' ? JSON.parse(product.settings) : product.settings;
                product.category = typeof product.category === 'string' && (product.category.startsWith('[') || product.category.startsWith('{')) ? JSON.parse(product.category) : product.category;
                product.collections = typeof product.collections === 'string' ? JSON.parse(product.collections) : product.collections;
            } catch (e) {}
            
            return {
                ...product,
                variants: processedVariants.filter(v => v.product_id === product.id)
            };
        });

        const response = c.json({
            products: productsWithVariants,
            pagination: {
                page,
                limit,
                total: totalProducts,
                totalPages: Math.ceil(totalProducts / limit)
            }
        });

        response.headers.set('Cache-Control', 'public, max-age=300');
        c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));

        return response;

    } catch (error) {
        console.error("💥 خطأ في الخادم:", error.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

export default router;