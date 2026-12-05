import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import { discardResponseBody, readLimitedText } from "@/lib/crawler-response.mjs";
import { isCrawlSeedDue } from "@/lib/crawler-seed-policy.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PAGES_PER_RUN = 3;
// Enforced while streaming so chunked responses cannot bypass the crawler's memory bound.
const MAX_HTML_BYTES = 1_500_000;
const USER_AGENT = "XedrionBot/0.1 (+https://xedruo.com; public-web-indexer)";

function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host.includes(":") && (host === "::1" || host === "::" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("::ffff:"))) return true;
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
    if (response.status === 404) {
      await discardResponseBody(response);
      return true;
    }
    if (!response.ok) {
      await discardResponseBody(response);
      return false;
    }
    const text = await readLimitedText(response, 100_000);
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
      await discardResponseBody(response);
      const location = response.headers.get("location");
      if (!location) throw new Error("Invalid redirect.");
      const next = normalizeUrl(location, current.toString());
      if (!next) throw new Error("Unsafe redirect.");
      current = next;
      continue;
    }
    if (!response.ok) {
      await discardResponseBody(response);
      throw new Error("Page returned HTTP " + response.status);
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      await discardResponseBody(response);
      throw new Error("Not an HTML page.");
    }
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_HTML_BYTES) {
      await discardResponseBody(response);
      throw new Error("Page is too large.");
    }
    const html = await readLimitedText(response, MAX_HTML_BYTES);
    return { url: current, html };
  }
  throw new Error("Too many redirects.");
}

export async function POST(request: NextRequest) {
  const secret = process.env.XEDRION_CRAWL_SECRET;
  if (!secret || request.headers.get("x-crawl-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized crawler request." }, { status: 401 });
  }
  const sql = getDb();
  if (!sql) {
    return NextResponse.json({ error: "Configure DATABASE_URL before crawling." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const rawSeeds = Array.isArray(body.seeds) ? body.seeds : [];
    const seeds = rawSeeds.slice(0, 3).map((value: unknown) => typeof value === "string" ? normalizeUrl(value) : null).filter((value: URL | null): value is URL => value !== null);
    if (!seeds.length) return NextResponse.json({ error: "Send seeds as an array of public http/https URLs." }, { status: 400 });

    const seedUrls = seeds.map((seed: URL) => seed.toString());
    const existingSeedRows = await sql`
      select url, status, next_crawl_at
      from crawl_queue
      where url = any(${seedUrls}::text[])
    `;
    const existingSeeds = new Map<string, { status: string; next_crawl_at: Date | string }>();
    for (const row of existingSeedRows as Array<{ url: string; status: string; next_crawl_at: Date | string }>) {
      existingSeeds.set(row.url, row);
    }

    for (const seed of seeds) {
      const seedUrl = seed.toString();
      const existing = existingSeeds.get(seedUrl);
      if (!isCrawlSeedDue(existing)) continue;

      await sql`
        insert into crawl_queue (url, status, priority, discovered_from, next_crawl_at, updated_at)
        values (${seedUrl}, 'queued', 10, 'manual-or-scheduled-seed', now(), now())
        on conflict (url) do update set
          status = 'queued', priority = 10, discovered_from = excluded.discovered_from,
          next_crawl_at = now(), updated_at = now()
        where crawl_queue.status in ('done', 'failed')
          and crawl_queue.next_crawl_at <= now()`;
    }

    const visited = new Set<string>();
    const indexed: Array<{ url: string; title: string }> = [];
    const skipped: Array<{ url: string; reason: string }> = [];

    while (visited.size < MAX_PAGES_PER_RUN) {
      // Atomic claim: SKIP LOCKED lets overlapping runs take different jobs instead of the same one.
      const claimed = await sql`
        update crawl_queue
           set status = 'processing', updated_at = now(), last_error = null
         where id = (
           select id from crawl_queue
            where next_crawl_at <= now()
              and (status in ('queued', 'failed', 'done')
                   or (status = 'processing' and updated_at < now() - interval '15 minutes'))
            order by priority asc, id asc
            for update skip locked
            limit 1
         )
        returning id, url, attempts`;
      const job = claimed[0] as { id: number | string; url: string; attempts: number | null } | undefined;
      if (!job) break;
      const attempts = job.attempts || 0;

      const url = normalizeUrl(job.url);
      if (!url) {
        await sql`update crawl_queue set status = 'failed', attempts = ${attempts + 1}, last_error = 'Unsafe URL', updated_at = now() where id = ${job.id}`;
        continue;
      }
      const normalized = url.toString();
      if (visited.has(normalized)) {
        await sql`update crawl_queue set status = 'done', updated_at = now() where id = ${job.id}`;
        continue;
      }
      visited.add(normalized);

      try {
        if (!(await robotsAllows(url))) {
          const reason = "robots.txt disallows crawling or could not be checked";
          skipped.push({ url: normalized, reason });
          await sql`
            update crawl_queue set status = 'done', attempts = ${attempts}, last_error = ${reason},
              next_crawl_at = now() + interval '7 days', updated_at = now()
            where id = ${job.id}`;
          continue;
        }
        const fetched = await fetchPublicHtml(url);
        if (fetched.url.origin !== url.origin && isBlockedHost(fetched.url.hostname)) throw new Error("Unsafe redirect destination.");
        const page = extractPage(fetched.html, fetched.url.toString());
        if (page.content.length < 80) {
          const reason = "insufficient readable text";
          skipped.push({ url: normalized, reason });
          await sql`
            update crawl_queue set status = 'done', attempts = ${attempts}, last_error = ${reason},
              next_crawl_at = now() + interval '7 days', updated_at = now()
            where id = ${job.id}`;
          continue;
        }
        const hash = createHash("sha256").update(page.title + "\n" + page.description + "\n" + page.content).digest("hex");
        const pageUrl = fetched.url.toString();
        try {
          await sql`
            insert into web_pages (url, canonical_url, title, content, description, language, domain, fetched_at, last_status, content_hash)
            values (${pageUrl}, ${pageUrl}, ${page.title}, ${page.content}, ${page.description}, ${page.language},
                    ${fetched.url.hostname.toLowerCase()}, now(), 200, ${hash})
            on conflict (url) do update set
              canonical_url = excluded.canonical_url, title = excluded.title, content = excluded.content,
              description = excluded.description, language = excluded.language, domain = excluded.domain,
              fetched_at = excluded.fetched_at, last_status = excluded.last_status, content_hash = excluded.content_hash`;
        } catch (error) {
          throw new Error("Index storage failed: " + (error instanceof Error ? error.message : "unknown error"));
        }
        indexed.push({ url: pageUrl, title: page.title });
        await sql`
          update crawl_queue set status = 'done', attempts = ${attempts}, last_error = null,
            next_crawl_at = now() + interval '7 days', updated_at = now()
          where id = ${job.id}`;
        const discovered = page.links.filter((link) => !visited.has(link)).slice(0, 100);
        if (discovered.length) {
          await sql`
            insert into crawl_queue (url, status, priority, discovered_from, next_crawl_at, updated_at)
            select u, 'queued', 100, ${pageUrl}, now(), now() from unnest(${discovered}::text[]) as u
            on conflict (url) do nothing`;
        }
        await new Promise((resolve) => setTimeout(resolve, 700));
      } catch (error) {
        const reason = (error instanceof Error ? error.message : "crawl failed").slice(0, 1000);
        skipped.push({ url: normalized, reason });
        await sql`
          update crawl_queue set status = 'failed', attempts = ${attempts + 1}, last_error = ${reason},
            next_crawl_at = now() + interval '1 hour', updated_at = now()
          where id = ${job.id}`;
      }
    }
    const countRows = await sql`select count(*)::int as n from crawl_queue where status in ('queued', 'failed')`;
    const remainingInQueue = Number(countRows[0]?.n ?? 0);

    return NextResponse.json({
      ok: true,
      indexedCount: indexed.length,
      attemptedCount: visited.size,
      indexed,
      skipped,
      remainingInQueue,
      note: "Crawl jobs persist in the database between runs. This is an incremental owned index, not an instant complete web-scale index.",
    });
  } catch (error) {
    console.error("Crawler error:", error);
    return NextResponse.json({ error: "Crawler request failed. Check the request body and server logs." }, { status: 500 });
  }
}
