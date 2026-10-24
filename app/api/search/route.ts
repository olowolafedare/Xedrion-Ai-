import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getCachedAnswer, incrementCacheHit, saveCachedAnswer } from "@/lib/answer-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Source = { title: string; url: string; snippet?: string };

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) return NextResponse.json({ error: "Enter a question to search." }, { status: 400 });
    if (query.length > 1200) return NextResponse.json({ error: "Please keep your question under 1,200 characters." }, { status: 400 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({
        error: "Xedrion's own search index is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then run the owned-search-index SQL migration in Supabase.",
      }, { status: 503 });
    }

    // Version the cache key so older answers from the previous third-party search backend are never reused.
    const cacheQuery = "xedrion-owned-index-v1: " + query;
    const cached = await getCachedAnswer(cacheQuery);
    if (cached) {
      await incrementCacheHit(cacheQuery);
      return NextResponse.json({ answer: cached.answer, sources: cached.sources, cached: true });
    }

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: indexedRows, error: searchError } = await db.rpc("search_web_pages", {
      search_query: query,
      result_limit: 8,
    });
    if (searchError) {
      console.error("Owned index search failed:", searchError.message);
      return NextResponse.json({
        error: "Xedrion's search index is not ready. Run supabase/migrations/202610240002_owned_search_index.sql in the Xedrion AI Supabase project.",
      }, { status: 503 });
    }

    type IndexedRow = { url?: unknown; title?: unknown; snippet?: unknown; description?: unknown };
    const rows = (Array.isArray(indexedRows) ? indexedRows : []) as IndexedRow[];
    const sources: Source[] = rows
      .filter((row) => typeof row.url === "string" && /^https?:\/\//i.test(row.url))
      .map((row) => ({
        title: typeof row.title === "string" && row.title ? row.title : row.url as string,
        url: row.url as string,
        snippet: (typeof row.snippet === "string" ? row.snippet : typeof row.description === "string" ? row.description : "").slice(0, 700),
      }));

    if (!sources.length) {
      return NextResponse.json({
        answer: "Xedrion AI's own search index does not have matching pages for this question yet. We are building the index by crawling publicly accessible websites. Try again after more pages have been indexed.",
        sources: [],
        cached: false,
        message: "No third-party search API was used. The next step is to crawl public seed websites into Xedrion's index.",
      });
    }

    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      return NextResponse.json({
        error: "Search results were found in Xedrion's own index, but AI answers are not configured. Add GROQ_API_KEY in Vercel.",
      }, { status: 503 });
    }

    const context = sources.map((source, index) =>
      "[" + (index + 1) + "] " + source.title + "\nURL: " + source.url + "\n" + (source.snippet || "")
    ).join("\n\n");

    const aiResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + groqKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: "You are XEDRION AI, a worldwide AI search assistant. Answer using only the supplied pages from Xedrion's own search index. Cite factual claims with bracketed source numbers such as [1] and [2]. If the indexed pages do not establish an answer, say what remains uncertain. Never invent facts or citations. Be globally relevant; use Nigerian context only when relevant.",
          },
          {
            role: "user",
            content: "Question: " + query + "\n\nPages from Xedrion's own index:\n" + context + "\n\nWrite a clear, useful answer with inline numeric citations.",
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!aiResponse.ok) {
      console.error("Groq answer request failed with status", aiResponse.status);
      return NextResponse.json({ error: "Groq could not generate the answer. Check GROQ_API_KEY, GROQ_MODEL, and your Groq usage limits." }, { status: 502 });
    }

    const aiData = await aiResponse.json();
    const answer = aiData.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "Groq returned an empty answer. Please try again." }, { status: 502 });
    }

    await saveCachedAnswer(cacheQuery, answer, sources, 24);
    return NextResponse.json({ answer, sources, cached: false });
  } catch (error) {
    console.error("Owned search API error:", error);
    return NextResponse.json({ error: "The search request timed out or failed. Please try again." }, { status: 500 });
  }
}
