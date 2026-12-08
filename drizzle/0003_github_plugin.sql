CREATE TABLE IF NOT EXISTS "xedrion_github_connections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" text NOT NULL,
  "github_login" text NOT NULL,
  "github_user_id" text NOT NULL,
  "avatar_url" text,
  "access_token_encrypted" text NOT NULL,
  "scopes" text NOT NULL DEFAULT '',
  "connected_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "xedrion_github_connections_account_id_check" CHECK (length("account_id") between 1 and 200),
  CONSTRAINT "xedrion_github_connections_account_unique" UNIQUE ("account_id")
);
CREATE INDEX IF NOT EXISTS "xedrion_github_connections_account_idx" ON "xedrion_github_connections" ("account_id");
