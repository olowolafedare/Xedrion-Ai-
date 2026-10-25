import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "Xedrion document";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const format = typeof body.format === "string" ? body.format : "pdf";
    if (!prompt) return NextResponse.json({ error: "Describe the document you want Xedrion to create." }, { status: 400 });
    if (prompt.length > 18000) return NextResponse.json({ error: "The document request is too long. Please shorten it." }, { status: 413 });

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "Document drafting is not configured because the AI provider key is missing." }, { status: 503 });

    const isSpreadsheet = format === "csv" || format === "xlsx";
    const systemPrompt = [
      "You are Xedrion AI's professional document-writing and data-analysis engine.",
      "Create the actual document content requested by the user, not instructions about how to create it.",
      "For CVs and resumes, produce a complete, polished, ATS-friendly document with clear headings, concise bullets, skills, experience, education, and contact details only when provided.",
      "Never invent names, degrees, employers, dates, metrics, certifications, or achievements. Use a clearly marked placeholder such as [Add dates] when necessary, and state briefly what information is missing.",
      "For cover letters, proposals, reports, and business plans, write the complete requested artifact with useful structure and practical details.",
      "For data analysis, calculate only from supplied data; distinguish computed facts from assumptions and never fabricate data. Include methodology and key findings when relevant.",
      "For CSV or Excel output, return clean tabular content with a single header row and consistent columns. Do not wrap the table in a Markdown code fence.",
      "Use plain text and Markdown-style headings/bullets where useful. Do not include web source links, citations, or a preamble explaining what you are doing.",
      "If the user asks for a CV but provides no personal details, create a fill-in CV template and clearly mark missing fields rather than inventing a biography.",
      "Make the document detailed enough to be useful but avoid repetitive filler."
    ].join("\n");

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.25,
        max_completion_tokens: 5000,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: "Document title: " + title + "\nRequested file format: " + format + "\nUser request and details:\n" + prompt }
        ]
      }),
      signal: AbortSignal.timeout(55000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Groq document draft failed:", response.status, detail.slice(0, 600));
      if (response.status === 429) {
        return NextResponse.json({ error: "The AI provider is temporarily rate-limited. Please wait briefly and try generating the file again." }, { status: 429 });
      }
      return NextResponse.json({ error: "The AI could not draft this document right now. Please try again." }, { status: 502 });
    }
    const payload = await response.json();
    const result = payload?.choices?.[0]?.message?.content;
    const draft = typeof result === "string" ? result.trim() : "";
    if (!draft) return NextResponse.json({ error: "The AI returned an empty document. Please try again." }, { status: 502 });
    return NextResponse.json({ title, content: draft });
  } catch (error) {
    console.error("Document drafting failed:", error);
    return NextResponse.json({ error: "The document could not be drafted. Please try again." }, { status: 500 });
  }
}
