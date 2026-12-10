import test from "node:test";
import assert from "node:assert/strict";
import { parseCareersJobs } from "../lib/careers-parse.ts";

// Trimmed from the public https://hireuo.xedruo.com/jobs page (classes shortened).
const card = (slug, inner) => `<a class="flex h-full" href="/jobs/${slug}">${inner}</a>`;
const head = (company, location, type) =>
  `<div class="flex"><span class="grid">${company[0]}</span><div class="min-w-0"><p class="truncate">${company}</p><p class="mt-0.5">${location}</p></div><span class="ml-auto">${type}</span></div>`;

const PAGE = `<html><body><a href="/jobs">Find a job</a><div class="grid">` +
  card("accountant-bb8e8709", head("Hiring &amp; Co", "Remote", "Full-time") +
    `<h2 class="mt-3.5">Accountant</h2><p class="line-clamp-2">Keep the books &#x27;tidy&#x27;</p><p class="mt-auto">Remote · <!-- -->Posted<!-- --> <!-- -->Dec 5, 2026</p>`) +
  // Streamed card: title, description and footer arrive later in hidden segments.
  card("jobber-man-d418fcc8", head("Xedruo", "Great Britain", "Contract") +
    `<template id="P:2"></template><template id="P:3"></template><template id="P:4"></template>`) +
  `</div><div hidden id="S:2"><h2 class="mt-3.5">Warehouse lead</h2></div><script>$RS("S:2","P:2")</script>` +
  `<div hidden id="S:3"><p class="line-clamp-2">Run the night shift</p></div><script>$RS("S:3","P:3")</script>` +
  `<div hidden id="S:4"><p class="mt-auto">On-site · <!-- -->Posted<!-- --> <!-- -->Dec 2, 2026</p></div><script>$RS("S:4","P:4")</script>` +
  `</body></html>`;

test("reads job cards from the public jobs page", () => {
  const jobs = parseCareersJobs(PAGE, "https://hireuo.xedruo.com");
  assert.equal(jobs.length, 2);
  assert.deepEqual(jobs[0], {
    slug: "accountant-bb8e8709",
    title: "Accountant",
    company: "Hiring & Co",
    location: "Remote",
    employmentType: "Full-time",
    workplaceType: "Remote",
    posted: "Dec 5, 2026",
    summary: "Keep the books 'tidy'",
    url: "https://hireuo.xedruo.com/jobs/accountant-bb8e8709",
  });
});

test("fills in cards whose content is streamed later in the page", () => {
  const job = parseCareersJobs(PAGE, "https://hireuo.xedruo.com")[1];
  assert.equal(job.title, "Warehouse lead");
  assert.equal(job.company, "Xedruo");
  assert.equal(job.location, "Great Britain");
  assert.equal(job.employmentType, "Contract");
  assert.equal(job.workplaceType, "On-site");
  assert.equal(job.posted, "Dec 2, 2026");
  assert.equal(job.summary, "Run the night shift");
});

test("returns nothing for a page without job cards", () => {
  assert.deepEqual(parseCareersJobs("<html><a href=\"/jobs\">Jobs</a></html>", "https://hireuo.xedruo.com"), []);
  assert.deepEqual(parseCareersJobs("", "https://hireuo.xedruo.com"), []);
});
