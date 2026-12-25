CREATE TABLE `owned_box` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`color` integer NOT NULL,
	`figure` text,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE `shelf` (
	`user_id` text PRIMARY KEY NOT NULL,
	`displayed` text NOT NULL
);
