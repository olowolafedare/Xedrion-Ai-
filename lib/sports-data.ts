export type SportsDataSource = {
  title: string;
  url: string;
  snippet: string;
  datePublished?: string;
};

type SportName = "football" | "basketball" | "cricket" | "tennis";

const SPORT_PATTERNS: Array<[RegExp, SportName]> = [
  [/\b(football|soccer|premier league|champions league|la liga|serie a|bundesliga|ligue 1|fifa|uefa|afcon|caf)\b/i, "football"],
  [/\b(basketball|nba|wnba|euroleague|ncaa basketball)\b/i, "basketball"],
  [/\b(cricket|ipl|test match|t20|odi|ashes)\b/i, "cricket"],
  [/\b(tennis|atp|wta|grand slam|wimbledon|roland garros|us open|australian open)\b/i, "tennis"],
];

export function detectSportsCategory(query: string): SportName | null {
  return SPORT_PATTERNS.find(([pattern]) => pattern.test(query))?.[1] ?? null;
}

function dateString(offsetDays = 0): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function toSources(payload: unknown, provider: string, sport: SportName): SportsDataSource[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const raw = Array.isArray(root.fixtures) ? root.fixtures
    : Array.isArray(root.matches) ? root.matches
    : Array.isArray(root.data) ? root.data
    : Array.isArray((root.data as Record<string, unknown> | undefined)?.matches) ? ((root.data as Record<string, unknown>).matches as unknown[])
    : [];
  return raw.slice(0, 100).flatMap((entry: unknown) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    const home = (typeof item.home_team === "string" ? item.home_team : typeof item.home === "string" ? item.home : (item.home as Record<string, unknown> | undefined)?.name) || "";
    const away = (typeof item.away_team === "string" ? item.away_team : typeof item.away === "string" ? item.away : (item.away as Record<string, unknown> | undefined)?.name) || "";
    const homeScore = item.home_score ?? (item.home as Record<string, unknown> | undefined)?.score;
    const awayScore = item.away_score ?? (item.away as Record<string, unknown> | undefined)?.score;
    const status = String(item.status ?? item.status_text ?? "status unavailable");
    const date = String(item.date ?? item.datetime ?? item.start ?? item.time ?? item.kickoff_utc ?? "");
    const league = String(item.league_name ?? (item.league as Record<string, unknown> | undefined)?.name ?? "Competition unavailable");
    if (!home || !away) return [];
    const score = homeScore !== null && homeScore !== undefined && awayScore !== null && awayScore !== undefined
      ? String(homeScore) + "-" + String(awayScore) : "score not available";
    const title = home + " " + score + " " + away + " (" + status + ")";
    const snippet = [provider, "Sport: " + String(item.sport ?? "sports"), "Competition: " + league, "Event date: " + date, "Status: " + status, "Score: " + score].join(" | ");
    return [{
      title,
      url: provider === "SportScore" && item.slug ? "https://sportscore.com/api/widget/match/?sport=" + sport + "&slug=" + encodeURIComponent(String(item.slug)) : provider === "SportScore" ? "https://sportscore.com/" : item.id !== undefined ? "https://sportapi.ai/api/" + (sport === "basketball" ? "basketball/games/" : "fixtures/") + String(item.id) : "https://sportapi.ai/docs",
      snippet,
      ...(date ? { datePublished: date } : {}),
    }];
  });
}

async function safeJson(url: string, provider: string, headers?: HeadersInit): Promise<unknown> {
  try {
    const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(9000) });
    if (!response.ok) {
      console.error("Sports data provider request failed", provider, response.status, new URL(url).hostname);
      return null;
    }
    console.info("Sports data provider request succeeded", provider, response.status);
    return await response.json();
  } catch (error) {
    console.error("Sports data provider request error", provider, error);
    return null;
  }
}

export async function fetchStructuredSportsData(query: string, teamName?: string | null): Promise<SportsDataSource[]> {
  const sport = detectSportsCategory(query) ?? (teamName ? "football" : null);
  if (!sport) return [];
  const latestOrLive = /\b(live|score|scores|result|results|last match|latest match|fixture|fixtures|standings|table|today|yesterday|current|latest|recent)\b/i.test(query);
  if (!latestOrLive) return [];

  const tasks: Array<Promise<SportsDataSource[]>> = [];
  const sportScoreUrl = "https://sportscore.com/api/widget/matches/?sport=" + sport + "&limit=50&src=xedrion-ai.vercel.app";
  tasks.push(safeJson(sportScoreUrl, "SportScore").then((payload) => toSources(payload, "SportScore", sport)));
  if (teamName) {
    const teamSlug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const teamUrl = "https://sportscore.com/api/widget/team/?sport=" + sport + "&slug=" + encodeURIComponent(teamSlug) + "&limit=20&src=xedrion-ai.vercel.app";
    tasks.push(safeJson(teamUrl, "SportScore").then((payload) => toSources(payload, "SportScore", sport)));
  }

  const apiKey = process.env.SPORT_API_KEY || process.env.SPORTS_API_KEY;
  if (apiKey && (sport === "football" || sport === "basketball")) {
    const lookbackDays = /\b(last|latest|most recent|recent)\s+(completed\s+)?(match|game|result|score)/i.test(query) ? 14 : 2;
    const dates = Array.from({ length: lookbackDays + 1 }, (_, index) => dateString(-index));
    if (sport === "football") {
      tasks.push(Promise.all(dates.map((date) =>
        safeJson("https://sportapi.ai/api/fixtures/date/" + date, "SportAPI", { "X-Api-Key": apiKey })
      )).then((payloads) => payloads.flatMap((payload) => toSources(payload, "SportAPI", sport))));
    } else {
      tasks.push(Promise.all(dates.map((date) =>
        safeJson("https://sportapi.ai/api/basketball/games/date/" + date, "SportAPI", { "X-Api-Key": apiKey })
      )).then((payloads) => payloads.flatMap((payload) => toSources(payload, "SportAPI", sport))));
    }
  }

  const groups = await Promise.all(tasks);
  const seen = new Set<string>();
  const latestCompletedRequest = /\b(last|latest|most recent|recent)\s+(?:confirmed\s+)?(?:completed\s+)?(?:match|game|result|score)/i.test(query);
  const teamTerms = query.toLowerCase().match(/[a-z]{3,}/g)?.filter((term) => !new Set(["last", "latest", "recent", "most", "confirmed", "completed", "match", "matches", "game", "games", "score", "scores", "result", "results", "fixture", "fixtures", "standings", "table", "today", "yesterday", "current", "live", "football", "soccer", "basketball", "cricket", "tennis", "played", "news", "transfer", "injury", "injuries", "update", "updates"]).has(term)) ?? [];
  return groups.flat().filter((source) => {
    const key = source.title.toLowerCase() + "|" + source.snippet;
    if (seen.has(key)) return false;
    seen.add(key);
    if (teamTerms.length && !teamTerms.some((term) => (source.title + " " + source.snippet).toLowerCase().includes(term))) return false;
    if (latestCompletedRequest) {
      const status = source.snippet.match(/Status:\s*([^|]+)/i)?.[1]?.trim() ?? "";
      const dateText = source.snippet.match(/Event date:\s*([^|]+)/i)?.[1]?.trim() ?? "";
      const scoreConfirmed = !/score not available/i.test(source.title + " " + source.snippet);
      const completed = /\b(FT|AET|PEN|finished|complete|completed|full time|ended|closed)\b/i.test(status);
      const eventTime = Date.parse(dateText);
      if (!completed || !scoreConfirmed || !Number.isFinite(eventTime) || eventTime > Date.now()) return false;
    }
    return true;
  }).slice(0, 50);
}
