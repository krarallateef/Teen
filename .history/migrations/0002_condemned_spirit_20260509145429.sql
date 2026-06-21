CREATE TABLE IF NOT EXISTS `order_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer,
	`product_name` text,
	`variant_details` text,
	`quantity` integer,
	`price` real,
	`variant_id` integer,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_product_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`image_url` text NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_images`("id", "product_id", "image_url") SELECT "id", "product_id", "image_url" FROM `product_images`;--> statement-breakpoint
DROP TABLE `product_images`;--> statement-breakpoint
ALTER TABLE `__new_product_images` RENAME TO `product_images`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_product_variant_attributes` (
	`variant_id` integer NOT NULL,
	`attribute_id` integer NOT NULL,
	FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`attribute_id`) REFERENCES `attributes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_variant_attributes`("variant_id", "attribute_id") SELECT "variant_id", "attribute_id" FROM `product_variant_attributes`;--> statement-breakpoint
DROP TABLE `product_variant_attributes`;--> statement-breakpoint
ALTER TABLE `__new_product_variant_attributes` RENAME TO `product_variant_attributes`;--> statement-breakpoint
CREATE TABLE `__new_product_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`sku` text,
	`cost_price` real DEFAULT 0,
	`selling_price` real NOT NULL,
	`sale_price` real,
	`stock_quantity` integer NOT NULL,
	`image_url` text,
	`is_default` integer DEFAULT 0,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_variants`("id", "product_id", "sku", "cost_price", "selling_price", "sale_price", "stock_quantity", "image_url", "is_default") SELECT "id", "product_id", "sku", "cost_price", "selling_price", "sale_price", "stock_quantity", "image_url", "is_default" FROM `product_variants`;--> statement-breakpoint
DROP TABLE `product_variants`;--> statement-breakpoint
ALTER TABLE `__new_product_variants` RENAME TO `product_variants`;--> statement-breakpoint
-- CREATE UNIQUE INDEX `product_variants_sku_unique` ON `product_variants` (`sku`);--> statement-breakpoint
ALTER TABLE `orders` ADD `fcm_token` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `platform` text DEFAULT 'web';