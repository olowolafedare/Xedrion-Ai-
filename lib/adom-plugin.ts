import "server-only";

import { getDb } from "@/lib/db";

/**
 * Whether a Xedrion account has added the Adom Global Commerce plugin in the plugin
 * marketplace. Chat only searches Adom for accounts that have.
 */

export async function isAdomPluginAdded(accountId: string): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;
  try {
    const rows = await sql`select 1 from xedrion_adom_plugin where account_id = ${accountId} limit 1`;
    return rows.length > 0;
  } catch (error) {
    // Table missing (migration not applied) or database error: treat as not added.
    console.error("Could not read Adom Global Commerce plugin state:", error instanceof Error ? error.message : error);
    return false;
  }
}

export async function addAdomPlugin(accountId: string): Promise<void> {
  const sql = getDb();
  if (!sql) throw new Error("Plugins are temporarily unavailable. Please try again later.");
  await sql`insert into xedrion_adom_plugin (account_id) values (${accountId})
    on conflict (account_id) do update set updated_at = now()`;
}

export async function removeAdomPlugin(accountId: string): Promise<void> {
  const sql = getDb();
  if (!sql) throw new Error("Plugins are temporarily unavailable. Please try again later.");
  await sql`delete from xedrion_adom_plugin where account_id = ${accountId}`;
}

