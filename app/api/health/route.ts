import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDb();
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
  const centralAuthConfigured = Boolean(
    process.env.XEDRUO_CENTRAL_AUTH_URL &&
    process.env.XEDRUO_CENTRAL_AUTH_API_KEY &&
    process.env.XEDRION_SESSION_ENCRYPTION_KEY,
  );
  const crawlerConfigured = Boolean(
    process.env.CRON_SECRET && process.env.XEDRION_CRAWL_SECRET,
  );

  if (!sql) {
    return NextResponse.json({
      status: "degraded",
      hosting: "cloudflare",
      services: {
        aiConfigured,
        modelProvider,
        selfHostedModelConfigured,
        openRouterBackupConfigured,
        geminiBackupConfigured,
        webSearchConfigured: langSearchConfigured,
        centralAuth: centralAuthConfigured ? "configured" : "not_configured",
        crawler: crawlerConfigured ? "configured" : "not_configured",
        database: "not_configured",
      },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }

  try {
    const count = async (query: Promise<Array<Record<string, unknown>>>) => {
      try {
        const rows = await query;
        return { count: Number(rows[0]?.n ?? 0), error: false };
      } catch {
        return { count: null as number | null, error: true };
      }
    };
    const [pages, cache, crawlQueue, feedback, evaluations] = await Promise.all([
      count(sql`select count(*)::int as n from web_pages`),
      count(sql`select count(*)::int as n from answer_cache`),
      count(sql`select count(*)::int as n from crawl_queue`),
      count(sql`select count(*)::int as n from xedrion_ai_feedback`),
      count(sql`select count(*)::int as n from xedrion_ai_feedback_evaluations`),
    ]);

    // Chat history is handled by the auth layer and is not checked here.
    const databaseOk = !pages.error && !cache.error && !crawlQueue.error &&
      !feedback.error && !evaluations.error;
    const status = databaseOk && aiConfigured && centralAuthConfigured && crawlerConfigured ? "ok" : "degraded";

    return NextResponse.json({
      status,
      hosting: "cloudflare",
      services: {
        aiConfigured,
        modelProvider,
        selfHostedModelConfigured,
        webSearchConfigured: langSearchConfigured,
        centralAuth: centralAuthConfigured ? "configured" : "not_configured",
        crawler: crawlerConfigured ? "configured" : "not_configured",
        database: databaseOk ? "ok" : "error",
        feedbackLoopConfigured: !feedback.error && !evaluations.error,
        answerCache: cache.error ? "error" : "ok",
        chatHistory: "owner_scoped",
        crawlQueue: crawlQueue.error ? "error" : "ok",
      },
      metrics: {
        indexedPages: pages.count ?? null,
        cachedAnswers: cache.count ?? null,
        crawlQueueItems: crawlQueue.count ?? null,
        feedbackItems: feedback.count ?? null,
        evaluationReports: evaluations.count ?? null,
      },
      timestamp: new Date().toISOString(),
    }, { status: status === "ok" ? 200 : 503 });
  } catch {
    return NextResponse.json({
      status: "degraded",
      hosting: "cloudflare",
      services: {
        aiConfigured,
        modelProvider,
        selfHostedModelConfigured,
        openRouterBackupConfigured,
        geminiBackupConfigured,
        webSearchConfigured: langSearchConfigured,
        centralAuth: centralAuthConfigured ? "configured" : "not_configured",
        crawler: crawlerConfigured ? "configured" : "not_configured",
        database: "error",
      },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }
}
