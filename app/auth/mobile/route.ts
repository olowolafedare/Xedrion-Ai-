import type { NextRequest } from "next/server";

// Return address for the Android app. The Xedruo gateway only accepts https callbacks on this
// app's own origin, so the app registers https://xedrion-ai.xedruo.com/auth/mobile and this
// route immediately hands the sign-in result back to the app through xedrion://auth/finish.
const FORWARDED = ["code", "state", "error", "error_description"] as const;

export function GET(request: NextRequest) {
  const params = new URLSearchParams();
  for (const key of FORWARDED) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) params.set(key, value.slice(0, 2048));
  }
  const target = `xedrion://auth/finish?${params.toString()}`;
  const safeAttr = target.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const safeJs = JSON.stringify(target).replace(/</g, "\\u003c");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Returning to Xedrion AI</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;color:#171717;background:#fff;text-align:center;padding:24px}
h1{font-size:22px;letter-spacing:-.5px;margin:0 0 10px}p{color:#666;font-size:14px;margin:0 0 22px}
a{display:inline-block;background:#171717;color:#fff;text-decoration:none;border-radius:24px;padding:13px 26px;font-size:14px;font-weight:600}</style></head>
<body><main><h1>Returning to Xedrion AI…</h1><p>If the app does not open automatically, tap the button.</p>
<a href="${safeAttr}">Open Xedrion AI</a></main>
<script>setTimeout(function(){window.location.href=${safeJs};},50);</script></body></html>`;

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
