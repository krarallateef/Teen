CREATE TABLE `abandoned_carts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`phone` text NOT NULL,
	`cart_data` text NOT NULL,
	`total_amount` real DEFAULT 0,
	`is_recovered` integer DEFAULT 0,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE `admin_credentials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`admin_id` integer NOT NULL,
	`credential_id` text NOT NULL,
	`public_key` text NOT NULL,
	`counter` integer NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_credentials_credential_id_unique` ON `admin_credentials` (`credential_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_product_collections` (
	`product_id` integer NOT NULL,
	`collection_id` integer NOT NULL,
	PRIMARY KEY(`product_id`, `collection_id`),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_collections`("product_id", "collection_id") SELECT "product_id", "collection_id" FROM `product_collections`;--> statement-breakpoint
DROP TABLE `product_collections`;--> statement-breakpoint
ALTER TABLE `__new_product_collections` RENAME TO `product_collections`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_product_variant_attributes` (
	`variant_id` integer NOT NULL,
	`attribute_id` integer NOT NULL,
	PRIMARY KEY(`variant_id`, `attribute_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`attribute_id`) REFERENCES `attributes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_product_variant_attributes`("variant_id", "attribute_id") SELECT "variant_id", "attribute_id" FROM `product_variant_attributes`;--> statement-breakpoint
DROP TABLE `product_variant_attributes`;--> statement-breakpoint
ALTER TABLE `__new_product_variant_attributes` RENAME TO `product_variant_attributes`;--> statement-breakpoint
ALTER TABLE `attributes` ADD `value_en` text;--> statement-breakpoint
ALTER TABLE `attributes` ADD `value_ku` text;--> statement-breakpoint
ALTER TABLE `categories` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `categories` ADD `name_ku` text;--> statement-breakpoint
ALTER TABLE `categories` ADD `description_en` text;--> statement-breakpoint
ALTER TABLE `categories` ADD `description_ku` text;--> statement-breakpoint
ALTER TABLE `collections` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `collections` ADD `name_ku` text;--> statement-breakpoint
ALTER TABLE `collections` ADD `description_en` text;--> statement-breakpoint
ALTER TABLE `collections` ADD `description_ku` text;--> statement-breakpoint
ALTER TABLE `order_items` ADD `cost_price` real DEFAULT 0;--> statement-breakpoint
ALTER TABLE `orders` ADD `is_deleted` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `orders` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `products` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `products` ADD `name_ku` text;--> statement-breakpoint
ALTER TABLE `products` ADD `description_en` text;--> statement-breakpoint
ALTER TABLE `products` ADD `description_ku` text;--> statement-breakpoint
ALTER TABLE `products` ADD `seo_title_en` text;--> statement-breakpoint
ALTER TABLE `products` ADD `seo_title_ku` text;--> statement-breakpoint
ALTER TABLE `products` ADD `seo_description_en` text;--> statement-breakpoint
ALTER TABLE `products` ADD `seo_description_ku` text;--> statement-breakpoint
ALTER TABLE `properties` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `properties` ADD `name_ku` text;