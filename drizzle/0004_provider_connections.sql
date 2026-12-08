CREATE TABLE IF NOT EXISTS "xedrion_provider_connections" (
  "account_id" text NOT NULL,
  "provider" text NOT NULL,
  "provider_user_id" text NOT NULL,
  "display_name" text NOT NULL,
  "access_token_encrypted" text NOT NULL,
  "refresh_token_encrypted" text,
  "expires_at" timestamp with time zone,
  "scopes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "xedrion_provider_connections_pk" PRIMARY KEY ("account_id", "provider"),
  CONSTRAINT "xedrion_provider_connections_provider_check" CHECK ("provider" in ('google', 'figma')),
  CONSTRAINT "xedrion_provider_connections_account_id_check" CHECK (length("account_id") between 1 and 200)
);
CREATE INDEX IF NOT EXISTS "xedrion_provider_connections_provider_idx" ON "xedrion_provider_connections" ("provider", "updated_at");
