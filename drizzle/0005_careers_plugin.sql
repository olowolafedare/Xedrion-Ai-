CREATE TABLE IF NOT EXISTS "xedrion_careers_plugin" (
  "account_id" text PRIMARY KEY NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "xedrion_careers_plugin_account_id_check" CHECK (length("account_id") between 1 and 200)
);
