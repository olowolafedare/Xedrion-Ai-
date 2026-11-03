import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Permanently deletes the signed-in user's chats and auth account.
// Required by Apple App Store and Google Play for apps that offer account creation.
export async function POST(request: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return NextResponse.json({ error: "Account deletion is not configured." }, { status: 503 });

    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return NextResponse.json({ error: "Please sign in again to delete your account." }, { status: 401 });

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
    const userId = userData.user.id;

    const { error: messagesError } = await admin.from("xedrion_chat_messages").delete().eq("account_id", userId);
    if (messagesError) return NextResponse.json({ error: "Could not delete your chats. Please try again." }, { status: 500 });
    const { error: chatsError } = await admin.from("xedrion_chats").delete().eq("account_id", userId);
    if (chatsError) return NextResponse.json({ error: "Could not delete your chats. Please try again." }, { status: 500 });

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) return NextResponse.json({ error: "Could not delete your account. Please try again." }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not delete your account. Please try again." }, { status: 500 });
  }
}
