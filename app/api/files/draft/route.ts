import { NextRequest, NextResponse } from "next/server";
import { getXedrionModelConfigs, modelRequestHeaders } from "@/lib/model-provider";
import { verifyUser } from "@/lib/auth-server";
import { buildTaskProfileSummary, buildUniversalTaskInstructions, classifyXedrionTask } from "@/lib/task-intelligence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const systemPrompt = [
  "You are Xedrion AI, a professional document drafter.",
  "Create the requested document directly, with accurate, useful content and clear structure appropriate to the format and audience.",
  "Follow the user's instructions, title, requested scope, tone, and length. Do not add explanations about the drafting process or mention that you are an AI.",
  "Do not invent names, dates, figures, sources, legal authorities, or facts. Use placeholders or explicitly mark assumptions when details are missing.",
  "For tables, use clean Markdown table syntax. For spreadsheets, output consistent rows with a header row and no surrounding commentary. For slide decks, organize content into distinct slide sections using headings.",
  "Return only the document content, without a preamble or closing offer."
].join(" ");

export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to create AI-generated files." }, { status: 401 });
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "Xedrion document";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const format = typeof body.format === "string" ? body.format : "pdf";
    if (!prompt) return NextResponse.json({ error: "Describe the document you want Xedrion to create." }, { status: 400 });
    if (prompt.length > 18000) return NextResponse.json({ error: "The document request is too long. Please shorten it." }, { status: 413 });

    const taskProfile = classifyXedrionTask(prompt);
    const taskInstructions = buildUniversalTaskInstructions(taskProfile);
    const taskSummary = buildTaskProfileSummary(taskProfile);
    const configs = getXedrionModelConfigs();
    if (!configs.length) {
      return NextResponse.json({ error: "Document drafting is not configured. Configure Groq or an approved backup provider." }, { status: 503 });
    }

    type CompletionPayload = { choices?: Array<{ message?: { content?: string } }> };
    let payload: CompletionPayload | null = null;
    const failures: Array<{ provider: string; status?: number }> = [];
    for (const config of configs) {
      try {
        const response = await fetch(config.endpoint, {
          method: "POST",
          headers: modelRequestHeaders(config.apiKey),
          body: JSON.stringify({
            model: config.model,
            temperature: 0.25,
            max_tokens: 5000,
            messages: [
              { role: "system", content: taskInstructions + "\n\n" + taskSummary + "\n\n" + systemPrompt },
              { role: "user", content: "Document title: " + title + "\\nRequested file format: " + format + "\\nUser request and details:\\n" + prompt }
            ]
          }),
          signal: AbortSignal.timeout(18000)
        });
        if (!response.ok) {
          failures.push({ provider: config.provider, status: response.status });
          console.error("Xedrion document provider failed:", JSON.stringify({ provider: config.provider, status: response.status }));
          continue;
        }
        const candidate = await response.json();
        if (typeof candidate?.choices?.[0]?.message?.content === "string" && candidate.choices[0].message.content.trim()) {
          payload = candidate;
          break;
        }
        failures.push({ provider: config.provider });
      } catch (error) {
        failures.push({ provider: config.provider });
        console.error("Xedrion document provider request failed:", config.provider, error instanceof Error ? error.message : "unknown error");
      }
    }
    if (!payload) {
      const limited = failures.some((failure) => failure.status === 429);
      return NextResponse.json({
        error: limited
          ? "AI providers are temporarily rate-limited. Please try generating the document again shortly."
          : "No configured AI provider could draft this document. Please try again shortly.",
      }, { status: limited ? 429 : 502 });
    }

    const result = payload?.choices?.[0]?.message?.content;
    const draft = typeof result === "string" ? result.trim() : "";
    if (!draft) return NextResponse.json({ error: "The AI returned an empty document. Please try again." }, { status: 502 });
    return NextResponse.json({ title, content: draft });
  } catch (error) {
    console.error("Document drafting failed:", error);
    return NextResponse.json({ error: "The document could not be drafted. Please try again." }, { status: 500 });
  }
}
