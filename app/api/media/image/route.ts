import { NextRequest, NextResponse } from "next/server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "@cf/black-forest-labs/flux-1-schnell";

export async function POST(request: NextRequest) {
  try {
    const parsed = await readLimitedJson(request, 20 * 1024);
    const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";

    if (!prompt) {
      return NextResponse.json({ error: "Describe the image you want to create." }, { status: 400 });
    }
    if (prompt.length > 4000) {
      return NextResponse.json({ error: "Image descriptions must be under 4,000 characters." }, { status: 400 });
    }

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
    if (!accountId || !apiToken) {
      return NextResponse.json({
        error: "Cloudflare image generation is not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in the Xedrion AI Cloudflare Worker settings.",
        setupRequired: true,
      }, { status: 503 });
    }

    const imagePrompt = [
      "Generate exactly one image that directly follows the user's request.",
      "Match the requested subject, product, business purpose, setting, style, and composition. Do not replace the requested subject with an unrelated person, scene, or generic stock photo.",
      "If the request is for commerce or advertising, make the requested product or business the clear focal point and create a polished, commercially usable visual.",
      "User's exact brief: " + prompt,
    ].join("\n\n");

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${MODEL}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt: imagePrompt }),
        signal: AbortSignal.timeout(120000),
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Cloudflare Workers AI image request failed:", response.status, detail.slice(0, 500));
      return NextResponse.json({
        error: response.status === 401 || response.status === 403
          ? "Cloudflare rejected the image-generation credentials or permissions. Check the token's Workers AI permissions and account."
          : "Cloudflare could not generate the image. Please retry shortly.",
      }, { status: 502 });
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.startsWith("image/")) {
      const bytes = Buffer.from(await response.arrayBuffer());
      return NextResponse.json({
        image: `data:${contentType};base64,${bytes.toString("base64")}`,
        provider: "cloudflare-workers-ai",
        model: MODEL,
      });
    }

    const data = await response.json();
    if (data?.success === false) {
      console.error("Cloudflare Workers AI returned an unsuccessful result:", JSON.stringify(data.errors || []).slice(0, 500));
      return NextResponse.json({ error: "Cloudflare reported that image generation failed. Check the Workers AI account and token permissions." }, { status: 502 });
    }

    const generated = data?.result?.image ?? data?.result?.images?.[0];
    if (typeof generated === "string" && generated.length > 0) {
      const image = generated.startsWith("data:image/")
        ? generated
        : `data:image/png;base64,${generated}`;
      return NextResponse.json({ image, provider: "cloudflare-workers-ai", model: MODEL });
    }

    console.error("Cloudflare Workers AI response did not contain an image.");
    return NextResponse.json({ error: "Cloudflare returned no usable image. Please try again." }, { status: 502 });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Cloudflare image generation error:", error);
    return NextResponse.json(
      { error: "Image generation timed out or failed. Please try again." },
      { status: 500 },
    );
  }
}
