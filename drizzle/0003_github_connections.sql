CREATE TABLE IF NOT EXISTS "xedrion_github_connections" (
  "account_id" text PRIMARY KEY NOT NULL,
  "github_user_id" text NOT NULL,
  "github_login" text NOT NULL,
  "token_encrypted" text NOT NULL,
  "scopes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "xedrion_github_connections_account_id_check" CHECK (length("account_id") between 1 and 200)
);
