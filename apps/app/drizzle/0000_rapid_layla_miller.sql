CREATE TABLE `early_trades` (
	`tx` text NOT NULL,
	`mint` text NOT NULL,
	`pool` text NOT NULL,
	`wallet` text NOT NULL,
	`kind` text NOT NULL,
	`volume_usd` real,
	`price_usd` real,
	`at` text NOT NULL,
	`sec_after_launch` integer,
	PRIMARY KEY(`tx`, `wallet`, `kind`)
);
--> statement-breakpoint
CREATE INDEX `early_trades_mint` ON `early_trades` (`mint`);--> statement-breakpoint
CREATE TABLE `job_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job` text NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`ok` integer,
	`error` text,
	`stats_json` text
);
--> statement-breakpoint
CREATE INDEX `job_runs_job` ON `job_runs` (`job`,`started_at`);--> statement-breakpoint
CREATE TABLE `launches` (
	`mint` text PRIMARY KEY NOT NULL,
	`pool` text NOT NULL,
	`dex` text,
	`launchpad` text,
	`symbol` text,
	`name` text,
	`created_at` text NOT NULL,
	`discovered_at` text NOT NULL,
	`cohort_date` text NOT NULL,
	`reserve_at_discovery` real,
	`source` text DEFAULT 'new_pools' NOT NULL,
	`sampled` integer DEFAULT false NOT NULL,
	`stage` text DEFAULT 'seen' NOT NULL,
	`due_at` text,
	`early_captures` integer DEFAULT 0 NOT NULL,
	`launch_pool` text,
	`launched_at` text,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `launches_cohort` ON `launches` (`cohort_date`);--> statement-breakpoint
CREATE INDEX `launches_stage_due` ON `launches` (`stage`,`due_at`);--> statement-breakpoint
CREATE TABLE `launchpad_daily` (
	`date` text NOT NULL,
	`launchpad` text NOT NULL,
	`tokens` integer NOT NULL,
	`fairness` real NOT NULL,
	`insider_share` real NOT NULL,
	`retail_underwater` real NOT NULL,
	`survival` real NOT NULL,
	PRIMARY KEY(`date`, `launchpad`)
);
--> statement-breakpoint
CREATE TABLE `measurements` (
	`mint` text NOT NULL,
	`horizon` text NOT NULL,
	`at` text NOT NULL,
	`reserve_usd` real,
	`price_usd` real,
	`survived` integer,
	`info_json` text,
	`sources_json` text,
	PRIMARY KEY(`mint`, `horizon`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`date` text PRIMARY KEY NOT NULL,
	`cohort_date` text NOT NULL,
	`tokens` integer NOT NULL,
	`headline` text NOT NULL,
	`json` text NOT NULL,
	`hash` text NOT NULL,
	`commit_tx` text,
	`generated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `smart_wallets` (
	`wallet` text PRIMARY KEY NOT NULL,
	`label` text,
	`wins_14d` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wallet_roles` (
	`mint` text NOT NULL,
	`wallet` text NOT NULL,
	`role` text NOT NULL,
	`confidence` real NOT NULL,
	`realized_usd` real,
	`unrealized_usd` real,
	`entry_sec` integer,
	`label` text,
	PRIMARY KEY(`mint`, `wallet`)
);
--> statement-breakpoint
CREATE INDEX `wallet_roles_wallet` ON `wallet_roles` (`wallet`);