CREATE TABLE `focus_session` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`ended_at` integer NOT NULL,
	`seconds` integer NOT NULL,
	`task` text,
	PRIMARY KEY(`user_id`, `id`)
);
