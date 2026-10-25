import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SheetInput = {
  name: string;
  headers?: unknown[];
  rows?: Array<Record<string, unknown>>;
  totalRows?: number;
  truncated?: boolean;
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const fileName = typeof body.fileName === "string" ? body.fileName.slice(0, 200) : "uploaded spreadsheet";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 8000) : "";
    const sheets = Array.isArray(body.sheets) ? body.sheets as SheetInput[] : [];
    if (!sheets.length) return NextResponse.json({ error: "Upload an Excel or CSV file with at least one worksheet." }, { status: 400 });
    if (!prompt) return NextResponse.json({ error: "Tell Xedrion what to analyse in the spreadsheet." }, { status: 400 });
    const normalized = sheets.slice(0, 5).map((sheet) => ({
      name: String(sheet.name || "Sheet").slice(0, 100),
      headers: Array.isArray(sheet.headers) ? sheet.headers.slice(0, 40).map((v) => String(v ?? "")) : [],
      rows: Array.isArray(sheet.rows) ? sheet.rows.slice(0, 1200).map((row) => {
        const safe: Record<string, string | number | boolean | null> = {};
        for (const [key, value] of Object.entries(row || {}).slice(0, 40)) {
          if (typeof value === "number" && Number.isFinite(value)) safe[key.slice(0, 100)] = value;
          else if (typeof value === "boolean" || value === null) safe[key.slice(0, 100)] = value;
          else safe[key.slice(0, 100)] = String(value ?? "").slice(0, 500);
        }
        return safe;
      }) : [],
      totalRows: Number(sheet.totalRows || 0),
      truncated: Boolean(sheet.truncated),
    }));
    const dataText = JSON.stringify(normalized);
    if (dataText.length > 180000) return NextResponse.json({ error: "This spreadsheet is too large for one analysis request. Please upload a smaller sheet or export the relevant rows to CSV." }, { status: 413 });
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "Spreadsheet analysis is not configured because the AI provider key is missing." }, { status: 503 });
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.1,
        max_completion_tokens: 4500,
        messages: [
          { role: "system", content: "You are Xedrion AI's spreadsheet analyst. The user uploaded a spreadsheet; its data is provided directly below. Analyse the data itself. NEVER perform web search, request internet sources, or say that web search failed. Follow the user's requested calculations and logical tests. For subtraction, calculate differences from the actual numeric values. For logical checks, explicitly test conditions against the rows and report counts and examples where possible. Calculate totals, differences, percentages, comparisons, anomalies, missing values, duplicates, and consistency checks when relevant. Do not invent data or claim a calculation was performed if the supplied data does not support it. State which columns and rows were used, show formulas or assumptions for derived measures, and distinguish findings from assumptions. If a requested operation is ambiguous, state the interpretation used. Keep the analysis concise but useful, with a short executive summary, calculation/test results, exceptions, and recommended next steps. Do not include source links or citations. The data may be incomplete or truncated; clearly disclose that limitation when the metadata says it was truncated." },
          { role: "user", content: "Uploaded file: " + fileName + "\nInstructions: " + prompt + "\n\nSpreadsheet data in JSON (headers and rows):\n" + dataText }
        ]
      }),
      signal: AbortSignal.timeout(55000)
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      console.error("Spreadsheet analysis provider error:", response.status, detail);
      if (response.status === 429) return NextResponse.json({ error: "The AI provider is temporarily rate-limited. Please wait briefly and retry the spreadsheet analysis." }, { status: 429 });
      return NextResponse.json({ error: "The spreadsheet was read, but the AI could not finish analysing it. Please try again." }, { status: 502 });
    }
    const payload = await response.json();
    const analysis = payload?.choices?.[0]?.message?.content;
    if (typeof analysis !== "string" || !analysis.trim()) return NextResponse.json({ error: "The AI returned an empty analysis. Please try again." }, { status: 502 });
    return NextResponse.json({ fileName, analysis: analysis.trim(), sheetsRead: normalized.length, rowsRead: normalized.reduce((sum, sheet) => sum + sheet.rows.length, 0) });
  } catch (error) {
    console.error("Spreadsheet analysis failed:", error);
    return NextResponse.json({ error: "The spreadsheet could not be analysed. Please check the file and try again." }, { status: 500 });
  }
}
