import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { fetchStructuredSportsData } from "../lib/sports-data.ts";

const originalFetch = globalThis.fetch;
const originalSportApiKey = process.env.SPORT_API_KEY;
const originalSportsApiKey = process.env.SPORTS_API_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;

  if (originalSportApiKey === undefined) {
    delete process.env.SPORT_API_KEY;
  } else {
    process.env.SPORT_API_KEY = originalSportApiKey;
  }

  if (originalSportsApiKey === undefined) {
    delete process.env.SPORTS_API_KEY;
  } else {
    process.env.SPORTS_API_KEY = originalSportsApiKey;
  }
});

test("calls SportAPI for football fixtures and converts its response", async () => {
  const requests = [];

  process.env.SPORT_API_KEY = "test-api-key";
  delete process.env.SPORTS_API_KEY;

  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), options });

    if (String(url).includes("sportscore.com")) {
      return Response.json({ matches: [] });
    }

    return Response.json({
      fixtures: [{
        id: 101,
        home_team: "Arsenal",
        away_team: "Chelsea",
        home_score: 2,
        away_score: 1,
        status: "FT",
        date: "2026-11-29T16:00:00Z",
        league_name: "Premier League",
      }],
    });
  };

  const results = await fetchStructuredSportsData("football fixtures");

  const sportApiRequests = requests.filter((request) =>
    request.url.includes("sportapi.ai")
  );

  assert.equal(sportApiRequests.length, 3);

  for (const request of sportApiRequests) {
    assert.match(request.url, /\/api\/fixtures\/date\/\d{4}-\d{2}-\d{2}$/);
    assert.equal(request.options.headers["X-Api-Key"], "test-api-key");
  }

  assert.equal(results.length, 1);
  assert.match(results[0].title, /Arsenal 2-1 Chelsea/);
  assert.match(results[0].snippet, /Premier League/);
});

test("does not call SportAPI when no API key is configured", async () => {
  delete process.env.SPORT_API_KEY;
  delete process.env.SPORTS_API_KEY;

  const requests = [];

  globalThis.fetch = async (url) => {
    requests.push(String(url));
    return Response.json({ matches: [] });
  };

  await fetchStructuredSportsData("football fixtures");

  assert.equal(
    requests.some((url) => url.includes("sportapi.ai")),
    false
  );
});
