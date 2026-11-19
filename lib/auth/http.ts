import { NextResponse } from "next/server";
import { CentralAuthError } from "./central-auth";

export function centralAuthErrorResponse(
  error: CentralAuthError,
  messages: Readonly<Record<number, string>> = {},
) {
  const status = error.status >= 400 && error.status <= 599 ? error.status : 502;
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (error.retryAfter) headers.set("Retry-After", error.retryAfter);
  for (const [name, value] of Object.entries(error.rateLimitHeaders)) {
    headers.set(name, value);
  }
  const message = messages[status] ??
    (status === 429
      ? "Too many authentication attempts. Please wait before trying again."
      : status >= 500
        ? "Central Auth is temporarily unavailable. Please try again."
        : "Authentication could not be completed. Check your details and try again.");
  return NextResponse.json({ error: message }, { status, headers });
}
