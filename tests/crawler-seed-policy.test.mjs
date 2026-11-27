import test from "node:test";
import assert from "node:assert/strict";
import { isCrawlSeedDue } from "../lib/crawler-seed-policy.mjs";

const now = Date.parse("2026-11-27T12:00:00.000Z");

test("new seed URLs are eligible for the first crawl", () => {
  assert.equal(isCrawlSeedDue(undefined, now), true);
});

test("completed seeds are not re-queued before their seven-day refresh time", () => {
  assert.equal(isCrawlSeedDue({
    status: "done",
    next_crawl_at: "2026-12-04T12:00:00.000Z",
  }, now), false);
});

test("completed seeds become eligible when their refresh time is due", () => {
  assert.equal(isCrawlSeedDue({
    status: "done",
    next_crawl_at: "2026-11-27T11:59:59.000Z",
  }, now), true);
});

test("failed seeds respect their retry backoff", () => {
  assert.equal(isCrawlSeedDue({
    status: "failed",
    next_crawl_at: "2026-11-27T13:00:00.000Z",
  }, now), false);
});

test("failed seeds can be retried after their backoff expires", () => {
  assert.equal(isCrawlSeedDue({
    status: "failed",
    next_crawl_at: "2026-11-27T11:00:00.000Z",
  }, now), true);
});

test("queued and processing seeds are never reset by the daily seed list", () => {
  for (const status of ["queued", "processing"]) {
    assert.equal(isCrawlSeedDue({
      status,
      next_crawl_at: "2026-11-27T10:00:00.000Z",
    }, now), false);
  }
});

test("invalid refresh timestamps fail closed", () => {
  assert.equal(isCrawlSeedDue({
    status: "done",
    next_crawl_at: "not-a-date",
  }, now), false);
});
