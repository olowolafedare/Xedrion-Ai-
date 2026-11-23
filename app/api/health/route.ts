import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getXedrionModelConfigs } from "@/lib/model-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDb();
  // Report the actual configured provider order instead of hard-coding model names.
  // This is configuration visibility, not a live credential/provider connectivity test.
  const modelConfigs = getXedrionModelConfigs();
  const aiProviders = modelConfigs.map((config) => config.provider);
  const aiConfigured = modelConfigs.length > 0;
  const selfHostedModelConfigured = aiProviders.includes("self_hosted");
  const openRouterBackupConfigured = aiProviders.includes("openrouter");
  const geminiBackupConfigured = aiProviders.includes("gemini");
  const modelProvider = aiProviders.length
    ? aiProviders.map((provider, index) => index === 0 ? provider + "_primary" : provider + "_fallback").join("_then_")
    : "not_configured";
  const langSearchConfigured = Boolean(process.env.LANGSEARCH_API_KEY);

  const baseServices = {
    aiConfigured,
    selfHostedModelConfigured,
    openRouterBackupConfigured,
    geminiBackupConfigured,
    aiProviders,
    aiConnectivity: "not_checked",
    modelProvider,
    webSearchConfigured: langSearchConfigured,
  };

  if (!sql) {
    return NextResponse.json({
      status: "degraded",
      hosting: "cloudflare",
      services: { ...baseServices, database: "not_configured" },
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
    const status = databaseOk && aiConfigured ? "ok" : "degraded";

    return NextResponse.json({
      status,
      hosting: "cloudflare",
      services: {
        ...baseServices,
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
      services: { ...baseServices, database: "error" },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }
}
