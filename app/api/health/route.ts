import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const selfHostedModelConfigured = Boolean(process.env.XEDRION_MODEL_BASE_URL);
  const groqConfigured = Boolean(process.env.GROQ_API_KEY);
  const openRouterBackupConfigured = Boolean(process.env.OPENROUTER_API_KEY);
  const geminiBackupConfigured = Boolean(process.env.GEMINI_API_KEY);
  const aiConfigured = selfHostedModelConfigured || groqConfigured || openRouterBackupConfigured || geminiBackupConfigured;
  const modelProvider = groqConfigured && openRouterBackupConfigured && geminiBackupConfigured
    ? "groq_primary_qwen_backup_gemini_third"
    : groqConfigured && openRouterBackupConfigured
      ? "groq_primary_openrouter_backup"
      : groqConfigured && geminiBackupConfigured
        ? "groq_primary_gemini_backup"
        : groqConfigured
          ? "groq_primary"
          : openRouterBackupConfigured
            ? "openrouter_only"
            : geminiBackupConfigured
              ? "gemini_only"
              : selfHostedModelConfigured
                ? "self_hosted"
                : "not_configured";
  const langSearchConfigured = Boolean(process.env.LANGSEARCH_API_KEY);

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({
      status: "degraded",
      hosting: "vercel",
      services: { aiConfigured, modelProvider, selfHostedModelConfigured, openRouterBackupConfigured, geminiBackupConfigured, webSearchConfigured: langSearchConfigured, database: "not_configured" },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }

  try {
    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const [pages, cache, chats, messages, crawlQueue, feedback, evaluations] = await Promise.all([
      db.from("web_pages").select("url", { count: "exact", head: true }),
      db.from("answer_cache").select("query_key", { count: "exact", head: true }),
      db.from("xedrion_chats").select("id", { count: "exact", head: true }),
      db.from("xedrion_chat_messages").select("id", { count: "exact", head: true }),
      db.from("crawl_queue").select("id", { count: "exact", head: true }),
      db.from("xedrion_ai_feedback").select("id", { count: "exact", head: true }),
      db.from("xedrion_ai_feedback_evaluations").select("id", { count: "exact", head: true }),
    ]);

    const databaseOk = !pages.error && !cache.error && !chats.error && !messages.error &&
      !crawlQueue.error && !feedback.error && !evaluations.error;
    const status = databaseOk && aiConfigured ? "ok" : "degraded";

    return NextResponse.json({
      status,
      hosting: "vercel",
      services: {
        aiConfigured,
        modelProvider,
        selfHostedModelConfigured,
        webSearchConfigured: langSearchConfigured,
        database: databaseOk ? "ok" : "error",
        feedbackLoopConfigured: !feedback.error && !evaluations.error,
        answerCache: cache.error ? "error" : "ok",
        chatHistory: chats.error || messages.error ? "error" : "ok",
        crawlQueue: crawlQueue.error ? "error" : "ok",
      },
      metrics: {
        indexedPages: pages.count ?? null,
        cachedAnswers: cache.count ?? null,
        savedChats: chats.count ?? null,
        savedMessages: messages.count ?? null,
        crawlQueueItems: crawlQueue.count ?? null,
        feedbackItems: feedback.count ?? null,
        evaluationReports: evaluations.count ?? null,
      },
      timestamp: new Date().toISOString(),
    }, { status: status === "ok" ? 200 : 503 });
  } catch {
    return NextResponse.json({
      status: "degraded",
      hosting: "vercel",
      services: { aiConfigured, modelProvider, selfHostedModelConfigured, openRouterBackupConfigured, webSearchConfigured: langSearchConfigured, database: "error" },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }
}
