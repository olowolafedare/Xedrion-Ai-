import { createClient } from "@supabase/supabase-js";

export type CachedAnswer = {
  query_key: string;
  query_text: string;
  answer: string;
  sources: Array<{ title: string; url: string; snippet?: string }>;
  created_at: string;
  expires_at: string;
};

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function normalizeQuery(query: string) {
  return query.trim().toLocaleLowerCase().replace(/\s+/g, " ").normalize("NFKC");
}

export async function getCachedAnswer(query: string): Promise<CachedAnswer | null> {
  const db = getSupabase();
  if (!db) return null;
  const key = normalizeQuery(query);
  const { data, error } = await db.from("answer_cache")
    .select("query_key,query_text,answer,sources,created_at,expires_at")
    .eq("query_key", key)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error || !data) return null;
  return data as CachedAnswer;
}

export async function saveCachedAnswer(query: string, answer: string, sources: CachedAnswer["sources"], ttlHours = 24) {
  const db = getSupabase();
  if (!db) return;
  const now = new Date();
  const expires = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
  const row = {
    query_key: normalizeQuery(query),
    query_text: query.trim(),
    answer,
    sources,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
    hits: 0,
  };
  const { error } = await db.from("answer_cache").upsert(row, { onConflict: "query_key" });
  if (error) console.error("Could not save answer cache:", error.message);
}

export async function incrementCacheHit(query: string) {
  const db = getSupabase();
  if (!db) return;
  const { error } = await db.rpc("increment_answer_cache_hit", { query_key_input: normalizeQuery(query) });
  if (error) console.error("Could not increment cache hit:", error.message);
}