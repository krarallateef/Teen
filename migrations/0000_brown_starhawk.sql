CREATE TABLE IF NOT EXISTS `attributes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`amount` real NOT NULL,
	`category` text,
	`tracking_code` text,
	`note` text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`total_amount` real DEFAULT 0,
	`status` text,
	`is_read` integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `product_variant_attributes` (
	`variant_id` integer NOT NULL,
	`attribute_id` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `product_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`sku` text,
	`cost_price` real DEFAULT 0,
	`selling_price` real NOT NULL,
	`stock_quantity` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`is_deleted` integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `shipment_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`shipment_id` integer NOT NULL,
	`variant_id` integer,
	`quantity` integer DEFAULT 0,
	`sold_quantity` integer DEFAULT 0,
	`cost_price` real DEFAULT 0,
	`selling_price` real DEFAULT 0,
	`created_at` text DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `shipments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tracking_code` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `shipments_tracking_code_unique` ON `shipments` (`tracking_code`);