import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { drizzle } from 'drizzle-orm/d1'; // Ensure drizzle is imported
import { invalidateFeedCache } from './helpers.js'; // استيراد دالة مسح الكاش
import { shipments, shipmentItems, orders, products, expenses, productVariants, orderItems, productVariantAttributes, attributes, settings, lowStockBatchAlerts } from './schema.js';
import { count, sum, eq, ne, and, sql, desc, lte, isNull, or, inArray, asc } from 'drizzle-orm';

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
        
        // 🛡️ التأكد من وجود عمود التسويات لتفادي انهيار الاستعلام
        try {
            await db.run(sql`ALTER TABLE shipment_items ADD COLUMN adjusted_quantity INTEGER DEFAULT 0`);
        } catch (e) {}

        // 🚀 دمج قوة Drizzle ORM مع SQL Helper للحفاظ على Joins المعقدة والأداء السريع
        const results = await db.select({
            id: shipments.id,
            tracking_code: shipments.trackingCode,
            created_at: shipments.createdAt,
            total_items_received: sql`COALESCE(SUM(${shipmentItems.quantity}), 0)`.mapWith(Number),
            total_items_sold: sql`COALESCE(SUM(${shipmentItems.soldQuantity}), 0)`.mapWith(Number),
            total_items_adjusted: sql`COALESCE(SUM(${shipmentItems.adjustedQuantity}), 0)`.mapWith(Number),
            expected_cost: sql`COALESCE(SUM(${shipmentItems.quantity} * COALESCE(${shipmentItems.costPrice}, 0)), 0)`.mapWith(Number),
            actual_cost_of_sold: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * COALESCE(${shipmentItems.costPrice}, 0)), 0)`.mapWith(Number),
            actual_loss_from_adjustments: sql`COALESCE(SUM(COALESCE(${shipmentItems.adjustedQuantity}, 0) * COALESCE(${shipmentItems.costPrice}, 0)), 0)`.mapWith(Number),
            actual_revenue: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * ${shipmentItems.sellingPrice}), 0)`.mapWith(Number),
            actual_profit: sql`COALESCE(SUM(COALESCE(${shipmentItems.soldQuantity}, 0) * (${shipmentItems.sellingPrice} - COALESCE(${shipmentItems.costPrice}, 0))), 0)`.mapWith(Number),
            expected_remaining_revenue: sql`COALESCE(SUM((${shipmentItems.quantity} - COALESCE(${shipmentItems.soldQuantity}, 0) - COALESCE(${shipmentItems.adjustedQuantity}, 0)) * ${shipmentItems.sellingPrice}), 0)`.mapWith(Number),
        })
        .from(shipments)
        .leftJoin(shipmentItems, eq(shipments.id, shipmentItems.shipmentId))
        .leftJoin(productVariants, eq(shipmentItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .where(or(isNull(products.vendorId), isNull(shipmentItems.id)))
        .groupBy(shipments.id)
        .orderBy(desc(shipments.createdAt));
        
        const shipmentIds = results.map(s => s.id);
        if (shipmentIds.length === 0) {
            return c.json([]);
        }

        const trackingCodes = results.map(s => s.tracking_code).filter(Boolean);

        // Fetch all expenses for these shipments in one query
        const allExpenses = trackingCodes.length > 0 ? await db.select().from(expenses).where(inArray(expenses.trackingCode, trackingCodes)) : [];
        const expensesMap = allExpenses.reduce((acc, exp) => {
            if (!acc[exp.trackingCode]) acc[exp.trackingCode] = { amount: 0, notes: [], categories: [] };
            acc[exp.trackingCode].amount += exp.amount;
            if (exp.note) acc[exp.trackingCode].notes.push(exp.note);
            if (exp.category) acc[exp.trackingCode].categories.push(exp.category);
            return acc;
        }, {});

        // Fetch all shipment items for these shipments in one query
        const allShipmentItems = await db.select({
            id: shipmentItems.id,
            shipment_id: shipmentItems.shipmentId,
            product_name: products.name,
            image_url: sql`CASE WHEN ${productVariants.imageUrl} IS NOT NULL AND ${productVariants.imageUrl} != '' THEN ${productVariants.imageUrl} ELSE ${products.imageUrl} END`,
            sku: productVariants.sku,
            quantity: shipmentItems.quantity,
            sold_quantity: sql`COALESCE(${shipmentItems.soldQuantity}, 0)`,
            adjusted_quantity: sql`COALESCE(${shipmentItems.adjustedQuantity}, 0)`,
            cost_price: shipmentItems.costPrice,
            selling_price: shipmentItems.sellingPrice,
            created_at: shipmentItems.createdAt,
            variant_details: sql`COALESCE(group_concat(${attributes.value}, ' - '), 'الافتراضي')`
        })
        .from(shipmentItems)
        .leftJoin(productVariants, eq(shipmentItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
        .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
        .where(and(inArray(shipmentItems.shipmentId, shipmentIds), isNull(products.vendorId)))
        .groupBy(shipmentItems.id)
        .orderBy(asc(shipmentItems.id));

        const shipmentItemsMap = allShipmentItems.reduce((acc, item) => {
            if (!acc[item.shipment_id]) acc[item.shipment_id] = [];
            acc[item.shipment_id].push(item);
            return acc;
        }, {});

        const processedResults = results.map(shipment => {
            const expensesData = expensesMap[shipment.tracking_code] || { amount: 0, notes: [], categories: [] };
            const items = shipmentItemsMap[shipment.id] || [];
            return {
                ...shipment,
                expense_amount: expensesData.amount,
                expense_note: expensesData.notes.join(' | '),
                expense_category: expensesData.categories.join(' + '),
                items: items.filter(i => i.product_name !== null) // Filter out null product names
            };
        });
        
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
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

// 🔔 جلب تنبيهات المخزون النشطة للدفعات (لواجهة الإدارة)
router.get('/low-stock-alerts', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const db = drizzle(c.env.DB);
        const results = await db.select({
            id: lowStockBatchAlerts.id,
            shipment_item_id: lowStockBatchAlerts.shipmentItemId,
            alerted_at: lowStockBatchAlerts.alertedAt,
            current_stock: lowStockBatchAlerts.currentStock,
            threshold: lowStockBatchAlerts.threshold,
            product_name: products.name,
            tracking_code: shipments.trackingCode,
            variant_details: sql`COALESCE(group_concat(${attributes.value}, ' - '), 'الافتراضي')`
        })
        .from(lowStockBatchAlerts)
        .innerJoin(shipmentItems, eq(lowStockBatchAlerts.shipmentItemId, shipmentItems.id))
        .innerJoin(shipments, eq(shipmentItems.shipmentId, shipments.id))
        .leftJoin(productVariants, eq(shipmentItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
        .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
        .groupBy(lowStockBatchAlerts.id)
        .orderBy(desc(lowStockBatchAlerts.alertedAt));

        return c.json(results);
    } catch (err) {
        console.error("Fetch Low Stock Alerts Error:", err);
        return c.json({ error: 'فشل جلب تنبيهات المخزون' }, 500);
    }
});

// 🗑️ مسح سجل تنبيه معين يدوياً
router.delete('/low-stock-alerts/:id', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const id = parseInt(c.req.param('id'));
        const db = drizzle(c.env.DB);
        await db.delete(lowStockBatchAlerts).where(eq(lowStockBatchAlerts.id, id));
        return c.json({ message: 'تم مسح سجل التنبيه بنجاح' });
    } catch (err) {
        return c.json({ error: 'فشل مسح سجل التنبيه' }, 500);
    }
});

// دالة لإرسال تنبيهات المخزون المنخفض للدفعات (تُستدعى بواسطة Cron Job)
export async function sendLowStockBatchAlerts(env) {
    const db = drizzle(env.DB);
    const TELEGRAM_BOT_TOKEN = env.TELEGRAM_BOT_TOKEN;
    const TELEGRAM_CHAT_ID = env.TELEGRAM_CHAT_ID;

    if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
        console.warn("⚠️ لم يتم إعداد توكن تيليجرام أو معرف الدردشة لإرسال تنبيهات المخزون.");
        return;
    }

    try {
        // 🛡️ التأكد من وجود الجداول والأعمدة لتفادي انهيار الـ Cron Job
        try {
            await db.run(sql`ALTER TABLE shipment_items ADD COLUMN adjusted_quantity INTEGER DEFAULT 0`);
        } catch(e) {}
        try {
            await db.run(sql`
                CREATE TABLE IF NOT EXISTS low_stock_batch_alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    shipment_item_id INTEGER NOT NULL UNIQUE REFERENCES shipment_items(id) ON DELETE CASCADE,
                    alerted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    current_stock INTEGER NOT NULL,
                    threshold INTEGER NOT NULL
                )
            `);
        } catch(e) {}

        // 1. جلب إعدادات حد المخزون المنخفض للدفعات
        const [lowStockThresholdSetting] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, 'low_stock_batch_threshold')).limit(1);
        const lowStockThreshold = lowStockThresholdSetting ? parseInt(lowStockThresholdSetting.value) : 5; // الافتراضي 5 وحدات

        // 2. جلب دفعات المنتجات التي يقل مخزونها عن الحد
        const lowStockItems = await db.select({
            shipmentItemId: shipmentItems.id,
            trackingCode: shipments.trackingCode,
            productName: products.name,
            variantDetails: sql`COALESCE(group_concat(${attributes.value}, ' - '), 'الافتراضي')`,
            remainingStock: sql`${shipmentItems.quantity} - COALESCE(${shipmentItems.soldQuantity}, 0) - COALESCE(${shipmentItems.adjustedQuantity}, 0)`.mapWith(Number),
            initialQuantity: shipmentItems.quantity,
            soldQuantity: shipmentItems.soldQuantity,
            shipmentCreatedAt: shipments.createdAt
        })
        .from(shipmentItems)
        .innerJoin(shipments, eq(shipmentItems.shipmentId, shipments.id))
        .leftJoin(productVariants, eq(shipmentItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .leftJoin(productVariantAttributes, eq(productVariants.id, productVariantAttributes.variantId))
        .leftJoin(attributes, eq(productVariantAttributes.attributeId, attributes.id))
        .where(sql`${shipmentItems.quantity} - COALESCE(${shipmentItems.soldQuantity}, 0) - COALESCE(${shipmentItems.adjustedQuantity}, 0) <= ${lowStockThreshold}`)
        .groupBy(shipmentItems.id);

        for (const item of lowStockItems) {
            // 3. التحقق مما إذا كان قد تم إرسال تنبيه لهذه الدفعة بالفعل عند هذا المستوى من المخزون
            const [existingAlert] = await db.select().from(lowStockBatchAlerts).where(eq(lowStockBatchAlerts.shipmentItemId, item.shipmentItemId)).limit(1);

            if (!existingAlert || existingAlert.currentStock > item.remainingStock) {
                // إرسال تنبيه جديد فقط إذا لم يتم التنبيه مسبقاً أو إذا انخفض المخزون أكثر
                const message = `🚨 *تنبيه مخزون منخفض (دفعة)*\n\n` +
                                `📦 *رمز التتبع:* \`${item.trackingCode}\`\n` +
                                `🏷️ *المنتج:* ${item.productName} (${item.variantDetails})\n` +
                                `📉 *المخزون المتبقي:* ${item.remainingStock} وحدة\n` +
                                `🔢 *الكمية الأصلية:* ${item.initialQuantity} وحدة\n` +
                                `تاريخ الشحنة: ${new Date(item.shipmentCreatedAt).toLocaleDateString('ar-IQ')}\n\n` +
                                `يرجى مراجعة لوحة الإدارة لطلب دفعة جديدة.`;

                await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: message, parse_mode: 'Markdown' })
                });

                // تحديث/إدراج سجل التنبيه
                if (existingAlert) {
                    await db.update(lowStockBatchAlerts).set({ alertedAt: sql`CURRENT_TIMESTAMP`, currentStock: item.remainingStock }).where(eq(lowStockBatchAlerts.shipmentItemId, item.shipmentItemId));
                } else {
                    await db.insert(lowStockBatchAlerts).values({ shipmentItemId: item.shipmentItemId, currentStock: item.remainingStock, threshold: lowStockThreshold });
                }
                console.log(`✅ تم إرسال تنبيه مخزون منخفض للدفعة: ${item.trackingCode} - ${item.productName}`);
            }
        }
    } catch (e) {
        console.error("❌ خطأ في إرسال تنبيهات المخزون المنخفض للدفعات:", e);
    }
}

export default router;