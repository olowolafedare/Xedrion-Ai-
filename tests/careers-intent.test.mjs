import test from "node:test";
import assert from "node:assert/strict";
import { detectCareersIntent } from "../lib/careers-intent.ts";

test("finds job searches with keywords, location, workplace and type", () => {
  assert.deepEqual(detectCareersIntent("Find me accountant jobs in Lagos"), {
    kind: "search", q: "accountant", location: "Lagos", workplace: null, type: null,
  });
  assert.deepEqual(detectCareersIntent("any remote software engineer roles?"), {
    kind: "search", q: "software engineer", location: null, workplace: "remote", type: null,
  });
  assert.deepEqual(detectCareersIntent("part-time jobs near Abuja for students"), {
    kind: "search", q: "students", location: "Abuja", workplace: null, type: "part_time",
  });
  assert.equal(detectCareersIntent("Who is hiring data analysts?")?.kind, "search");
  assert.equal(detectCareersIntent("show me internships")?.kind, "search");
});

test("industries after 'in' are keywords, not places", () => {
  const intent = detectCareersIntent("find jobs in tech");
  assert.equal(intent?.kind, "search");
  assert.equal(intent.location, null);
  assert.equal(intent.q, "tech");
});

test("recognises the person's own applications and saved jobs", () => {
  assert.deepEqual(detectCareersIntent("What's the status of my job applications?"), { kind: "applications" });
  assert.deepEqual(detectCareersIntent("did I get shortlisted for the Paystack role?"), { kind: "applications" });
  assert.deepEqual(detectCareersIntent("jobs I applied for"), { kind: "applications" });
  assert.deepEqual(detectCareersIntent("show my saved jobs"), { kind: "saved" });
});

test("leaves ordinary questions alone", () => {
  for (const query of [
    "Who was Steve Jobs?",
    "How to write a cover letter for a job",
    "tips for a job interview",
    "what is the role of the World Bank",
    "Explain how photosynthesis works",
    "latest Arsenal result",
    "",
  ]) {
    assert.equal(detectCareersIntent(query), null, query);
  }
});
