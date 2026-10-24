import { NextRequest, NextResponse } from "next/server";
import { getCachedAnswer, incrementCacheHit, saveCachedAnswer } from "@/lib/answer-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Source = { title: string; url: string; snippet?: string };

function validHttpUrl(value: string) {
  try { const u = new URL(value); return u.protocol === "https:" || u.protocol === "http:"; }
  catch { return false; }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) return NextResponse.json({ error: "Enter a question to search." }, { status: 400 });
    if (query.length > 1200) return NextResponse.json({ error: "Please keep your question under 1,200 characters." }, { status: 400 });

    const cached = await getCachedAnswer(query);
    if (cached) {
      await incrementCacheHit(query);
      return NextResponse.json({ answer: cached.answer, sources: cached.sources, cached: true });
    }

    const tavilyKey = process.env.TAVILY_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;
    if (!tavilyKey || !openRouterKey) {
      return NextResponse.json({
        error: "Live search is not configured yet. Add TAVILY_API_KEY and OPENROUTER_API_KEY in Vercel Environment Variables. Supabase caching is optional until configured.",
      }, { status: 503 });
    }

    const webResponse = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: tavilyKey, query, search_depth: "advanced", max_results: 6, include_answer: false }),
      signal: AbortSignal.timeout(20000),
    });
    if (!webResponse.ok) return NextResponse.json({ error: "The web search provider could not complete the request. Please try again shortly." }, { status: 502 });
    const webData = await webResponse.json();
    const sources: Source[] = (Array.isArray(webData.results) ? webData.results : [])
      .filter((item: any) => typeof item.url === "string" && validHttpUrl(item.url))
      .map((item: any) => ({ title: String(item.title || item.url), url: item.url, snippet: String(item.content || "").slice(0, 700) }))
      .slice(0, 6);

    if (!sources.length) return NextResponse.json({ error: "No reliable web sources were returned for that question. Try rephrasing it." }, { status: 502 });

    const context = sources.map((s, i) => "[" + (i + 1) + "] " + s.title + "\nURL: " + s.url + "\n" + (s.snippet || "")).join("\n\n");
    const aiResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + openRouterKey, "Content-Type": "application/json", "HTTP-Referer": process.env.APP_URL || "https://xedrion-ai.vercel.app", "X-Title": "XEDRION AI" },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "openai/gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: "You are XEDRION AI, a worldwide AI search assistant. Answer the user's question clearly and accurately using only the supplied web-source material. Cite factual claims with bracketed source numbers such as [1] and [2]. If sources do not establish an answer, say what remains uncertain. Do not invent facts or citations. Be globally relevant; use Nigerian context only when relevant to the query." },
          { role: "user", content: "Question: " + query + "\n\nWeb sources:\n" + context + "\n\nWrite a concise but useful answer with inline numeric citations." }
        ]
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!aiResponse.ok) return NextResponse.json({ error: "The AI answer provider could not complete the request. Check the model setting or provider balance." }, { status: 502 });
    const aiData = await aiResponse.json();
    const answer = aiData.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return NextResponse.json({ error: "The AI provider returned an empty answer. Please try again." }, { status: 502 });

    await saveCachedAnswer(query, answer, sources, 24);
    return NextResponse.json({ answer, sources, cached: false });
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "The search request timed out or failed. Please try again." }, { status: 500 });
  }
}