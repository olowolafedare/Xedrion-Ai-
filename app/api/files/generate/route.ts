import { readLimitedJson, RequestBodyError } from "@/lib/request-body";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import PptxGenJS from "pptxgenjs";
import PDFDocument from "pdfkit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FileKind = "txt" | "md" | "csv" | "json" | "xlsx" | "docx" | "pptx" | "pdf";

function csvCell(value: string) {
  // Quoting alone does not stop spreadsheet applications evaluating formulas.
  const safeValue = /^[\\u0000-\\u0020]*[=+\\-@]/.test(value) ? "'" + value : value;
  return '"' + safeValue.replace(/"/g, '""') + '"';
}
function safeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "xedrion-document";
}
function pdfBuffer(title: string, content: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 54, size: "A4", info: { Title: title, Author: "Xedrion AI" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(20).text(title, { continued: false });
    doc.moveDown();
    doc.fontSize(11).text(content, { lineGap: 4 });
    doc.end();
  });
}

export async function POST(request: NextRequest) {
  try {
    const parsed = await readLimitedJson(request, 1024 * 1024);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const body = parsed as Record<string, unknown>;
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "Xedrion document";
    const content = typeof body.content === "string" ? body.content : "";
    const kind = body.format as FileKind;
    if (!content.trim()) return NextResponse.json({ error: "Add the content you want in the file." }, { status: 400 });
    if (content.length > 200000) return NextResponse.json({ error: "File content is limited to 200,000 characters." }, { status: 413 });
    const allowed: FileKind[] = ["txt", "md", "csv", "json", "xlsx", "docx", "pptx", "pdf"];
    if (!allowed.includes(kind)) return NextResponse.json({ error: "Choose PDF, Excel, Word, PowerPoint, CSV, JSON, Markdown or TXT." }, { status: 400 });

    let output: Buffer;
    let mime: string;
    const extension = kind;
    if (kind === "txt" || kind === "md") {
      output = Buffer.from(content, "utf8");
      mime = kind === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8";
    } else if (kind === "csv") {
      const rows = content.split(/\r?\n/).map((line: string) => line.split("\t").length > 1 ? line.split("\t") : line.split(","));
      output = Buffer.from(rows.map((row: string[]) => row.map(csvCell).join(",")).join("\r\n"), "utf8");
      mime = "text/csv; charset=utf-8";
    } else if (kind === "json") {
      let parsed: unknown;
      try { parsed = JSON.parse(content); } catch { parsed = { title, content }; }
      output = Buffer.from(JSON.stringify(parsed, null, 2), "utf8");
      mime = "application/json";
    } else if (kind === "xlsx") {
      const rows = content.split(/\r?\n/).filter(Boolean).map((line: string) => line.split(/\t|,/).map((cell: string) => cell.trim()));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Xedrion");
      output = Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer);
      mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    } else if (kind === "docx") {
      const paragraphs = content.split(/\r?\n/).map((line: string, index: number) =>
        new Paragraph({ text: line || " ", ...(index === 0 ? { heading: HeadingLevel.HEADING_1 } : {}) })
      );
      const document = new Document({ sections: [{ children: [new Paragraph({ text: title, heading: HeadingLevel.TITLE }), ...paragraphs] }] });
      output = await Packer.toBuffer(document);
      mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else if (kind === "pptx") {
      const pptx = new PptxGenJS();
      pptx.author = "Xedrion AI";
      pptx.subject = title;
      pptx.title = title;
      pptx.layout = "LAYOUT_WIDE";
      const chunks = content.split(/\n(?=\s*(?:#{1,3}\s|\d+[.)]\s))/).filter(Boolean);
      const slides = chunks.length ? chunks : [content];
      if (slides.length > 100) {
        return NextResponse.json({ error: "PowerPoint generation is limited to 100 slides per file." }, { status: 413 });
      }
      for (let i = 0; i < slides.length; i++) {
        const slide = pptx.addSlide();
        const lines = slides[i].split(/\r?\n/);
        slide.addText(i === 0 ? title : (lines[0].replace(/^#{1,3}\s*/, "") || title), { x: 0.7, y: 0.45, w: 12, h: 0.7, fontSize: 26, bold: true });
        slide.addText((i === 0 ? lines : lines.slice(1)).join("\n") || content, { x: 0.8, y: 1.5, w: 11.8, h: 5.2, fontSize: 17, breakLine: false, valign: "top", margin: 0.08 });
      }
      output = Buffer.from(await pptx.write({ outputType: "nodebuffer" }) as Buffer);
      mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    } else {
      output = await pdfBuffer(title, content);
      mime = "application/pdf";
    }
    return new NextResponse(new Uint8Array(output), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": 'attachment; filename="' + safeName(title) + "." + extension + '"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("File generation failed:", error);
    return NextResponse.json({ error: "The file could not be generated. Check the content and try again." }, { status: 500 });
  }
}
