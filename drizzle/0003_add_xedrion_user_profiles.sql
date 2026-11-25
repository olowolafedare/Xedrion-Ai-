CREATE TABLE "xedrion_user_profiles" (
  "account_id" text PRIMARY KEY NOT NULL,
  "display_name" text,
  "bio" text DEFAULT '' NOT NULL,
  "timezone" text DEFAULT 'UTC' NOT NULL,
  "locale" text DEFAULT 'en' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "xedrion_user_profiles_account_id_check" CHECK (length("xedrion_user_profiles"."account_id") between 1 and 200),
  CONSTRAINT "xedrion_user_profiles_display_name_check" CHECK ("xedrion_user_profiles"."display_name" is null or length("xedrion_user_profiles"."display_name") <= 120),
  CONSTRAINT "xedrion_user_profiles_bio_check" CHECK (length("xedrion_user_profiles"."bio") <= 500),
  CONSTRAINT "xedrion_user_profiles_timezone_check" CHECK (length("xedrion_user_profiles"."timezone") between 1 and 80),
  CONSTRAINT "xedrion_user_profiles_locale_check" CHECK (length("xedrion_user_profiles"."locale") between 2 and 16)
);
