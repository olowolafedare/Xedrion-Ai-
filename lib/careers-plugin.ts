import "server-only";

import { getDb } from "@/lib/db";
import type { AuthedUser } from "@/lib/auth-server";

/**
 * Whether a Xedrion account has added the Xedruo Careers plugin in the plugin
 * marketplace. Chat answers only use Careers data for accounts that have.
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

/**
 * The Xedruo central identity id to send to Careers, or null when this sign-in
 * can't be matched to a Careers account. Only sessions verified with Xedruo
 * central auth carry `identity`; for those, userId is the central user id that
 * Careers stores as hireuo_accounts.xedruo_identity_id. Local Google sign-ins
 * and Android gateway tokens use other ids, so personal Careers data is off for them.
 */
export function careersIdentityId(user: AuthedUser): string | null {
  return user.identity ? user.userId : null;
}
