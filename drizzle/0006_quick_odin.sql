CREATE TABLE IF NOT EXISTS "xedrion_careers_plugin" (
	"account_id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xedrion_careers_plugin_account_id_check" CHECK (length("xedrion_careers_plugin"."account_id") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "xedrion_github_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"github_login" text NOT NULL,
	"github_user_id" text NOT NULL,
	"avatar_url" text,
	"access_token_encrypted" text NOT NULL,
	"scopes" text DEFAULT '' NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xedrion_github_connections_account_unique" UNIQUE("account_id"),
	CONSTRAINT "xedrion_github_connections_account_id_check" CHECK (length("xedrion_github_connections"."account_id") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "xedrion_provider_connections" (
	"account_id" text NOT NULL,
	"provider" text NOT NULL,
	"provider_user_id" text NOT NULL,
	"display_name" text NOT NULL,
	"access_token_encrypted" text NOT NULL,
	"refresh_token_encrypted" text,
	"expires_at" timestamp with time zone,
	"scopes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xedrion_provider_connections_account_id_check" CHECK (length("xedrion_provider_connections"."account_id") between 1 and 200),
	CONSTRAINT "xedrion_provider_connections_provider_check" CHECK ("xedrion_provider_connections"."provider" in ('google', 'figma'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "xedrion_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"auth_mode" text NOT NULL,
	"session_token_hash" text NOT NULL,
	"access_token_encrypted" text,
	"refresh_token_encrypted" text,
	"access_token_expires_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xedrion_sessions_session_token_hash_unique" UNIQUE("session_token_hash"),
	CONSTRAINT "xedrion_sessions_account_id_check" CHECK (length("xedrion_sessions"."account_id") between 1 and 200),
	CONSTRAINT "xedrion_sessions_auth_mode_check" CHECK ("xedrion_sessions"."auth_mode" in ('central_auth', 'local_application_google'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "xedrion_github_connections_account_idx" ON "xedrion_github_connections" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "xedrion_provider_connections_provider_idx" ON "xedrion_provider_connections" USING btree ("provider","updated_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "xedrion_sessions_account_idx" ON "xedrion_sessions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "xedrion_sessions_expiry_idx" ON "xedrion_sessions" USING btree ("expires_at");