import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedRatings = new Set(["helpful", "needs_work"]);
const allowedTaskTypes = new Set(["general", "sports", "file_analysis", "coding", "business", "other"]);

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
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

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      return NextResponse.json({ error: "Feedback storage is not configured." }, { status: 503 });
    }

    const db = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await db.from("xedrion_ai_feedback").insert({
      query_text: query,
      answer_text: answer,
      rating,
      feedback_note: feedbackNote || null,
      model_name: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      task_type: taskType,
      review_status: "pending",
    });

    if (error) {
      console.error("Xedrion feedback save failed:", error.message);
      return NextResponse.json({ error: "Could not save feedback right now." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, message: "Feedback saved for review." });
  } catch (error) {
    console.error("Xedrion feedback endpoint error:", error);
    return NextResponse.json({ error: "Could not save feedback right now." }, { status: 500 });
  }
}
