import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return NextResponse.json({ error: "Describe the image you want to create." }, { status: 400 });
    if (prompt.length > 4000) return NextResponse.json({ error: "Image descriptions must be under 4,000 characters." }, { status: 400 });

    const apiKey = process.env.IMAGE_API_KEY;
    if (!apiKey) return NextResponse.json({
      error: "Image generation is not connected yet. Add IMAGE_API_KEY in Vercel. This is separate from the Groq text model.",
      setupRequired: true,
    }, { status: 503 });

    const baseUrl = (process.env.IMAGE_API_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = process.env.IMAGE_MODEL || "gpt-image-1";
    const response = await fetch(baseUrl + "/images/generations", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, n: 1, size: "1024x1024" }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Image provider failed:", response.status, detail.slice(0, 500));
      return NextResponse.json({ error: "The image provider could not create this image. Check provider compatibility, API key, billing and model access." }, { status: 502 });
    }
    const data = await response.json();
    const item = data.data?.[0];
    if (typeof item?.b64_json === "string") {
      return NextResponse.json({ image: "data:image/png;base64," + item.b64_json, revisedPrompt: item.revised_prompt || null });
    }
    if (typeof item?.url === "string" && /^https:\/\//i.test(item.url)) {
      return NextResponse.json({ image: item.url, revisedPrompt: item.revised_prompt || null });
    }
    return NextResponse.json({ error: "The image provider returned no usable image." }, { status: 502 });
  } catch (error) {
    console.error("Image generation error:", error);
    return NextResponse.json({ error: "Image generation timed out or failed. Please try again." }, { status: 500 });
  }
}
