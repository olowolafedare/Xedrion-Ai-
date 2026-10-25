import { NextRequest, NextResponse } from "next/server";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 12 * 1024 * 1024;
const MAX_TEXT_CHARS = 24000;

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a PDF file first." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "This PDF file is empty." }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: "PDF files must be 12 MB or smaller." }, { status: 413 });
    }
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      return NextResponse.json({ error: "Please choose a PDF document." }, { status: 415 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false }).promise;
    const chunks: string[] = [];
    let charCount = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages && charCount < MAX_TEXT_CHARS; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const line = content.items
        .map((item) => ("str" in item && typeof item.str === "string" ? item.str : ""))
        .filter(Boolean)
        .join(" ");
      if (line) {
        const remaining = MAX_TEXT_CHARS - charCount;
        const piece = ("\n[Page " + pageNumber + "]\n" + line).slice(0, remaining);
        chunks.push(piece);
        charCount += piece.length;
      }
    }
    const text = chunks.join("\n").trim();
    if (!text) {
      return NextResponse.json({
        error: "No selectable text was found in this PDF. It may be a scanned document; OCR is not enabled yet.",
      }, { status: 422 });
    }
    return NextResponse.json({ text, pages: pdf.numPages, truncated: charCount >= MAX_TEXT_CHARS });
  } catch (error) {
    console.error("PDF extraction failed:", error);
    return NextResponse.json({ error: "Could not read this PDF. Please try another file." }, { status: 422 });
  }
}
