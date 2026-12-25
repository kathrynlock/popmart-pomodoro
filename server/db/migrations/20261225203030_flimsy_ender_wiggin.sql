CREATE TABLE `push_subscription` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`auth` text NOT NULL,
	`p256dh` text NOT NULL,
	`saved_at` integer NOT NULL,
	`session_id` text NOT NULL,
	`user_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `push_subscription_user` ON `push_subscription` (`user_id`);