import "server-only";

import { getDb } from "@/lib/db";

export async function migrateLegacyAccountData(
  legacyAccountId: string,
  canonicalAccountId: string,
) {
  if (!legacyAccountId || !canonicalAccountId || legacyAccountId === canonicalAccountId) return;
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not configured.");

  await db`
    with moved_chats as (
      update xedrion_chats
      set account_id = ${canonicalAccountId}
      where account_id = ${legacyAccountId}
      returning id
    ), moved_messages as (
      update xedrion_chat_messages
      set account_id = ${canonicalAccountId}
      where account_id = ${legacyAccountId}
      returning id
    ), moved_plugins as (
      update xedrion_plugin_connections legacy
      set account_id = ${canonicalAccountId}
      where legacy.account_id = ${legacyAccountId}
        and not exists (
          select 1
          from xedrion_plugin_connections canonical
          where canonical.account_id = ${canonicalAccountId}
            and canonical.server_url = legacy.server_url
        )
      returning id
    )
    select
      (select count(*) from moved_chats) as chats,
      (select count(*) from moved_messages) as messages,
      (select count(*) from moved_plugins) as plugins`;
}
