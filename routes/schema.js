import { sqliteTable, text, integer, real, primaryKey } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// جدول الشحنات
export const shipments = sqliteTable('shipments', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    trackingCode: text('tracking_code').unique().notNull(),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول بنود الشحنة
export const shipmentItems = sqliteTable('shipment_items', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shipmentId: integer('shipment_id').notNull().references(() => shipments.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id'),
    quantity: integer('quantity').default(0),
    soldQuantity: integer('sold_quantity').default(0),
    adjustedQuantity: integer('adjusted_quantity').default(0),
    costPrice: real('cost_price').default(0),
    sellingPrice: real('selling_price').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول متغيرات المنتجات
export const productVariants = sqliteTable('product_variants', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
    sku: text('sku').unique(),
    costPrice: real('cost_price').default(0),
    sellingPrice: real('selling_price').notNull(),
    salePrice: real('sale_price'),
    stockQuantity: integer('stock_quantity').notNull(),
    imageUrl: text('image_url'),
    isDefault: integer('is_default').default(0),
});

// جدول الخصائص
export const properties = sqliteTable('properties', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    nameEn: text('name_en'),
    nameKu: text('name_ku'),
    slug: text('slug'),
    type: text('type').default('text').notNull(),
    sortOrder: integer('sort_order').default(0),
});

// جدول السمات (القيم)
export const attributes = sqliteTable('attributes', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    propertyId: integer('property_id').references(() => properties.id, { onDelete: 'cascade' }),
    value: text('value').notNull(),
    valueEn: text('value_en'),
    valueKu: text('value_ku'),
    displayValue: text('display_value'),
    sortOrder: integer('sort_order').default(0),
    isDefault: integer('is_default').default(0),
});

export const productVariantAttributes = sqliteTable('product_variant_attributes', {
    variantId: integer('variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
    attributeId: integer('attribute_id').notNull().references(() => attributes.id, { onDelete: 'cascade' }),
}, (t) => ({
    pk: primaryKey({ columns: [t.variantId, t.attributeId] }),
}));

export const productImages = sqliteTable('product_images', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
    imageUrl: text('image_url').notNull(),
});

// جدول المنتجات الكامل
export const products = sqliteTable('products', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    nameEn: text('name_en'),
    nameKu: text('name_ku'),
    description: text('description'),
    descriptionEn: text('description_en'),
    descriptionKu: text('description_ku'),
    imageUrl: text('image_url'),
    category: text('category'),
    subCategory: text('sub_category'),
    brand: text('brand'),
    settings: text('settings'),
    isActive: integer('is_active').default(1),
    isDeleted: integer('is_deleted').default(0),
    productLink: text('product_link'),
    slug: text('slug').unique(),
    seoTitle: text('seo_title'),
    seoTitleEn: text('seo_title_en'),
    seoTitleKu: text('seo_title_ku'),
    seoDescription: text('seo_description'),
    seoDescriptionEn: text('seo_description_en'),
    seoDescriptionKu: text('seo_description_ku'),
    sortOrder: integer('sort_order').default(0),
    salesCount: integer('sales_count').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
    vendorId: integer('vendor_id').references(() => users.id, { onDelete: 'set null' }),
});

// جدول الطلبات الكامل
export const orders = sqliteTable('orders', {
    id: integer('id').primaryKey({ autoIncrement: true }),
        customerPhone: text('customer_phone').notNull().default(''),
    governorate: text('governorate'),
    landmark: text('landmark'),
    totalAmount: real('total_amount'),
    status: text('status').default('بانتظار التأكيد'),
    paymentMethod: text('payment_method'),
    notes: text('notes'),
    couponCode: text('coupon_code'),
    isRead: integer('is_read').default(0),
    fcmToken: text('fcm_token'),
    platform: text('platform').default('web'),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
    isDeleted: integer('is_deleted').default(0),
    deletedAt: text('deleted_at'),
});

// جدول بنود الطلب (تفاصيل المنتجات داخل كل طلب)
export const orderItems = sqliteTable('order_items', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'cascade' }),
    productName: text('product_name'),
    variantDetails: text('variant_details'),
    quantity: integer('quantity'),
    price: real('price'),
    variantId: integer('variant_id'),
    costPrice: real('cost_price').default(0),
});

// جدول المصروفات
export const expenses = sqliteTable('expenses', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    amount: real('amount').notNull(),
    category: text('category'),
    trackingCode: text('tracking_code'),
    note: text('note'),
    expenseDate: text('expense_date').default(sql`CURRENT_TIMESTAMP`),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول المستخدمين (المدراء)
export const users = sqliteTable('users', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    fullName: text('full_name').notNull().default(''),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').default('customer'),
    isActive: integer('is_active').default(1),
    permissions: text('permissions').default('[]'),
    phone: text('phone'),
    pageName: text('page_name'),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول بصمات الدخول (WebAuthn)
export const adminCredentials = sqliteTable('admin_credentials', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    adminId: integer('admin_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    credentialId: text('credential_id').notNull().unique(),
    publicKey: text('public_key').notNull(),
    counter: integer('counter').notNull(),
});

// جدول الأقسام
export const categories = sqliteTable('categories', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    nameEn: text('name_en'),
    nameKu: text('name_ku'),
    slug: text('slug'),
    parentId: integer('parent_id'),
    description: text('description'),
    descriptionEn: text('description_en'),
    descriptionKu: text('description_ku'),
    imageUrl: text('image_url'),
    sortOrder: integer('sort_order').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول التصنيفات (المجموعات)
export const collections = sqliteTable('collections', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    nameEn: text('name_en'),
    nameKu: text('name_ku'),
    description: text('description'),
    descriptionEn: text('description_en'),
    descriptionKu: text('description_ku'),
    imageUrl: text('image_url'),
    isActive: integer('is_active').default(1),
    sortOrder: integer('sort_order').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول ربط المنتجات بالتصنيفات
export const productCollections = sqliteTable('product_collections', {
    productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    collectionId: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
}, (t) => ({
    pk: primaryKey({ columns: [t.productId, t.collectionId] }),
}));

// جدول الإعدادات
export const settings = sqliteTable('settings', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    key: text('key').notNull().unique(),
    value: text('value'),
});

// جدول الكوبونات
export const coupons = sqliteTable('coupons', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull().unique(),
    discountType: text('discount_type').notNull(),
    discountValue: real('discount_value').notNull(),
    expiryDate: text('expiry_date'),
    usageCount: integer('usage_count').default(0),
    usageLimit: integer('usage_limit'),
    isActive: integer('is_active').default(1),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول السلات المتروكة
export const abandonedCarts = sqliteTable('abandoned_carts', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    phone: text('phone').notNull(),
    cartData: text('cart_data').notNull(),
    totalAmount: real('total_amount').default(0),
    isRecovered: integer('is_recovered').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updated_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول الأرقام المحظورة
export const blockedNumbers = sqliteTable('blocked_numbers', {
    phone: text('phone').primaryKey(),
    reason: text('reason'),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول التقييمات
export const reviews = sqliteTable('reviews', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    customerName: text('customer_name').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    imageUrl: text('image_url'),
    isApproved: integer('is_approved').default(0),
    isVerified: integer('is_verified').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});

// جدول تنبيهات المخزون المنخفض للدفعات
export const lowStockBatchAlerts = sqliteTable('low_stock_batch_alerts', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    shipmentItemId: integer('shipment_item_id').notNull().references(() => shipmentItems.id, { onDelete: 'cascade' }).unique(),
    alertedAt: text('alerted_at').default(sql`CURRENT_TIMESTAMP`),
    currentStock: integer('current_stock').notNull(), // المخزون الحالي عند إرسال التنبيه
    threshold: integer('threshold').notNull(), // الحد الأدنى للمخزون الذي تم التنبيه بناءً عليه
});

// جدول تسويات المخزن
export const inventoryAdjustments = sqliteTable('inventory_adjustments', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
    variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
    productName: text('product_name'),
    variantDetails: text('variant_details'),
    quantity: integer('quantity').notNull(),
    adjustmentType: text('adjustment_type'), // damage, personal
    reason: text('reason'),
    isRestored: integer('is_restored').default(0),
    createdAt: text('created_at').default(sql`CURRENT_TIMESTAMP`),
});