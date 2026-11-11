import { getDb } from "@/lib/db";

export type CachedAnswer = {
  query_key: string;
  query_text: string;
  answer: string;
  sources: Array<{ title: string; url: string; snippet?: string }>;
  created_at: string;
  expires_at: string;
};

export function normalizeQuery(query: string) {
  return query.trim().toLocaleLowerCase().replace(/\s+/g, " ").normalize("NFKC");
}

export async function getCachedAnswer(query: string): Promise<CachedAnswer | null> {
  const sql = getDb();
  if (!sql) return null;
  try {
    const rows = await sql`
      select query_key, query_text, answer, sources, created_at, expires_at
      from answer_cache
      where query_key = ${normalizeQuery(query)} and expires_at > now()
      limit 1`;
    return (rows[0] as CachedAnswer | undefined) ?? null;
  } catch (error) {
    console.error("Could not read answer cache:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function saveCachedAnswer(query: string, answer: string, sources: CachedAnswer["sources"], ttlHours = 24) {
  const sql = getDb();
  if (!sql) return;
  try {
    await sql`
      insert into answer_cache (query_key, query_text, answer, sources, created_at, expires_at, hits)
      values (
        ${normalizeQuery(query)}, ${query.trim()}, ${answer}, ${JSON.stringify(sources)}::jsonb,
        now(), now() + (${ttlHours}::int * interval '1 hour'), 0
      )
      on conflict (query_key) do update set
        query_text = excluded.query_text,
        answer = excluded.answer,
        sources = excluded.sources,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at,
        hits = 0`;
  } catch (error) {
    console.error("Could not save answer cache:", error instanceof Error ? error.message : error);
  }
}

export async function incrementCacheHit(query: string) {
  const sql = getDb();
  if (!sql) return;
  try {
    await sql`
      update answer_cache set hits = hits + 1
      where query_key = ${normalizeQuery(query)} and expires_at > now()`;
  } catch (error) {
    console.error("Could not increment cache hit:", error instanceof Error ? error.message : error);
  }
}
