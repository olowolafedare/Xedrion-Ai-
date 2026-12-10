"use client";

import { useState } from "react";
import type { CareersApplication, CareersCards as Cards, CareersJob } from "@/lib/careers-types";

/**
 * Job and application cards from the Xedruo Careers plugin. Used under chat
 * answers and inside the plugin marketplace card. Applying always happens on
 * Xedruo Careers itself; the cards link there.
 */

function formatDate(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatSalary(salary: CareersJob["salary"]) {
  if (!salary || (salary.min === null && salary.max === null)) return "";
  const amount = (value: number | null) => (value === null ? "" : value.toLocaleString());
  const range = salary.min !== null && salary.max !== null && salary.min !== salary.max
    ? amount(salary.min) + "–" + amount(salary.max)
    : amount(salary.min ?? salary.max);
  return [salary.currency, range].filter(Boolean).join(" ");
}

export function CareersJobList({ jobs, canSave, initiallySaved = false }: { jobs: CareersJob[]; canSave: boolean; initiallySaved?: boolean }) {
  const [saved, setSaved] = useState<Record<string, boolean>>(() => Object.fromEntries(jobs.map((job) => [job.id, initiallySaved])));
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  async function toggleSave(job: CareersJob) {
    setBusyId(job.id); setError("");
    const save = !saved[job.id];
    try {
      const response = await fetch(
        "/api/integrations/careers/saved-jobs" + (save ? "" : "?jobId=" + encodeURIComponent(job.id)),
        { method: save ? "POST" : "DELETE", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: save ? JSON.stringify({ jobId: job.id }) : undefined },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not update your saved jobs.");
      setSaved((items) => ({ ...items, [job.id]: save }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update your saved jobs.");
    } finally { setBusyId(""); }
  }

  if (!jobs.length) return null;
  return <div className="careers-list">
    {error && <p className="careers-error" role="alert">{error}</p>}
    {jobs.map((job) => {
      const salary = formatSalary(job.salary);
      return <article className="careers-item" key={job.id}>
        <div className="careers-item-head">
          <div><strong>{job.title}</strong><span>{job.company.name}</span></div>
          {!job.open && <span className="careers-pill">Closed</span>}
        </div>
        <small className="careers-meta">{[job.location, job.workplaceType, job.employmentType, salary].filter(Boolean).join(" · ")}</small>
        {job.summary && <p>{job.summary}</p>}
        <div className="careers-actions">
          <small>Posted {formatDate(job.postedAt)}{job.deadline ? " · Apply by " + formatDate(job.deadline) : ""}</small>
          <div>
            {canSave && <button type="button" onClick={() => void toggleSave(job)} disabled={busyId === job.id}>{saved[job.id] ? "Saved ✓" : "Save"}</button>}
            <a href={job.url} target="_blank" rel="noreferrer">{job.open ? "View & apply ↗" : "View ↗"}</a>
          </div>
        </div>
      </article>;
    })}
  </div>;
}

export function CareersApplicationList({ applications }: { applications: CareersApplication[] }) {
  if (!applications.length) return null;
  return <div className="careers-list">
    {applications.map((item) => <article className="careers-item" key={item.id}>
      <div className="careers-item-head">
        <div><strong>{item.job.title}</strong><span>{item.job.company.name}</span></div>
        <span className={"careers-pill careers-status-" + item.status}>{item.statusLabel}</span>
      </div>
      <small className="careers-meta">Applied {formatDate(item.submittedAt)} · Updated {formatDate(item.updatedAt)}{item.job.location ? " · " + item.job.location : ""}</small>
      <div className="careers-actions"><span />
        <div><a href={item.url} target="_blank" rel="noreferrer">View application ↗</a></div>
      </div>
    </article>)}
  </div>;
}

/** Cards shown under a chat answer that came from the Xedruo Careers plugin. */
export default function CareersChatCards({ cards }: { cards: Cards }) {
  const hasJobs = Boolean(cards.jobs?.length);
  const hasApplications = Boolean(cards.applications?.length);
  if (!hasJobs && !hasApplications && !cards.startUrl && !cards.browseUrl) return null;
  return <section className="careers-chat-cards" aria-label="Results from Xedruo Careers">
    <div className="careers-chat-heading"><strong>From Xedruo Careers</strong>{typeof cards.total === "number" && (hasJobs || hasApplications) && <small>{cards.total} {cards.kind === "applications" ? "application(s)" : cards.kind === "saved" ? "saved job(s)" : "matching job(s)"}</small>}</div>
    {hasJobs && <CareersJobList jobs={cards.jobs || []} canSave={cards.kind === "search" || cards.kind === "saved"} initiallySaved={cards.kind === "saved"} />}
    {hasApplications && <CareersApplicationList applications={cards.applications || []} />}
    <div className="careers-chat-links">
      {cards.startUrl && <a href={cards.startUrl} target="_blank" rel="noreferrer">Create your career profile ↗</a>}
      {cards.browseUrl && <a href={cards.browseUrl} target="_blank" rel="noreferrer">Browse all jobs on Xedruo Careers ↗</a>}
    </div>
  </section>;
}
