import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db";
import { getXedrionModelConfigs } from "@/lib/model-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  const secret = process.env.AUTOMATION_ADMIN_SECRET;
  return Boolean(secret && request.headers.get("authorization") === "Bearer " + secret);
}

/**
 * Read-only readiness diagnostic. This endpoint never starts jobs, changes
 * infrastructure, deploys code, or exposes secret values.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const modelConfigs = getXedrionModelConfigs();
  const githubAutomationConfigured = Boolean(process.env.GITHUB_AUTOMATION_TOKEN);
  const deployAutomationConfigured = Boolean(process.env.CLOUDFLARE_AUTOMATION_TOKEN);
  const databaseConfigured = isDbConfigured();
  const cronConfigured = Boolean(process.env.CRON_SECRET);
  const searchConfigured = Boolean(process.env.LANGSEARCH_API_KEY);

  return NextResponse.json({
    readOnly: true,
    generatedAt: new Date().toISOString(),
    capabilities: {
      ai: {
        status: modelConfigs.length ? "configured" : "needs_configuration",
        configuredProviders: modelConfigs.map((item) => item.provider),
      },
      autoBuild: {
        status: githubAutomationConfigured ? "integration_configured" : "needs_configuration",
        detail: githubAutomationConfigured
          ? "A dedicated GitHub automation credential is configured. Isolated execution, tests, and repository permissions still require verification."
          : "Configure GITHUB_AUTOMATION_TOKEN with least-privilege repository access, then verify isolated build and test execution.",
      },
      autoLearn: {
        status: databaseConfigured && cronConfigured ? "evaluation_pipeline_configured" : "needs_configuration",
        detail: "Feedback evaluation can produce recommendations. It does not retrain model weights or automatically change production behavior.",
      },
      autoHost: {
        status: "existing_host",
        detail: "The application is configured for Cloudflare Workers hosting. Automatic provisioning of new services is not enabled by this diagnostic.",
      },
      autoScale: {
        status: "host_managed",
        detail: "Application capacity is governed by the Cloudflare Workers plan and supported platform settings. This app does not independently provision unlimited capacity.",
      },
      autoDeploy: {
        status: deployAutomationConfigured ? "integration_configured" : "needs_configuration",
        detail: deployAutomationConfigured
          ? "A dedicated Cloudflare automation credential is configured. Preview, health checks, approval gates, and rollback must still be verified."
          : "Configure CLOUDFLARE_AUTOMATION_TOKEN and verify the existing GitHub Actions/Cloudflare deployment workflow before relying on autonomous production deployment.",
      },
      webSearch: {
        status: searchConfigured ? "configured" : "fallback_only",
      },
    },
    notes: [
      "This endpoint is read-only and does not execute automation jobs.",
      "No secret values are returned.",
      "Production changes, destructive operations, paid resource provisioning, and domain changes require explicit approval.",
    ],
  }, {
    headers: { "Cache-Control": "no-store" },
  });
}
