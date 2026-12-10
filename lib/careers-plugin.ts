import "server-only";

import { getDb } from "@/lib/db";

/**
 * Whether a Xedrion account has added the Xedruo Careers plugin in the plugin
 * marketplace. Chat only searches Xedruo Careers for accounts that have.
 */

export async function isCareersPluginAdded(accountId: string): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;
  try {
    const rows = await sql`select 1 from xedrion_careers_plugin where account_id = ${accountId} limit 1`;
    return rows.length > 0;
  } catch (error) {
    // Table missing (migration not applied) or database error: treat as not added.
    console.error("Could not read Xedruo Careers plugin state:", error instanceof Error ? error.message : error);
    return false;
  }
}

export async function addCareersPlugin(accountId: string): Promise<void> {
  const sql = getDb();
  if (!sql) throw new Error("Plugins are temporarily unavailable. Please try again later.");
  await sql`insert into xedrion_careers_plugin (account_id) values (${accountId})
    on conflict (account_id) do update set updated_at = now()`;
}

export async function removeCareersPlugin(accountId: string): Promise<void> {
  const sql = getDb();
  if (!sql) throw new Error("Plugins are temporarily unavailable. Please try again later.");
  await sql`delete from xedrion_careers_plugin where account_id = ${accountId}`;
}

