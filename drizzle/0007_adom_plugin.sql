CREATE TABLE IF NOT EXISTS "xedrion_adom_plugin" (
	"account_id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xedrion_adom_plugin_account_id_check" CHECK (length("xedrion_adom_plugin"."account_id") between 1 and 200)
);
