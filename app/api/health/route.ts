import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const groqConfigured = Boolean(process.env.GROQ_API_KEY);
  const langSearchConfigured = Boolean(process.env.LANGSEARCH_API_KEY);

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({
      status: "degraded",
      hosting: "vercel",
      services: { aiConfigured: groqConfigured, webSearchConfigured: langSearchConfigured, database: "not_configured" },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }

  try {
    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const [pages, feedback, evaluations] = await Promise.all([
      db.from("web_pages").select("url", { count: "exact", head: true }),
      db.from("xedrion_ai_feedback").select("id", { count: "exact", head: true }),
      db.from("xedrion_ai_feedback_evaluations").select("id", { count: "exact", head: true }),
    ]);

    const databaseOk = !pages.error && !feedback.error && !evaluations.error;
    const status = databaseOk && groqConfigured ? "ok" : "degraded";

    return NextResponse.json({
      status,
      hosting: "vercel",
      services: {
        aiConfigured: groqConfigured,
        webSearchConfigured: langSearchConfigured,
        database: databaseOk ? "ok" : "error",
        feedbackLoopConfigured: !feedback.error && !evaluations.error,
      },
      metrics: {
        indexedPages: pages.count ?? null,
        feedbackItems: feedback.count ?? null,
        evaluationReports: evaluations.count ?? null,
      },
      timestamp: new Date().toISOString(),
    }, { status: status === "ok" ? 200 : 503 });
  } catch {
    return NextResponse.json({
      status: "degraded",
      hosting: "vercel",
      services: { aiConfigured: groqConfigured, webSearchConfigured: langSearchConfigured, database: "error" },
      timestamp: new Date().toISOString(),
    }, { status: 503 });
  }
}
