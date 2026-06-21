import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { drizzle } from 'drizzle-orm/d1';
import { invalidateFeedCache } from './products.js'; // استيراد دالة مسح الكاش
import { shipments, shipmentItems, orders, products, expenses, productVariants, orderItems } from './schema.js';
import { count, sum, eq, ne, and, sql, desc, lte, isNull, or } from 'drizzle-orm';

const router = new Hono();

router.get('/stats', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);

        // 🚀 استخدام db.batch لتنفيذ جميع الإحصائيات في طلب واحد لقاعدة البيانات (أداء صاروخي)
        const batchResults = await db.batch([
            db.select({ count: count() }).from(orders),
            db.select({ count: count() })
              .from(products)
              .where(and(eq(products.isDeleted, 0), isNull(products.vendorId))),
            db.select({ val: sum(sql`${orderItems.quantity} * ${orderItems.price}`) })
              .from(orderItems)
              .innerJoin(orders, eq(orderItems.orderId, orders.id))
              .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
              .innerJoin(products, eq(productVariants.productId, products.id))
              .where(and(ne(orders.status, 'ملغي'), ne(orders.status, 'تم رفض الطلب'), isNull(products.vendorId))),
            db.select({ val: sum(sql`${orderItems.quantity} * COALESCE(${orderItems.costPrice}, 0)`) })
              .from(orderItems)
              .innerJoin(orders, eq(orderItems.orderId, orders.id))
              .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
              .innerJoin(products, eq(productVariants.productId, products.id))
              .where(and(ne(orders.status, 'ملغي'), ne(orders.status, 'تم رفض الطلب'), isNull(products.vendorId))),
            db.select({ val: sum(sql`${orderItems.quantity} * (${orderItems.price} - COALESCE(${orderItems.costPrice}, 0))`) })
              .from(orderItems)
              .innerJoin(orders, eq(orderItems.orderId, orders.id))
              .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
              .innerJoin(products, eq(productVariants.productId, products.id))
              .where(and(ne(orders.status, 'ملغي'), ne(orders.status, 'تم رفض الطلب'), isNull(products.vendorId))),
            db.select({ count: count() })
              .from(productVariants)
              .innerJoin(products, eq(productVariants.productId, products.id))
              .where(and(lte(productVariants.stockQuantity, 5), isNull(products.vendorId))),
            db.select({ count: count() }).from(orders).where(eq(orders.isRead, 0))
        ]);

        return c.json({
            ordersCount: batchResults[0][0]?.count || 0,
            productsCount: batchResults[1][0]?.count || 0,
            revenue: batchResults[2][0]?.val || 0,
            totalCost: batchResults[3][0]?.val || 0,
            totalProfit: batchResults[4][0]?.val || 0,
            lowStockCount: batchResults[5][0]?.count || 0,
            newOrdersCount: batchResults[6][0]?.count || 0
        });
    } catch (err) {
        console.error("💥 خطأ في الخادم:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم الرجاء المحاولة لاحقاً.' }, 500);
    }
});

// جلب تقرير شامل لحركة المنتجات والأرباح بناءً على الشحنات (Batch Tracking)
router.get('/shipments-report', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        
        // 🚀 دمج قوة Drizzle ORM مع SQL Helper للحفاظ على Joins المعقدة والأداء السريع
        const results = await db.select({
            id: shipments.id,
            tracking_code: shipments.trackingCode,
            created_at: shipments.createdAt,
            expense_amount: sql`COALESCE((SELECT SUM(${expenses.amount}) FROM ${expenses} WHERE ${expenses.trackingCode} = ${shipments.trackingCode}), 0)`.mapWith(Number),
            expense_note: sql`COALESCE((SELECT group_concat(${expenses.note}, ' | ') FROM ${expenses} WHERE ${expenses.trackingCode} = ${shipments.trackingCode} AND ${expenses.note} IS NOT NULL AND ${expenses.note} != ''), '')`,
            expense_category: sql`COALESCE((SELECT group_concat(${expenses.category}, ' + ') FROM ${expenses} WHERE ${expenses.trackingCode} = ${shipments.trackingCode}), '')`,
            total_items_received: sql`COALESCE(SUM(${shipmentItems.quantity}), 0)`.mapWith(Number),
            total_items_sold: sql`COALESCE(SUM(${shipmentItems.soldQuantity}), 0)`.mapWith(Number),
            expected_cost: sql`COALESCE(SUM(${shipmentItems.quantity} * COALESCE(${shipmentItems.costPrice}, 0)), 0)`.mapWith(Number),
            actual_cost_of_sold: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * COALESCE(${shipmentItems.costPrice}, 0)), 0)`.mapWith(Number),
            actual_revenue: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * ${shipmentItems.sellingPrice}), 0)`.mapWith(Number),
            actual_profit: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * (${shipmentItems.sellingPrice} - COALESCE(${shipmentItems.costPrice}, 0))), 0)`.mapWith(Number),
            expected_remaining_revenue: sql`COALESCE(SUM((${shipmentItems.quantity} - COALESCE(${shipmentItems.soldQuantity}, 0)) * ${shipmentItems.sellingPrice}), 0)`.mapWith(Number),
            items_json: sql`(
                SELECT json_group_array(json_object( -- The subquery to fetch items for each shipment
                    'id', sub_si.id,
                    'product_name', p.name,
                    'image_url', CASE WHEN pv.image_url IS NOT NULL AND pv.image_url != '' THEN pv.image_url ELSE p.image_url END,
                    'sku', pv.sku,
                    'quantity', sub_si.quantity,
                    'sold_quantity', COALESCE(sub_si.sold_quantity, 0),
                    'cost_price', sub_si.cost_price,
                    'selling_price', sub_si.selling_price,
                    'created_at', sub_si.created_at,
                    'variant_details', COALESCE((SELECT group_concat(a.value, ' - ') FROM product_variant_attributes pva JOIN attributes a ON pva.attribute_id = a.id WHERE pva.variant_id = sub_si.variant_id), 'الافتراضي')
                ))
                FROM shipment_items sub_si
                LEFT JOIN product_variants pv ON sub_si.variant_id = pv.id
                LEFT JOIN products p ON pv.product_id = p.id
                WHERE sub_si.shipment_id = "shipments"."id" AND p.vendor_id IS NULL
            )`
        })
        .from(shipments)
        .leftJoin(shipmentItems, eq(shipments.id, shipmentItems.shipmentId))
        .leftJoin(productVariants, eq(shipmentItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .where(or(isNull(products.vendorId), isNull(shipmentItems.id)))
        .groupBy(shipments.id)
        .orderBy(desc(shipments.createdAt));
        
        // تحويل JSON النصي إلى مصفوفة قابلة للقراءة في الواجهة
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        const processedResults = (results || []).map(r => {
            let items = [];
            try {
                items = r.items_json ? JSON.parse(r.items_json) : [];
                items = items.filter(i => i.product_name !== null); // إزالة القيم الفارغة
            } catch (e) {}
            delete r.items_json;
            return { ...r, items };
        });
        
        return c.json(processedResults);
    } catch (err) {
        console.error("Shipment Report Error:", err);
        return c.json({ error: 'فشل جلب تقرير الشحنات' }, 500);
    }
});

// API خاص لعرض إحصائيات التاجر (مبيعاته ومنتجاته فقط)
router.get('/vendor-stats', authenticateToken, async (c) => {
    try {
        const user = c.get('jwtPayload');
        if (user.role !== 'vendor') {
            return c.json({ error: 'غير مصرح' }, 403);
        }
        
        const db = drizzle(c.env.DB);
        
        const [stats] = await db.select({
            total_sold: sql`COALESCE(SUM(${orderItems.quantity}), 0)`.mapWith(Number),
            total_revenue: sql`COALESCE(SUM(${orderItems.quantity} * ${orderItems.price}), 0)`.mapWith(Number)
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(
            and(
                eq(products.vendorId, user.id),
                ne(orders.status, 'تم رفض الطلب'),
                ne(orders.status, 'ملغي')
            )
        );

        const [productsCount] = await db.select({ count: count() }).from(products).where(eq(products.vendorId, user.id));

        const topProducts = await db.select({
            id: products.id,
            name: products.name,
            image_url: products.imageUrl,
            total_sold: sql`COALESCE(SUM(${orderItems.quantity}), 0)`.mapWith(Number),
            revenue: sql`COALESCE(SUM(${orderItems.quantity} * ${orderItems.price}), 0)`.mapWith(Number)
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(
            and(
                eq(products.vendorId, user.id),
                ne(orders.status, 'تم رفض الطلب'),
                ne(orders.status, 'ملغي')
            )
        )
        .groupBy(products.id)
        .orderBy(desc(sql`SUM(${orderItems.quantity})`))
        .limit(5);

        const recentOrders = await db.select({
            order_id: orders.id,
            status: orders.status,
            date: orders.createdAt,
            quantity: sql`SUM(${orderItems.quantity})`.mapWith(Number),
            revenue: sql`SUM(${orderItems.quantity} * ${orderItems.price})`.mapWith(Number)
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(eq(products.vendorId, user.id))
        .groupBy(orders.id)
        .orderBy(desc(orders.createdAt))
        .limit(10);

        return c.json({
            total_sold: stats?.total_sold || 0,
            total_revenue: stats?.total_revenue || 0,
            products_count: productsCount?.count || 0,
            top_products: topProducts || [],
            recent_orders: recentOrders || []
        });
    } catch (err) {
        console.error("💥 خطأ في إحصائيات التاجر:", err.message);
        return c.json({ error: 'حدث خطأ داخلي في الخادم.' }, 500);
    }
});

export default router;