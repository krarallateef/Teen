import { Hono } from 'hono';
import { drizzle } from 'drizzle-orm/d1';
import { products as productsTable, productVariants, productVariantAttributes, attributes, properties, settings as settingsTable } from './schema.js';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { eq, and, desc, inArray, sql } from 'drizzle-orm';
import { hashData } from './helpers.js';

const router = new Hono();

// Middleware for API Key Authentication
const authenticateApiKey = async (c, next) => {
    const apiKey = c.req.header('X-API-KEY') || c.req.query('api_key');
    if (!apiKey) {
        return c.json({ error: 'Unauthorized: Missing API Key' }, 401);
    }

    const db = drizzle(c.env.DB);
    const [setting] = await db.select({ value: settingsTable.value }).from(settingsTable).where(eq(settingsTable.key, 'store_api_token')).limit(1);

    const hashedInput = await hashData(apiKey);

    if (!setting || !setting.value || hashedInput !== setting.value) {
        return c.json({ error: 'Unauthorized: Invalid API Key' }, 401);
    }
    await next();
};

router.use('/*', authenticateApiKey); // دعم كافة المسارات الفرعية بأمان

// Helper function to transform product data
const transformProductData = (product, variants, siteUrl) => {
    if (!product) return null;

    const inStockVariants = variants.filter(v => v.stock_quantity > 0);
    if (inStockVariants.length === 0) return null; // Don't return out-of-stock products

    const allAttributes = inStockVariants.flatMap(v => v.attributes || []);

    const sizes = [...new Set(
        allAttributes
            .filter(a => a.property_name === 'المقاس' || a.property_name === 'العمر')
            .map(a => a.value)
    )];

    const colors = [...new Set(
        allAttributes
            .filter(a => a.property_name === 'اللون')
            .map(a => a.value)
    )];

    const lowestPrice = Math.min(
        ...inStockVariants.map(v => (v.sale_price > 0 && v.sale_price < v.selling_price) ? v.sale_price : v.selling_price)
    );

    let imageUrl = product.image_url || '';
    if (imageUrl && imageUrl.startsWith('/')) {
        imageUrl = siteUrl + imageUrl;
    }

    return {
        product_name: product.name,
        price: lowestPrice,
        sizes: sizes,
        colors: colors,
        image_url: imageUrl,
        product_url: `${siteUrl}/product/${product.slug || product.id}`,
        description: (product.description || product.seo_description || '').replace(/<[^>]*>?/gm, '').substring(0, 250)
    };
};

// The main endpoint
router.get('/products', async (c) => {
    const { id, slug, limit = 20 } = c.req.query();
    // 🛡️ حماية الخادم: تم تخفيض السقف إلى 50 لتجنب تجاوز حد 100 متغير في Cloudflare D1
    const safeLimit = Math.max(1, Math.min(parseInt(limit) || 20, 50));
    const siteUrl = 'https://www.kida-iq.app';

    try {
        const db = drizzle(c.env.DB);
        
        let products = [];
        if (id) {
            products = await db.select().from(productsTable).where(eq(productsTable.id, parseInt(id)));
        } else if (slug) {
            products = await db.select().from(productsTable).where(eq(productsTable.slug, slug));
        } else {
            products = await db.select().from(productsTable)
                .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)))
                .orderBy(desc(productsTable.createdAt))
                .limit(safeLimit);
        }

        if (!products || products.length === 0) return c.json({ message: 'No products found.' }, 404);

        const productIds = products.map(p => p.id);

        const variantsResult = await db.select({
            product_id: productVariants.productId,
            selling_price: productVariants.sellingPrice,
            sale_price: productVariants.salePrice,
            stock_quantity: productVariants.stockQuantity,
            attributes_json: sql`json_group_array(json_object('property_name', ${properties.name}, 'value', ${attributes.value}))`
        })
        .from(productVariants)
        .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
        .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
        .leftJoin(properties, eq(attributes.propertyId, properties.id))
        .where(inArray(productVariants.productId, productIds))
        .groupBy(productVariants.id);

        const variantsByProductId = variantsResult.reduce((acc, v) => {
            if (!acc[v.product_id]) acc[v.product_id] = [];
            try { v.attributes = JSON.parse(v.attributes_json).filter(a => a.property_name); } catch (e) { v.attributes = []; }
            acc[v.product_id].push(v);
            return acc;
        }, {});

        const mappedProducts = products.map(p => ({
            id: p.id,
            name: p.name,
            description: p.description,
            seo_description: p.seoDescription,
            image_url: p.imageUrl,
            slug: p.slug
        }));

        const responseData = mappedProducts.map(p => transformProductData(p, variantsByProductId[p.id] || [], siteUrl)).filter(Boolean);
        return c.json(responseData);
    } catch (error) {
        console.error("External API Error:", error);
        return c.json({ error: 'An internal server error occurred.' }, 500);
    }
});

// مسار مخصص لتصدير المنتجات إلى Google Sheets بصيغة CSV
const googleSheetsHandler = async (c) => {
    const siteUrl = 'https://www.kida-iq.app';
    try {
        const db = drizzle(c.env.DB);
        
        const productsList = await db.select().from(productsTable)
            .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)));
            
        const productIds = productsList.map(p => p.id);
        
        let variantsList = [];
        if (productIds.length > 0) {
            // تجزئة الاستعلام (Chunking) لتفادي خطأ حدود المتغيرات (Too many SQL variables)
            const chunkSize = 50;
            for (let i = 0; i < productIds.length; i += chunkSize) {
                const chunkIds = productIds.slice(i, i + chunkSize);
                const chunkVariants = await db.select({
                    id: productVariants.id,
                    product_id: productVariants.productId,
                    sku: productVariants.sku,
                    cost_price: productVariants.costPrice,
                    selling_price: productVariants.sellingPrice,
                    sale_price: productVariants.salePrice,
                    stock_quantity: productVariants.stockQuantity,
                    image_url: productVariants.imageUrl,
                    attributes_json: sql`json_group_array(json_object('property_name', ${properties.name}, 'value', ${attributes.value}))`
                })
                .from(productVariants)
                .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
                .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
                .leftJoin(properties, eq(attributes.propertyId, properties.id))
                .where(inArray(productVariants.productId, chunkIds))
                .groupBy(productVariants.id);
                variantsList.push(...chunkVariants);
            }
        }

        // إضافة BOM لدعم اللغة العربية في Excel و Google Sheets
        let csv = '\uFEFFID,الاسم,SKU,التصنيف,التفاصيل,الكمية,سعر التكلفة,سعر البيع,السعر بعد الخصم,المبيعات,رابط المنتج,صورة المنتج\n';
        
        for (const product of productsList) {
            const pVariants = variantsList.filter(v => v.product_id === product.id);
            for (const variant of pVariants) {
                let details = '';
                try { const attrs = JSON.parse(variant.attributes_json); details = attrs.filter(a => a.property_name).map(a => `${a.property_name}: ${a.value}`).join(' | '); } catch(e) {}
                const safeName = `"${(product.name || '').replace(/"/g, '""')}"`;
                const safeCat = `"${(product.category || '').replace(/"/g, '""')}"`;
                const safeDetails = `"${details.replace(/"/g, '""')}"`;
                const link = `${siteUrl}/product/${product.slug || product.id}`;
                
                let imgUrl = variant.image_url || product.imageUrl || '';
                if (imgUrl) {
                    if (imgUrl.startsWith('/')) imgUrl = siteUrl + imgUrl;
                    else if (!imgUrl.startsWith('http')) imgUrl = siteUrl + '/uploads/' + imgUrl;
                }

                csv += `${product.id},${safeName},${variant.sku || ''},${safeCat},${safeDetails},${variant.stock_quantity},${variant.cost_price || 0},${variant.selling_price},${variant.sale_price || ''},${product.salesCount || 0},${link},${imgUrl}\n`;
            }
        }
        return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="kida_products.csv"' } });
    } catch (error) { return c.text('Error generating CSV', 500); }
};
c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات

router.get('/google-sheets', googleSheetsHandler);
router.get('/google-sheets/', googleSheetsHandler); // دعم الرابط بوجود / في النهاية

// مسار مخصص لتصدير المنتجات لكتالوج Meta Commerce Manager بصيغة CSV
const metaCatalogHandler = async (c) => {
    const siteUrl = 'https://www.kida-iq.app';
    try {
        const db = drizzle(c.env.DB);
        
        const productsList = await db.select().from(productsTable)
            .where(and(eq(productsTable.isActive, 1), eq(productsTable.isDeleted, 0)));
            
        const productIds = productsList.map(p => p.id);
        
        let variantsList = [];
        if (productIds.length > 0) {
            const chunkSize = 50;
            for (let i = 0; i < productIds.length; i += chunkSize) {
                const chunkIds = productIds.slice(i, i + chunkSize);
                const chunkVariants = await db.select({
                    id: productVariants.id,
                    product_id: productVariants.productId,
                    sku: productVariants.sku,
                    selling_price: productVariants.sellingPrice,
                    sale_price: productVariants.salePrice,
                    stock_quantity: productVariants.stockQuantity,
                    image_url: productVariants.imageUrl
                })
                .from(productVariants)
                .where(inArray(productVariants.productId, chunkIds));
                variantsList.push(...chunkVariants);
            }
        }

        let csv = '\uFEFFid,title,description,availability,condition,price,sale_price,link,image_link,brand,inventory,item_group_id\n';
        
        for (const product of productsList) {
            const pVariants = variantsList.filter(v => v.product_id === product.id);
            for (const variant of pVariants) {
                const itemId = `"${product.id}_${variant.id}"`;
                const safeTitle = `"${(product.name || '').replace(/"/g, '""')}"`;
                const rawDesc = product.description || product.seoDescription || product.name || '';
                const safeDesc = `"${rawDesc.replace(/<[^>]*>?/gm, '').substring(0, 5000).replace(/"/g, '""')}"`;
                const availability = variant.stock_quantity > 0 ? 'in stock' : 'out of stock';
                const condition = 'new';
                const price = `${variant.selling_price} IQD`;
                const salePrice = (variant.sale_price > 0 && variant.sale_price < variant.selling_price) ? `${variant.sale_price} IQD` : '';
                const link = `${siteUrl}/product/${product.slug || product.id}`;
                
                let imgUrl = variant.image_url || product.imageUrl || '';
                if (imgUrl) {
                    if (imgUrl.startsWith('/')) imgUrl = siteUrl + imgUrl;
                    else if (!imgUrl.startsWith('http')) imgUrl = siteUrl + '/uploads/' + imgUrl;
                }
                
                const brand = `"${(product.brand || 'Kida Shop').replace(/"/g, '""')}"`;
                
                csv += `${itemId},${safeTitle},${safeDesc},${availability},${condition},${price},${salePrice},${link},${imgUrl},${brand},${variant.stock_quantity},${product.id}\n`;
            }
        }
        return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="meta_catalog.csv"' } });
    } catch (error) { return c.text('Error generating Meta CSV', 500); }
};
c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات

router.get('/meta-catalog', metaCatalogHandler);
router.get('/meta-catalog/', metaCatalogHandler); // دعم الرابط بوجود / في النهاية

export default router;