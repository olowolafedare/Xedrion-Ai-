/* eslint-disable @typescript-eslint/no-explicit-any -- Postgres.js schema-free tagged queries need an open parameter type. */
import postgres, { type Sql } from "postgres";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cache } from "react";

type HyperdriveEnv = { HYPERDRIVE?: { connectionString: string } };

const createClient = cache((url: string): Sql<any> => postgres(url, {
  max: 1,
  fetch_types: false,
  connection: { application_name: "xedrion-ai-worker" },
}) as unknown as Sql<any>);

/**
 * Resolve the Supabase connection from Cloudflare Hyperdrive in production.
 * Local development may use SUPABASE_DATABASE_URL. Production Worker traffic
 * must use the explicitly configured Supabase Hyperdrive binding.
 */
function connectionString(): string | null {
  try {
    const { env } = getCloudflareContext();
    const hyperdrive = (env as unknown as HyperdriveEnv).HYPERDRIVE;
    if (hyperdrive?.connectionString) return hyperdrive.connectionString;
  } catch {
    // Outside a Cloudflare request context (for example local tooling).
  }

  return (
    process.env.SUPABASE_DATABASE_URL?.trim() ||
    null
  );
}

/** True when a Supabase PostgreSQL connection is available. */
export function isDbConfigured(): boolean {
  return Boolean(connectionString());
}

/**
 * Returns a parameterized Postgres.js tagged-template client.
 * Existing sql`...` call sites remain parameterized without rewriting each
 * query. Hyperdrive performs connection pooling; keep the Worker client small.
 */
export function getDb(): Sql<any> | null {
  const url = connectionString();
  if (!url) return null;
  return createClient(url);
}
