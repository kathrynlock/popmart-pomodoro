CREATE TABLE `fate_mutation_receipts` (
	`claimed_at` integer NOT NULL,
	`expires_at` integer,
	`fingerprint` text,
	`id` text NOT NULL,
	`result` text,
	`scope` text NOT NULL,
	`status` text NOT NULL,
	PRIMARY KEY(`scope`, `id`)
);
--> statement-breakpoint
CREATE INDEX `fate_mutation_receipts_expiry` ON `fate_mutation_receipts` (`expires_at`);