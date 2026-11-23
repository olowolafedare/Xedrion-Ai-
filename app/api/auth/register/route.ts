import { NextRequest, NextResponse } from "next/server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";
import { centralAuthRegister, CentralAuthError } from "@/lib/auth/central-auth";
import { centralAuthErrorResponse } from "@/lib/auth/http";
import { normalizeRegistrationPhone } from "@/lib/auth/registration-phone";
import {
  openRegistration,
  REGISTRATION_COOKIE,
  registrationCookieOptions,
  sealRegistration,
} from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const previous = openRegistration(request.cookies.get(REGISTRATION_COOKIE)?.value);
  if (previous) {
    return NextResponse.json(
      { success: true, next: "google_link", xedruoId: previous.xedruoId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: Record<string, unknown> | null;
  try {
    const parsed = await readLimitedJson(request, 8 * 1024);
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ error: "Invalid registration request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const countryCode = typeof body?.countryCode === "string"
    ? body.countryCode.trim().toUpperCase()
    : "";
  const phoneNumber = typeof body?.phoneNumber === "string" ? body.phoneNumber.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim() : "";

  if (!countryCode || !phoneNumber) {
    return NextResponse.json({ error: "Choose a country and enter a phone number." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 1024) {
    return NextResponse.json({ error: "Password must be between 8 and 1024 characters." }, { status: 400 });
  }
  if (!displayName || displayName.length > 120) {
    return NextResponse.json({ error: "Enter a valid display name." }, { status: 400 });
  }

  let normalizedPhoneNumber: string;
  try {
    normalizedPhoneNumber = normalizeRegistrationPhone(countryCode, phoneNumber);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Enter a valid phone number." },
      { status: 400 },
    );
  }

  let failureStage = "central_auth_register";

  try {
    const result = await centralAuthRegister({
      phoneNumber: normalizedPhoneNumber,
      countryCode,
      password,
      displayName,
    });
    if (
      !result.user?.id ||
      !result.user.xedruoId ||
      result.user.status !== "pending_google_link" ||
      result.registration?.status !== "pending_google_link" ||
      !result.registration.continuationToken
    ) {
      throw new Error("Central Auth returned an invalid registration response.");
    }

    const registration = {
      accountId: result.user.id,
      xedruoId: result.user.xedruoId,
      continuationToken: result.registration.continuationToken,
    };
    const response = NextResponse.json(
      { success: true, next: "google_link", xedruoId: result.user.xedruoId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );

      failureStage = "seal_registration_cookie";
    response.cookies.set(REGISTRATION_COOKIE, sealRegistration(registration), registrationCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof CentralAuthError) {
      return centralAuthErrorResponse(error, {
        400: "Check your country, phone number, display name, and password.",
        409: "These details already belong to a Xedruo account. Sign in or continue an existing registration.",
        422: "Check your country, phone number, display name, and password.",
      });
    }
    console.error("Xedrion Central Auth registration failed.", {
      failureStage,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Unable to complete registration. Please try again." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
