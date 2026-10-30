import { NextRequest, NextResponse } from "next/server";
import { getXedrionModelConfigs, modelRequestHeaders } from "@/lib/model-provider";
import { buildTaskProfileSummary, buildUniversalTaskInstructions, classifyXedrionTask } from "@/lib/task-intelligence";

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
    const taskProfile = classifyXedrionTask("spreadsheet data analysis: " + prompt);
    const taskInstructions = buildUniversalTaskInstructions(taskProfile);
    const taskSummary = buildTaskProfileSummary(taskProfile);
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
    const configs = getXedrionModelConfigs();
    if (!configs.length) {
      return NextResponse.json({ error: "Spreadsheet analysis is not configured. Configure Groq or an approved backup provider." }, { status: 503 });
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
            temperature: 0.1,
            max_tokens: 4500,
            messages: [
              { role: "system", content: taskInstructions + "\n\n" + taskSummary + "\n\nYou are Xedrion AI's spreadsheet analyst. Analyse only the supplied data; never web-search or claim you did. Be concise and well-formatted. Any summary must be 50 words or fewer unless the user explicitly requests a full report or detailed explanation. For data cleaning, return the cleaned data in the same basic format, record count, and order as the input by default. Do not add commentary rows, duplicate fields, or expand four transaction lines into dozens of lines. Normalize spacing, date/number formats, and labels only when safe. Preserve every transaction, amount, date, reference, and meaningful field; never invent, silently remove, merge, or change financial values. If a value is ambiguous, preserve it and flag it separately. When the user asks for analysis, calculate only supported totals, differences, percentages, comparisons, anomalies, missing values, duplicates, and consistency checks. Show concise results and necessary assumptions, not a long narrative. Clearly disclose when the supplied data is truncated. Do not include source links or citations." },
              { role: "user", content: "Uploaded file: " + fileName + "\\nInstructions: " + prompt + "\\n\\nSpreadsheet data in JSON (headers and rows):\\n" + dataText }
            ]
          }),
          signal: AbortSignal.timeout(18000)
        });
        if (!response.ok) {
          failures.push({ provider: config.provider, status: response.status });
          console.error("Xedrion spreadsheet provider failed:", JSON.stringify({ provider: config.provider, status: response.status }));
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
        console.error("Xedrion spreadsheet provider request failed:", config.provider, error instanceof Error ? error.message : "unknown error");
      }
    }
    if (!payload) {
      const limited = failures.some((failure) => failure.status === 429);
      return NextResponse.json({
        error: limited
          ? "AI providers are temporarily rate-limited. Please wait briefly and retry the spreadsheet analysis."
          : "The spreadsheet was read, but no configured AI provider could finish analysing it.",
      }, { status: limited ? 429 : 502 });
    }

    const analysis = payload?.choices?.[0]?.message?.content;
    if (typeof analysis !== "string" || !analysis.trim()) return NextResponse.json({ error: "The AI returned an empty analysis. Please try again." }, { status: 502 });
    return NextResponse.json({ fileName, analysis: analysis.trim(), sheetsRead: normalized.length, rowsRead: normalized.reduce((sum, sheet) => sum + sheet.rows.length, 0) });
  } catch (error) {
    console.error("Spreadsheet analysis failed:", error);
    return NextResponse.json({ error: "The spreadsheet could not be analysed. Please check the file and try again." }, { status: 500 });
  }
}
