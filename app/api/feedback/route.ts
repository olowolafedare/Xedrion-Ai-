import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedRatings = new Set(["helpful", "needs_work"]);
const allowedTaskTypes = new Set(["general", "sports", "file_analysis", "coding", "business", "other"]);

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await readLimitedJson(request, 160 * 1024);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid feedback." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const query = typeof input.query === "string" ? input.query.trim() : "";
    const answer = typeof input.answer === "string" ? input.answer.trim() : "";
    const rating = typeof input.rating === "string" ? input.rating : "";
    const taskType = typeof input.taskType === "string" && allowedTaskTypes.has(input.taskType) ? input.taskType : "general";
    const feedbackNote = typeof input.feedbackNote === "string" ? input.feedbackNote.trim().slice(0, 2000) : "";

    if (!query || query.length > 18000 || !answer || answer.length > 12000 || !allowedRatings.has(rating)) {
      return NextResponse.json({ error: "Feedback is incomplete or too long." }, { status: 400 });
    }

    const sql = getDb();
    if (!sql) {
      return NextResponse.json({ error: "Feedback storage is not configured." }, { status: 503 });
    }

    try {
      await sql`
        insert into xedrion_ai_feedback
          (query_text, answer_text, rating, feedback_note, model_name, task_type, review_status)
        values
          (${query}, ${answer}, ${rating}, ${feedbackNote || null},
           ${process.env.GROQ_MODEL || "openai/gpt-oss-120b"}, ${taskType}, 'pending')`;
    } catch (error) {
      console.error("Xedrion feedback save failed:", error instanceof Error ? error.message : error);
      return NextResponse.json({ error: "Could not save feedback right now." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, message: "Feedback saved for review." });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Xedrion feedback endpoint error:", error);
    return NextResponse.json({ error: "Could not save feedback right now." }, { status: 500 });
  }
}
