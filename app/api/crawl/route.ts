import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PAGES_PER_RUN = 3;
const MAX_HTML_CHARS = 1_500_000;
const USER_AGENT = "XedrionBot/0.1 (+https://xedruo.com; public-web-indexer)";

function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  const parts = host.split(".").map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return true;
  }
  return false;
}

function normalizeUrl(raw: string, base?: string): URL | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || isBlockedHost(url.hostname)) return null;
    url.hash = "";
    url.search = "";
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url;
  } catch {
    return null;
  }
}

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)));
}

function extractPage(html: string, pageUrl: string) {
  const title = decodeHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  const description = decodeHtml(
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] || ""
  ).replace(/\s+/g, " ").trim().slice(0, 700);
  const language = html.match(/<html[^>]+lang=["']([^"']+)/i)?.[1]?.slice(0, 20) || null;
  const withoutNoise = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--([\s\S]*?)-->/g, " ");
  const content = decodeHtml(withoutNoise.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim().slice(0, 100_000);
  const links: string[] = [];
  const linkRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) && links.length < 100) {
    const link = normalizeUrl(match[1], pageUrl);
    if (link && link.origin === new URL(pageUrl).origin && /\.(html?|php|aspx?)?$/i.test(link.pathname)) links.push(link.toString());
  }
  return { title: title || pageUrl, description, content, language, links: [...new Set(links)] };
}

async function robotsAllows(url: URL): Promise<boolean> {
  try {
    const robotsUrl = new URL("/robots.txt", url.origin);
    const response = await fetch(robotsUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5000),
      redirect: "manual",
    });
    if (response.status === 404) return true;
    if (!response.ok) return false;
    const text = (await response.text()).slice(0, 100_000);
    let applies = false;
    const disallow: string[] = [];
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.split("#")[0].trim();
      const separator = line.indexOf(":");
      if (separator < 0) continue;
      const key = line.slice(0, separator).trim().toLowerCase();
      const value = line.slice(separator + 1).trim();
      if (key === "user-agent") {
        if (applies && value !== "*" && !value.toLowerCase().includes("xedrion")) break;
        applies = value === "*" || value.toLowerCase().includes("xedrion");
      } else if (applies && key === "disallow" && value) {
        disallow.push(value);
      }
    }
    return !disallow.some((rule) => url.pathname.startsWith(rule));
  } catch {
    return false;
  }
}

async function fetchPublicHtml(startUrl: URL) {
  let current = startUrl;
  for (let redirectCount = 0; redirectCount <= 3; redirectCount++) {
    if (isBlockedHost(current.hostname)) throw new Error("Blocked non-public host.");
    const response = await fetch(current, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Invalid redirect.");
      const next = normalizeUrl(location, current.toString());
      if (!next) throw new Error("Unsafe redirect.");
      current = next;
      continue;
    }
    if (!response.ok) throw new Error("Page returned HTTP " + response.status);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) throw new Error("Not an HTML page.");
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_HTML_CHARS) throw new Error("Page is too large.");
    const html = (await response.text()).slice(0, MAX_HTML_CHARS);
    return { url: current, html };
  }
  throw new Error("Too many redirects.");
}

export async function POST(request: NextRequest) {
  const secret = process.env.XEDRION_CRAWL_SECRET;
  if (!secret || request.headers.get("x-crawl-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized crawler request." }, { status: 401 });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before crawling." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const rawSeeds = Array.isArray(body.seeds) ? body.seeds : [];
    const seeds = rawSeeds.slice(0, 3).map((value: unknown) => typeof value === "string" ? normalizeUrl(value) : null).filter((value: URL | null): value is URL => value !== null);
    if (!seeds.length) return NextResponse.json({ error: "Send seeds as an array of public http/https URLs." }, { status: 400 });

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = new Date().toISOString();
    const seedRows = seeds.map((url: URL) => ({
      url: url.toString(), status: "queued", priority: 10,
      discovered_from: "manual-or-scheduled-seed", next_crawl_at: now, updated_at: now,
    }));
    const { error: seedError } = await db.from("crawl_queue").upsert(seedRows, { onConflict: "url" });
    if (seedError) throw new Error("Could not enqueue seed URLs: " + seedError.message);

    const visited = new Set<string>();
    const indexed: Array<{ url: string; title: string }> = [];
    const skipped: Array<{ url: string; reason: string }> = [];

    while (visited.size < MAX_PAGES_PER_RUN) {
      const currentTime = new Date().toISOString();
      const staleProcessingBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: job, error: jobError } = await db.from("crawl_queue")
        .select("id,url,attempts")
        .or("status.eq.queued,status.eq.failed,and(status.eq.done,next_crawl_at.lte." + currentTime + "),and(status.eq.processing,updated_at.lt." + staleProcessingBefore + ")")
        .lte("next_crawl_at", currentTime)
        .order("priority", { ascending: true })
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (jobError) throw new Error("Could not read crawl queue: " + jobError.message);
      if (!job) break;

      const { error: claimError } = await db.from("crawl_queue")
        .update({ status: "processing", updated_at: new Date().toISOString(), last_error: null })
        .eq("id", job.id);
      if (claimError) throw new Error("Could not claim crawl job: " + claimError.message);

      const candidate = job.url as string;
      const url = normalizeUrl(candidate);
      if (!url) {
        await db.from("crawl_queue").update({ status: "failed", attempts: (job.attempts || 0) + 1, last_error: "Unsafe URL", updated_at: new Date().toISOString() }).eq("id", job.id);
        continue;
      }
      const normalized = url.toString();
      if (visited.has(normalized)) {
        await db.from("crawl_queue").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", job.id);
        continue;
      }
      visited.add(normalized);

      try {
        if (!(await robotsAllows(url))) {
          const reason = "robots.txt disallows crawling or could not be checked";
          skipped.push({ url: normalized, reason });
          await db.from("crawl_queue").update({
            status: "done", attempts: job.attempts || 0, last_error: reason,
            next_crawl_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          }).eq("id", job.id);
          continue;
        }
        const fetched = await fetchPublicHtml(url);
        if (fetched.url.origin !== url.origin && isBlockedHost(fetched.url.hostname)) throw new Error("Unsafe redirect destination.");
        const page = extractPage(fetched.html, fetched.url.toString());
        if (page.content.length < 80) {
          const reason = "insufficient readable text";
          skipped.push({ url: normalized, reason });
          await db.from("crawl_queue").update({
            status: "done", attempts: job.attempts || 0, last_error: reason,
            next_crawl_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          }).eq("id", job.id);
          continue;
        }
        const hash = createHash("sha256").update(page.title + "\n" + page.description + "\n" + page.content).digest("hex");
        const { error } = await db.from("web_pages").upsert({
          url: fetched.url.toString(),
          canonical_url: fetched.url.toString(),
          title: page.title,
          content: page.content,
          description: page.description,
          language: page.language,
          domain: fetched.url.hostname.toLowerCase(),
          fetched_at: new Date().toISOString(),
          last_status: 200,
          content_hash: hash,
        }, { onConflict: "url" });
        if (error) throw new Error("Index storage failed: " + error.message);
        indexed.push({ url: fetched.url.toString(), title: page.title });
        await db.from("crawl_queue").update({
          status: "done", attempts: (job.attempts || 0), last_error: null,
          next_crawl_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", job.id);
        const discoveredRows = page.links
          .filter((link) => !visited.has(link))
          .slice(0, 100)
          .map((link) => ({
            url: link, status: "queued", priority: 100,
            discovered_from: fetched.url.toString(),
            next_crawl_at: new Date().toISOString(), updated_at: new Date().toISOString(),
          }));
        if (discoveredRows.length) {
          const { error: enqueueError } = await db.from("crawl_queue").upsert(discoveredRows, {
            onConflict: "url", ignoreDuplicates: true,
          });
          if (enqueueError) throw new Error("Could not enqueue discovered links: " + enqueueError.message);
        }
        await new Promise((resolve) => setTimeout(resolve, 700));
      } catch (error) {
        const reason = error instanceof Error ? error.message : "crawl failed";
        skipped.push({ url: normalized, reason });
        await db.from("crawl_queue").update({
          status: "failed", attempts: (job.attempts || 0) + 1, last_error: reason.slice(0, 1000),
          next_crawl_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", job.id);
      }
    }
    const { count } = await db.from("crawl_queue").select("id", { count: "exact", head: true }).in("status", ["queued", "failed"]);
    const remainingInQueue = count || 0;

    return NextResponse.json({
      ok: true,
      indexedCount: indexed.length,
      attemptedCount: visited.size,
      indexed,
      skipped,
      remainingInQueue,
      note: "Crawl jobs persist in Supabase between runs. This is an incremental owned index, not an instant complete web-scale index.",
    });
  } catch (error) {
    console.error("Crawler error:", error);
    return NextResponse.json({ error: "Crawler request failed. Check the request body and server logs." }, { status: 500 });
  }
}
