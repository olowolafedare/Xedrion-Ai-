import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env.local on its own; load it when available (Node 20.12+).
try {
  (process as unknown as { loadEnvFile?: (path: string) => void }).loadEnvFile?.(".env.local");
} catch {
  /* .env.local is optional; the variables can also come from the shell */
}

// Migrations must use the DIRECT (non-pooler) connection string.
const url = process.env.SUPABASE_DIRECT_DATABASE_URL || process.env.DIRECT_DATABASE_URL;
if (!url) throw new Error("Set SUPABASE_DIRECT_DATABASE_URL (or DIRECT_DATABASE_URL) before running Drizzle commands.");

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
});
