import { NextRequest, NextResponse } from "next/server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const parsed = await readLimitedJson(request, 20 * 1024);
    const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ error: "Describe the video you want to create." }, { status: 400 });
    }
    if (prompt.length > 4000) {
      return NextResponse.json({ error: "Video descriptions must be under 4,000 characters." }, { status: 400 });
    }

    const endpoint = process.env.VIDEO_API_URL;
    const apiKey = process.env.VIDEO_API_KEY;
    if (!endpoint || !apiKey) {
      return NextResponse.json({
        error: "Video generation is not connected yet. Configure VIDEO_API_URL and VIDEO_API_KEY for your chosen video provider in the Cloudflare Worker settings.",
        setupRequired: true,
      }, { status: 503 });
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      console.error("Video provider returned status", response.status);
      return NextResponse.json({ error: "The video provider rejected the request. Check its endpoint, API key, model access and billing." }, { status: 502 });
    }
    const data = await response.json();
    const videoUrl = data.video_url || data.output_url || data.url || data.output?.url;
    const jobId = data.job_id || data.id || data.task_id;
    if (typeof videoUrl === "string" && /^https:\/\//i.test(videoUrl)) {
      return NextResponse.json({ status: "completed", videoUrl });
    }
    if (typeof jobId === "string" && jobId.length < 300) {
      return NextResponse.json({
        status: "processing",
        jobId,
        message: "The provider accepted the job. This provider adapter needs its status/polling endpoint configured before Xedrion can retrieve the finished video.",
      });
    }
    return NextResponse.json({ error: "The video provider returned neither a video URL nor a recognized job ID. Configure an adapter matching the provider's API response." }, { status: 502 });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Video generation error:", error);
    return NextResponse.json(
      { error: "Video generation request timed out or failed. Please try again." },
      { status: 500 },
    );
  }
}
