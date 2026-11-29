CREATE TABLE "xedrion_plugin_oauth_connections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" text NOT NULL,
  "provider" text NOT NULL,
  "provider_user_id" text NOT NULL,
  "email" text,
  "display_name" text,
  "access_token_encrypted" text NOT NULL,
  "refresh_token_encrypted" text,
  "token_expires_at" timestamp with time zone,
  "scopes" text[] DEFAULT '{}'::text[] NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "xedrion_plugin_oauth_account_provider_key" UNIQUE("account_id","provider"),
  CONSTRAINT "xedrion_plugin_oauth_account_check" CHECK (length("account_id") between 1 and 200),
  CONSTRAINT "xedrion_plugin_oauth_provider_check" CHECK ("provider" in ('github', 'google-drive'))
);
--> statement-breakpoint
CREATE INDEX "xedrion_plugin_oauth_account_idx" ON "xedrion_plugin_oauth_connections" USING btree ("account_id", "provider");
