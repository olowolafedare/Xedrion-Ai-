import { defineConfig } from "drizzle-kit";

// Load the local environment file when available (Node 20.12+).
try {
  (process as unknown as { loadEnvFile?: (path: string) => void }).loadEnvFile?.(".env.local");
} catch {
  // .env.local is optional; CI and deployment provide environment variables.
}

// Schema migrations target Supabase directly. Runtime traffic uses Cloudflare Hyperdrive.
const url = process.env.SUPABASE_DIRECT_DATABASE_URL;
if (!url) throw new Error("Set SUPABASE_DIRECT_DATABASE_URL before running Drizzle commands.");

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
});
