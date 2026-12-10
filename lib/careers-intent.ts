/**
 * Detects chat messages that the Xedruo Careers plugin can answer: finding
 * jobs, and the person's own applications or saved jobs. Pure functions with
 * no server imports so they can be unit tested. Detection is deliberately
 * conservative: when unsure, the normal Xedrion answer runs instead.
 */

export type CareersIntent =
  | { kind: "applications" }
  | { kind: "saved" }
  | {
      kind: "search";
      q: string;
      location: string | null;
      workplace: "remote" | "hybrid" | "onsite" | null;
      type: "full_time" | "part_time" | "contract" | "internship" | "freelance" | "temporary" | null;
    };

const JOB_NOUN = String.raw`(?:jobs?|vacanc(?:y|ies)|job openings?|openings?|positions?|roles?|internships?|work opportunit(?:y|ies)|job opportunit(?:y|ies))`;
const SEARCH_VERB = String.raw`(?:find|search(?:ing)?|look(?:ing)? for|show(?: me)?|list|any|available|open|recommend|latest|new|who(?:'s| is) hiring|hiring|seeking)`;

const APPLICATIONS = [
  /\b(?:my|i)\b[^.?!]{0,40}\b(?:job )?applications?\b/i,
  /\bapplication status(?:es)?\b/i,
  /\b(?:did|have|has) (?:i|my application)\b[^.?!]{0,30}\b(?:shortlisted|hired|rejected|selected|interview(?:ed)?|accepted)\b/i,
  /\bjobs? (?:that )?i(?:'ve| have)? applied (?:for|to)\b/i,
  /\bwhere (?:have|did) i appl(?:y|ied)\b/i,
];
const SAVED = [/\bmy saved jobs?\b/i, /\bsaved jobs?\b[^.?!]{0,20}\b(?:list|show|see)\b/i, /\bjobs? (?:that )?i(?:'ve| have)? (?:saved|bookmarked)\b/i, /\b(?:show|list|see)\b[^.?!]{0,15}\bsaved jobs?\b/i];

const SEARCH = [
  new RegExp(String.raw`\b${SEARCH_VERB}\b[^.?!]{0,60}\b${JOB_NOUN}\b`, "i"),
  new RegExp(String.raw`\b${JOB_NOUN}\s+(?:in|at|near|around|for|based in)\b`, "i"),
  /\b(?:remote|hybrid|on-?site|part[- ]time|full[- ]time|contract|freelance|entry[- ]level|graduate|junior|senior)\s+(?:jobs?|roles?|positions?|vacancies|work)\b/i,
  /\bwho(?:'s| is) hiring\b/i,
];

/** Advice and writing requests that mention jobs but aren't asking for listings. */
const ADVICE = /\b(?:how (?:to|do i|can i|should i)|tips?|advice|write|writing|cover letter|resume|cv|interview questions|prepare|salary negotiation|steve jobs)\b/i;
const STRONG_SEARCH = /\b(?:find|search|show me|list|who(?:'s| is) hiring)\b/i;

const NOT_A_PLACE = new Set([
  "tech", "technology", "it", "finance", "banking", "marketing", "sales", "engineering", "healthcare", "health",
  "education", "design", "data", "software", "accounting", "law", "legal", "hr", "media", "the", "a", "an", "my", "this", "that",
  "general", "customer service", "operations", "logistics", "retail", "hospitality", "nursing", "construction",
]);

const STOP_WORDS = new Set([
  "find", "search", "searching", "look", "looking", "for", "show", "me", "list", "any", "available", "open", "recommend",
  "latest", "new", "who", "whos", "is", "hiring", "seeking", "jobs", "job", "vacancy", "vacancies", "openings", "opening",
  "positions", "position", "roles", "role", "internships", "internship", "work", "opportunities", "opportunity", "please",
  "can", "you", "i", "a", "an", "the", "in", "at", "near", "around", "based", "are", "there", "what", "which", "some",
  "want", "need", "get", "to", "on", "of", "with", "and", "or", "that", "this", "these", "those", "now", "today", "currently",
  "remote", "hybrid", "onsite", "on-site", "part-time", "full-time", "part", "full", "time", "contract", "freelance", "temporary",
  "xedruo", "careers", "hireuo", "my", "be", "it", "do", "does", "have", "has", "from", "into", "as",
]);

function detectWorkplace(text: string): "remote" | "hybrid" | "onsite" | null {
  if (/\bremote(?:ly)?\b|\bwork from home\b|\bwfh\b/i.test(text)) return "remote";
  if (/\bhybrid\b/i.test(text)) return "hybrid";
  if (/\bon-?site\b|\bin[- ]office\b/i.test(text)) return "onsite";
  return null;
}

function detectType(text: string): Extract<CareersIntent, { kind: "search" }>["type"] {
  if (/\binternships?\b/i.test(text)) return "internship";
  if (/\bpart[- ]time\b/i.test(text)) return "part_time";
  if (/\bfull[- ]time\b/i.test(text)) return "full_time";
  if (/\bcontract(?:or)?\b/i.test(text)) return "contract";
  if (/\bfreelance(?:r)?\b/i.test(text)) return "freelance";
  if (/\btemporary\b|\btemp\b/i.test(text)) return "temporary";
  return null;
}

function detectLocation(text: string): { location: string | null; rest: string } {
  const match = /\b(?:in|near|around|based in)\s+([a-z][a-z .'-]{1,40}?)(?=\s+(?:for|with|that|which|paying|as|and|or|please|right now|today)\b|[?.!,;]|$)/i.exec(text);
  if (!match) return { location: null, rest: text };
  const place = match[1].trim().replace(/\s+/g, " ");
  if (NOT_A_PLACE.has(place.toLowerCase())) return { location: null, rest: text };
  return { location: place, rest: text.slice(0, match.index) + " " + text.slice(match.index + match[0].length) };
}

function keywords(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word))
    .slice(0, 6)
    .join(" ");
}

export function detectCareersIntent(rawQuery: string): CareersIntent | null {
  const query = rawQuery.trim().slice(0, 500);
  if (!query) return null;

  if (APPLICATIONS.some((pattern) => pattern.test(query))) return { kind: "applications" };
  if (SAVED.some((pattern) => pattern.test(query))) return { kind: "saved" };

  if (!SEARCH.some((pattern) => pattern.test(query))) return null;
  if (ADVICE.test(query) && !STRONG_SEARCH.test(query)) return null;

  const { location, rest } = detectLocation(query);
  return {
    kind: "search",
    q: keywords(rest),
    location,
    workplace: detectWorkplace(query),
    type: detectType(query),
  };
}
