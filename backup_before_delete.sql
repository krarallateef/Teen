PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE d1_migrations(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" VALUES(1,'0000_brown_starhawk.sql','2026-05-26 06:56:22');
INSERT INTO "d1_migrations" VALUES(2,'0001_create_tables.sql','2026-05-26 06:56:23');
CREATE TABLE `attributes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`value` text NOT NULL
);
CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`amount` real NOT NULL,
	`category` text,
	`tracking_code` text,
	`note` text
);
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`total_amount` real DEFAULT 0,
	`status` text,
	`is_read` integer DEFAULT 0
);
CREATE TABLE `product_variant_attributes` (
	`variant_id` integer NOT NULL,
	`attribute_id` integer NOT NULL
);
CREATE TABLE `product_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`sku` text,
	`cost_price` real DEFAULT 0,
	`selling_price` real NOT NULL,
	`stock_quantity` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`is_deleted` integer DEFAULT 0
);
CREATE TABLE `shipment_items` (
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
CREATE TABLE `shipments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tracking_code` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE product_collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    collection_id INTEGER NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (collection_id) REFERENCES collections(id)
);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" VALUES('d1_migrations',2);
CREATE UNIQUE INDEX `shipments_tracking_code_unique` ON `shipments` (`tracking_code`);