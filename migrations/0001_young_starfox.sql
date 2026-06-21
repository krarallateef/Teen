CREATE TABLE IF NOT EXISTS `product_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`image_url` text NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_phone` text DEFAULT '' NOT NULL,
	`governorate` text,
	`landmark` text,
	`total_amount` real,
	`status` text DEFAULT 'بانتظار التأكيد',
	`payment_method` text,
	`notes` text,
	`coupon_code` text,
	`is_read` integer DEFAULT 0,
	`created_at` text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
INSERT INTO `__new_orders`("id", "customer_phone", "governorate", "landmark", "total_amount", "status", "payment_method", "notes", "coupon_code", "is_read", "created_at") SELECT "id", "customer_phone", "governorate", "landmark", "total_amount", "status", "payment_method", "notes", "coupon_code", "is_read", "created_at" FROM `orders`;--> statement-breakpoint
DROP TABLE `orders`;--> statement-breakpoint
ALTER TABLE `__new_orders` RENAME TO `orders`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
-- ALTER TABLE `expenses` ADD `expense_date` text DEFAULT CURRENT_TIMESTAMP;--> statement-breakpoint
-- ALTER TABLE `expenses` ADD `created_at` text DEFAULT CURRENT_TIMESTAMP;--> statement-breakpoint
-- ALTER TABLE `product_variants` ADD `sale_price` real;--> statement-breakpoint
-- ALTER TABLE `product_variants` ADD `image_url` text;--> statement-breakpoint
-- ALTER TABLE `product_variants` ADD `is_default` integer DEFAULT 0;--> statement-breakpoint
-- CREATE UNIQUE INDEX IF NOT EXISTS `product_variants_sku_unique` ON `product_variants` (`sku`);--> statement-breakpoint
-- ALTER TABLE `products` ADD `description` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `image_url` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `category` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `sub_category` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `brand` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `settings` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `is_active` integer DEFAULT 1;--> statement-breakpoint
-- ALTER TABLE `products` ADD `product_link` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `slug` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `seo_title` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `seo_description` text;--> statement-breakpoint
-- ALTER TABLE `products` ADD `created_at` text DEFAULT CURRENT_TIMESTAMP;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `products_slug_unique` ON `products` (`slug`);--> statement-breakpoint
CREATE TABLE `__new_product_variant_attributes` (
	`variant_id` integer NOT NULL,
	`attribute_id` integer NOT NULL,
	FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`attribute_id`) REFERENCES `attributes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_variant_attributes`("variant_id", "attribute_id") SELECT "variant_id", "attribute_id" FROM `product_variant_attributes`;--> statement-breakpoint
DROP TABLE `product_variant_attributes`;--> statement-breakpoint
ALTER TABLE `__new_product_variant_attributes` RENAME TO `product_variant_attributes`;