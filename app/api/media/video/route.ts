import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import {
  PluginRequestBodyError,
  readLimitedRequestJson,
  readLimitedResponseText,
} from "@/lib/plugin-network.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PROMPT_LENGTH = 4000;
const MAX_PROVIDER_RESPONSE_BYTES = 256 * 1024;

export async function POST(request: NextRequest) {
  // Video generation can incur provider charges, so it must be tied to an
  // authenticated Xedrion account rather than exposed as a public endpoint.
  const user = await verifyUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in to generate videos." }, { status: 401 });
  }

  try {
    const body = await readLimitedRequestJson(request, 16 * 1024);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Send a valid video-generation request." }, { status: 400 });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ error: "Describe the video you want to create." }, { status: 400 });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json({ error: "Video descriptions must be under 4,000 characters." }, { status: 413 });
    }

    const endpoint = process.env.VIDEO_API_URL?.trim();
    const apiKey = process.env.VIDEO_API_KEY;
    if (!endpoint || !apiKey) {
      return NextResponse.json({
        error: "Video generation is not connected yet. Configure VIDEO_API_URL and VIDEO_API_KEY for the selected provider in the isolated preview environment.",
        setupRequired: true,
      }, { status: 503 });
    }

    let providerUrl: URL;
    try {
      providerUrl = new URL(endpoint);
    } catch {
      return NextResponse.json({ error: "The configured video-provider endpoint is invalid." }, { status: 503 });
    }
    if (providerUrl.protocol !== "https:" || providerUrl.username || providerUrl.password) {
      return NextResponse.json({ error: "The video-provider endpoint must use HTTPS and must not contain embedded credentials." }, { status: 503 });
    }

    const response = await fetch(providerUrl.toString(), {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ prompt }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      console.error("Video provider returned status", response.status);
      return NextResponse.json({
        error: response.status === 429
          ? "The video provider is busy or rate-limited. Please try again later."
          : "The video provider rejected the request. Check its endpoint, API key, model access and billing.",
      }, { status: response.status === 429 ? 429 : 502 });
    }

    let raw: string;
    try {
      raw = await readLimitedResponseText(response, MAX_PROVIDER_RESPONSE_BYTES);
    } catch {
      return NextResponse.json({ error: "The video provider returned an unexpectedly large response." }, { status: 502 });
    }

    let data: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid provider response");
      }
      data = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "The video provider returned an invalid response. Its adapter needs to match the provider API." }, { status: 502 });
    }

    const output = data.output && typeof data.output === "object"
      ? data.output as Record<string, unknown>
      : {};
    const videoUrl = data.video_url || data.output_url || data.url || output.url;
    const jobId = data.job_id || data.id || data.task_id;

    if (typeof videoUrl === "string") {
      try {
        const parsedVideoUrl = new URL(videoUrl);
        if (parsedVideoUrl.protocol === "https:" && !parsedVideoUrl.username && !parsedVideoUrl.password) {
          return NextResponse.json({ status: "completed", videoUrl: parsedVideoUrl.toString() });
        }
      } catch {
        // Invalid provider URLs are handled as an unsupported provider response below.
      }
    }
    if (typeof jobId === "string" && jobId.length > 0 && jobId.length < 300) {
      return NextResponse.json({
        status: "processing",
        jobId,
        message: "The provider accepted the job. Provider-specific status polling or webhook handling is still required to retrieve the finished video.",
      }, { status: 202 });
    }

    return NextResponse.json({
      error: "The video provider returned neither a secure video URL nor a recognized job ID. Configure an adapter matching the provider's API response.",
    }, { status: 502 });
  } catch (error) {
    if (error instanceof PluginRequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Video generation request failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({
      error: "Video generation timed out or failed. Please try again.",
    }, { status: 500 });
  }
}
