import type { CareersJob } from "@/lib/careers-types";

/**
 * Reads the job listings out of the public Xedruo Careers jobs page
 * (https://hireuo.xedruo.com/jobs). Each job there is a link to /jobs/{slug}
 * holding, in order: the company initial, company name, location, job type,
 * the title (h2), a short description, and "Workplace · Posted {date}".
 * Pure function with no server imports so it can be unit tested.
 */

const JOB_LINK = /<a\b[^>]*\bhref="\/jobs\/([a-z0-9][a-z0-9-]{0,200})"[^>]*>([\s\S]*?)<\/a>/gi;

function decode(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function texts(html: string, tag: string): string[] {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi"))].map((match) => decode(match[1]));
}

/**
 * The page is streamed: parts of it arrive later as <div hidden id="S:n">…</div>
 * and are moved into <template id="P:n"> placeholders by a script. Do the same
 * here so every job card is complete.
 */
function stitchStreamedHtml(html: string): string {
  const segments = new Map<string, string>();
  const base = html.replace(
    /<div hidden id="S:(\d+)">([\s\S]*?)<\/div><script>\$RS\("S:\1","P:\1"\)<\/script>/g,
    (_, id: string, content: string) => { segments.set(id, content); return ""; },
  );
  let page = base;
  for (let pass = 0; pass < 10 && segments.size; pass += 1) {
    const next = page.replace(/<template id="P:(\d+)"><\/template>/g, (placeholder, id: string) => segments.get(id) ?? placeholder);
    if (next === page) break;
    page = next;
  }
  return page;
}

export function parseCareersJobs(rawHtml: string, origin: string, limit = 50): CareersJob[] {
  const html = stitchStreamedHtml(rawHtml);
  const jobs: CareersJob[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(JOB_LINK)) {
    const [, slug, inner] = match;
    if (seen.has(slug)) continue;
    const title = texts(inner, "h2")[0] || texts(inner, "h3")[0];
    if (!title) continue; // Not a job card (for example a plain text link).
    seen.add(slug);
    const [company = "", location = "", summary = "", footer = ""] = texts(inner, "p");
    const spans = texts(inner, "span");
    const [workplaceType = "", posted = ""] = footer.includes("Posted")
      ? [footer.split("·").length > 1 ? footer.split("·")[0].trim() : "", footer.replace(/^.*Posted\s*/, "").trim()]
      : ["", ""];
    jobs.push({
      slug,
      title,
      company,
      location,
      employmentType: spans.length > 1 ? spans[spans.length - 1] : "",
      workplaceType,
      posted,
      summary: summary.length > 220 ? summary.slice(0, 217).trimEnd() + "…" : summary,
      url: origin + "/jobs/" + slug,
    });
    if (jobs.length >= limit) break;
  }
  return jobs;
}
