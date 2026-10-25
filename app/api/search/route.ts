import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getCachedAnswer, incrementCacheHit, saveCachedAnswer } from "@/lib/answer-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Source = { title: string; url: string; snippet?: string };
type ConversationTurn = { role: "user" | "assistant"; content: string };
function cleanAnswerText(value: string) {
  const cleaned = value
    .replace(/\*\*(.*?)\*\*/gs, "$1")
    .replace(/__(.*?)__/gs, "$1")
    .replace(/~~(.*?)~~/gs, "$1")
    .replace(/`{1,3}/g, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*]{1,3}\s+/gm, "• ")
    .replace(/^\s*[-_]{3,}\s*$/gm, "")
    .replace(/[ \t]*([*_#]{1,})[ \t]*/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const paragraphs = cleaned.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  if (paragraphs.length <= 4) return paragraphs.join("\n\n");
  return [...paragraphs.slice(0, 3), paragraphs.slice(3).join(" ")].join("\n\n");
}
function isConversationTurn(value: unknown): value is { role: "user" | "assistant"; content: string } {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (item.role === "user" || item.role === "assistant") && typeof item.content === "string";
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    const input = body as Record<string, unknown>;
    const query = typeof input.query === "string" ? input.query.trim() : "";
    const conversation: ConversationTurn[] = Array.isArray(input.conversation) ? input.conversation.filter(isConversationTurn).slice(-16).map((m) => ({ role: m.role, content: m.content.slice(0, 6000) })) : [];
    if (!query) return NextResponse.json({ error: "Enter a question to search." }, { status: 400 });
    if (query.length > 1200) return NextResponse.json({ error: "Please keep your question under 1,200 characters." }, { status: 400 });

    // Use Freesea for fresh worldwide web search; fall back to Xedrion's owned index if unavailable.
    const freeseaKey = process.env.FREESEA_API_KEY;
    if (freeseaKey) {
      try {
        const liveSearchResponse = await fetch("https://freesea.dev/v1/search", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + freeseaKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query: query.slice(0, 400), max_results: 8 }),
          signal: AbortSignal.timeout(15000),
        });
        if (liveSearchResponse.ok) {
          const searchData = await liveSearchResponse.json() as Record<string, unknown>;
          const rawResults = Array.isArray(searchData.results)
            ? searchData.results as Record<string, unknown>[]
            : Array.isArray(searchData.web)
              ? searchData.web as Record<string, unknown>[]
              : Array.isArray(searchData.organic_results)
                ? searchData.organic_results as Record<string, unknown>[]
                : [];
          const sources: Source[] = rawResults.map((item) => {
            const url = typeof item.url === "string" ? item.url : typeof item.link === "string" ? item.link : "";
            const baseTitle = typeof item.title === "string" ? item.title : url;
            const title = item.type === "sponsored" ? "[Sponsored] " + baseTitle : baseTitle;
            const snippet = typeof item.snippet === "string"
              ? item.snippet
              : typeof item.description === "string"
                ? item.description
                : typeof item.content === "string"
                  ? item.content
                  : "";
            return { title, url, snippet: snippet.slice(0, 700) };
          }).filter((item) => /^https?:\/\//i.test(item.url)).slice(0, 8);

          if (sources.length) {
            const groqKey = process.env.GROQ_API_KEY;
            if (!groqKey) {
              return NextResponse.json({
                answer: "I found fresh web results. Open the source links below to review the information.",
                sources,
                cached: false,
                answerMode: "live_search_results",
              });
            }
            const context = sources.map((source, index) =>
              "[" + (index + 1) + "] " + source.title + "\nURL: " + source.url + "\n" + (source.snippet || "")
            ).join("\n\n");
            const answerResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
              method: "POST",
              headers: { "Authorization": "Bearer " + groqKey, "Content-Type": "application/json" },
              body: JSON.stringify({
                model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
                temperature: 0.2,
                messages: [
                  {
                    role: "system",
                    content: "You are XEDRION AI, a worldwide search assistant. Answer using the supplied fresh web results. Cite factual claims with bracketed source numbers like [1] and [2]. Never invent citations or facts not supported by the results. If sources conflict or do not establish an answer, say so. Use concise plain text and useful bullets when appropriate.",
                  },
                  ...conversation,
                  { role: "user", content: "Latest question: " + query + "\n\nFresh web results:\n" + context + "\n\nAnswer clearly with inline numeric citations." },
                ],
              }),
              signal: AbortSignal.timeout(25000),
            });
            if (answerResponse.ok) {
              const answerData = await answerResponse.json() as { choices?: Array<{ message?: { content?: string } }> };
              const liveAnswer = answerData.choices?.[0]?.message?.content;
              if (typeof liveAnswer === "string" && liveAnswer.trim()) {
                return NextResponse.json({ answer: cleanAnswerText(liveAnswer.trim()), sources, cached: false, answerMode: "live_web" });
              }
            } else {
              console.error("Groq live-search answer failed with status", answerResponse.status);
            }
            return NextResponse.json({
              answer: "I found fresh web results, but couldn't generate a synthesized answer just now. Review the source links below.",
              sources,
              cached: false,
              answerMode: "live_search_results",
            });
          }
        } else {
          console.error("Freesea live search failed with status", liveSearchResponse.status);
        }
      } catch (liveSearchError) {
        console.error("Freesea live search request failed:", liveSearchError);
      }
      // If Freesea is unavailable or returns no usable results, use Xedrion's owned index below.
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({
        error: "Xedrion's own search index is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then run the owned-search-index SQL migration in Supabase.",
      }, { status: 503 });
    }

    // Version the cache key so older answers from the previous third-party search backend are never reused.
    const cacheQuery = "xedrion-owned-index-v1: " + query;
    const cached = conversation.length ? null : await getCachedAnswer(cacheQuery);
    if (cached) {
      await incrementCacheHit(cacheQuery);
      return NextResponse.json({ answer: cleanAnswerText(cached.answer), sources: cached.sources, cached: true });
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

    const groqKey = process.env.GROQ_API_KEY;

    // If the owned index has no matches, still return a useful AI answer.
    // Be transparent that this fallback is model knowledge, not live-web-verified search.
    if (!sources.length) {
      if (!groqKey) {
        return NextResponse.json({
          error: "Xedrion's index is still building and GROQ_API_KEY is not configured for the answer fallback.",
        }, { status: 503 });
      }

      const fallbackResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": "Bearer " + groqKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: "You are XEDRION AI, a worldwide assistant. Answer accurately and concisely. Use at most four short paragraphs, with a smart summary first. For advice, answer directly without long explanations. For reports, files, or long prompts, give a 1–3 sentence summary unless the user explicitly asks for detail. Use clean plain text and simple bullets only when useful; do not emit raw Markdown markup such as **, __, backticks, or raw heading markers. Do not claim you searched the web or cite sources that were not provided. For current or fast-changing facts, clearly state uncertainty and recommend checking an official source. Do not mention internal indexes or APIs.",
            },
            ...conversation,
            { role: "user", content: query },
          ],
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!fallbackResponse.ok) {
        console.error("Groq fallback request failed with status", fallbackResponse.status);
        return NextResponse.json({
          error: "Xedrion's live index has no matching pages yet, and the AI fallback failed. Check GROQ_API_KEY and Groq usage limits.",
        }, { status: 502 });
      }

      const fallbackData = await fallbackResponse.json();
      const fallbackAnswer = fallbackData.choices?.[0]?.message?.content;
      if (typeof fallbackAnswer !== "string" || !fallbackAnswer.trim()) {
        return NextResponse.json({ error: "The AI fallback returned an empty answer. Please try again." }, { status: 502 });
      }

      return NextResponse.json({
        answer: cleanAnswerText(fallbackAnswer.trim()),
        sources: [],
        cached: false,
        message: "AI answer from model knowledge — live web sources were not available for this question yet.",
        answerMode: "ai_fallback",
      });
    }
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
            content: "You are XEDRION AI, a worldwide AI search assistant. Answer using only the supplied pages from Xedrion's own search index. Cite factual claims with bracketed source numbers such as [1] and [2]. If the pages do not establish an answer, say what remains uncertain. Never invent facts or citations. Be globally relevant; use Nigerian context only when relevant. Use at most four short paragraphs, with a smart summary first. For advice, answer directly without long explanations. For reports, files, or long prompts, give a 1–3 sentence summary unless the user explicitly asks for detail. Use clean plain text and simple bullets; do not output raw Markdown markers like **, __, backticks, or raw heading markers.",
          },
          ...conversation,
          {
            role: "user",
            content: "Use the previous conversation for context and answer the latest user message. Latest question: " + query + "\n\nPages from Xedrion's own index:\n" + context + "\n\nWrite a clear, useful answer with inline numeric citations.",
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
    return NextResponse.json({ answer: cleanAnswerText(answer), sources, cached: false });
  } catch (error) {
    console.error("Owned search API error:", error);
    return NextResponse.json({ error: "The search request timed out or failed. Please try again." }, { status: 500 });
  }
}
