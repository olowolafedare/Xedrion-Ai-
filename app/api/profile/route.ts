import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getDb } from "@/lib/db";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view your profile." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Profile storage is not configured." }, { status: 503 });
  try {
    await sql`
      insert into xedrion_user_profiles (account_id)
      values (${user.userId})
      on conflict (account_id) do nothing
    `;
    const rows = await sql`
      select display_name, bio, timezone, locale, created_at, updated_at
      from xedrion_user_profiles where account_id = ${user.userId} limit 1
    `;
    const profile = rows[0] as {
      display_name: string | null; bio: string; timezone: string; locale: string;
      created_at: Date | string; updated_at: Date | string;
    } | undefined;
    if (!profile) return NextResponse.json({ error: "Profile could not be loaded." }, { status: 500 });
    return NextResponse.json({
      profile: {
        accountId: user.userId,
        xedruoId: user.identity?.xedruo_id ?? null,
        displayName: profile.display_name || user.identity?.display_name || null,
        email: user.identity?.email ?? null,
        avatarUrl: user.identity?.avatar_url ?? null,
        bio: profile.bio,
        timezone: profile.timezone,
        locale: profile.locale,
        createdAt: new Date(profile.created_at).toISOString(),
        updatedAt: new Date(profile.updated_at).toISOString(),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load Xedrion profile.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Could not load your profile." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Profile storage is not configured." }, { status: 503 });

  let body: unknown;
  try {
    body = await readLimitedJson(request, 8 * 1024);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A valid profile object is required." }, { status: 400 });
  }

  const fields = body as Record<string, unknown>;
  if (
    typeof fields.displayName !== "string" ||
    typeof fields.bio !== "string" ||
    typeof fields.timezone !== "string" ||
    typeof fields.locale !== "string"
  ) {
    return NextResponse.json({ error: "Display name, bio, timezone, and language are required." }, { status: 400 });
  }

  const displayName = fields.displayName.trim();
  const bio = fields.bio.trim();
  const timezone = fields.timezone.trim();
  const locale = fields.locale.trim();
  if (displayName.length > 120 || bio.length > 500 || timezone.length < 1 || timezone.length > 80 || locale.length < 2 || locale.length > 16) {
    return NextResponse.json({ error: "Check the profile fields and their length limits." }, { status: 400 });
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return NextResponse.json({ error: "Enter a valid IANA timezone, such as Africa/Lagos." }, { status: 400 });
  }

  try {
    const rows = await sql`
      insert into xedrion_user_profiles (account_id, display_name, bio, timezone, locale)
      values (${user.userId}, ${displayName || null}, ${bio}, ${timezone}, ${locale})
      on conflict (account_id) do update set
        display_name = excluded.display_name,
        bio = excluded.bio,
        timezone = excluded.timezone,
        locale = excluded.locale,
        updated_at = now()
      returning display_name, bio, timezone, locale, updated_at
    `;
    const saved = rows[0] as { display_name: string | null; bio: string; timezone: string; locale: string; updated_at: Date | string };
    return NextResponse.json({ success: true, profile: {
      displayName: saved.display_name || user.identity?.display_name || null,
      email: user.identity?.email ?? null,
      xedruoId: user.identity?.xedruo_id ?? null,
      avatarUrl: user.identity?.avatar_url ?? null,
      bio: saved.bio, timezone: saved.timezone, locale: saved.locale,
      updatedAt: new Date(saved.updated_at).toISOString(),
    } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not update Xedrion profile.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Could not save your profile." }, { status: 500 });
  }
}
