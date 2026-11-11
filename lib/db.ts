import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

type Sql = NeonQueryFunction<false, false>;

let client: Sql | null = null;

/** True when a Neon connection string is configured. */
export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Returns a tagged-template SQL function bound to DATABASE_URL, or null when
 * the database is not configured. Always pass values through the template
 * (sql`... ${value}`) so they are sent as bound parameters; never build SQL
 * by string concatenation.
 */
export function getDb(): Sql | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!client) client = neon(url);
  return client;
}
