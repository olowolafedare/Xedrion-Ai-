CREATE TABLE "xedrion_sessions" (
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
CREATE INDEX "xedrion_sessions_account_idx" ON "xedrion_sessions" USING btree ("account_id");
--> statement-breakpoint
CREATE INDEX "xedrion_sessions_expiry_idx" ON "xedrion_sessions" USING btree ("expires_at");
