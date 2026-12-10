"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CareersApplicationList, CareersJobList } from "@/components/CareersCards";
import type { CareersApplication, CareersJob, CareersMe } from "@/lib/careers-types";

/**
 * "Xedruo Careers" in the plugin marketplace. Adding it lets the person browse
 * jobs and their own applications here, and turns on job answers in chat.
 * Removing it switches both off.
 */

type Status = { available: boolean; added: boolean; personal: boolean; me: CareersMe | null; error?: string };
type Tab = "applications" | "saved" | "search";

async function careersApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/integrations/careers" + path, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((payload as { error?: string }).error || "Xedruo Careers could not complete this request.");
  return payload as T;
}

export default function CareersPluginCard({ hasAccount, onSignIn }: { hasAccount: boolean; onSignIn: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("search");
  const [applications, setApplications] = useState<CareersApplication[] | null>(null);
  const [savedJobs, setSavedJobs] = useState<CareersJob[] | null>(null);
  const [results, setResults] = useState<{ jobs: CareersJob[]; total: number; browseUrl?: string } | null>(null);
  const [keywords, setKeywords] = useState("");
  const [location, setLocation] = useState("");
  const [workplace, setWorkplace] = useState("");
  const [listLoading, setListLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!hasAccount) { setStatus(null); return; }
    setBusy(true); setError("");
    try { setStatus(await careersApi<Status>("")); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not load Xedruo Careers."); }
    finally { setBusy(false); }
  }, [hasAccount]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const me = status?.me && status.me.hasAccount ? status.me : null;
  const personalReady = Boolean(status?.added && status.personal && me);

  const loadTab = useCallback(async (next: Tab) => {
    setTab(next); setError("");
    if (next === "search") return;
    setListLoading(true);
    try {
      if (next === "applications") setApplications((await careersApi<{ applications: CareersApplication[] }>("/applications")).applications);
      else setSavedJobs((await careersApi<{ savedJobs: CareersJob[] }>("/saved-jobs")).savedJobs);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Could not load your Careers data."); }
    finally { setListLoading(false); }
  }, []);

  // Open on the person's applications once we know they have a Careers profile.
  useEffect(() => { if (personalReady) void loadTab("applications"); }, [personalReady, loadTab]);

  async function addPlugin() {
    if (!hasAccount) { onSignIn(); return; }
    setBusy(true); setError("");
    try { await careersApi("", { method: "POST" }); await loadStatus(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not add Xedruo Careers."); setBusy(false); }
  }

  async function removePlugin() {
    if (!window.confirm("Remove Xedruo Careers? Xedrion will stop using your Careers data in this page and in chat. Your Careers account is not affected.")) return;
    setBusy(true); setError("");
    try {
      await careersApi("", { method: "DELETE" });
      setApplications(null); setSavedJobs(null); setResults(null); setTab("search");
      await loadStatus();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Could not remove Xedruo Careers."); setBusy(false); }
  }

  async function search(event: FormEvent) {
    event.preventDefault(); setError(""); setListLoading(true);
    try {
      const query = new URLSearchParams({ q: keywords.trim(), location: location.trim(), workplace, pageSize: "10" });
      setResults(await careersApi<{ jobs: CareersJob[]; total: number; browseUrl?: string }>("/jobs?" + query.toString()));
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Could not search jobs."); }
    finally { setListLoading(false); }
  }

  const added = Boolean(status?.added);
  const unavailable = hasAccount && status !== null && !status.available;
  const statusLabel = added ? "added" : unavailable ? "unavailable" : "not added";

  return <section className="plugin-panel plugin-catalog">
    <h2>Xedruo Careers</h2>
    <p>Find jobs and keep track of your applications on Xedruo Careers without leaving Xedrion.</p>
    {error && <div className="notice error"><p>{error}</p></div>}
    <article className="plugin-card">
      <div className="plugin-card-top">
        <div><strong>Xedruo Careers</strong><small>Jobs, applications and saved jobs from hireuo.xedruo.com</small></div>
        <span className={added ? "plugin-status connected" : "plugin-status"}>{statusLabel}</span>
      </div>
      {!added && <p>
        Add Xedruo Careers to search open jobs and see your applications and saved jobs here. Once added, you can also ask in chat,
        for example &ldquo;find remote accountant jobs&rdquo; or &ldquo;what&apos;s the status of my applications?&rdquo;.
        Xedrion only reads your Careers data after you add it, and you can remove it at any time.
      </p>}
      {added && me && <p>
        {me.counts.applications} application{me.counts.applications === 1 ? "" : "s"} · {me.counts.savedJobs} saved job{me.counts.savedJobs === 1 ? "" : "s"}
        {" · "}<a href={me.links.dashboard} target="_blank" rel="noreferrer">Open Xedruo Careers ↗</a>
      </p>}
      {added && status?.personal && status.me && !status.me.hasAccount && <p>
        You don&apos;t have a Xedruo Careers profile yet. <a href={status.me.startUrl} target="_blank" rel="noreferrer">Create your career profile ↗</a> to apply for jobs and track applications. You can still search jobs below.
      </p>}
      {added && !status?.personal && <p>
        Your applications and saved jobs need a Xedruo account sign-in. Sign out and sign in with your Xedruo account to see them. You can still search jobs below.
      </p>}
      <div className="plugin-card-bottom">
        <span>{added ? "Chat can answer job questions" : "Read-only, except saving jobs"}</span>
        <div>{!added
          ? <button type="button" onClick={() => void addPlugin()} disabled={busy || unavailable}>{busy ? "Adding…" : "Add Xedruo Careers"}</button>
          : <button type="button" className="plugin-remove" onClick={() => void removePlugin()} disabled={busy}>Remove</button>}</div>
      </div>
      {unavailable && <small className="plugin-security-note">Xedruo Careers is temporarily unavailable. Please check back later.</small>}

      {added && <div className="plugin-tool-list">
        <div className="careers-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "applications"} className={tab === "applications" ? "active" : ""} onClick={() => void loadTab("applications")} disabled={!personalReady}>My applications</button>
          <button type="button" role="tab" aria-selected={tab === "saved"} className={tab === "saved" ? "active" : ""} onClick={() => void loadTab("saved")} disabled={!personalReady}>Saved jobs</button>
          <button type="button" role="tab" aria-selected={tab === "search"} className={tab === "search" ? "active" : ""} onClick={() => void loadTab("search")}>Find jobs</button>
        </div>
        {listLoading && <p className="plugin-empty">Loading…</p>}
        {!listLoading && tab === "applications" && (applications?.length
          ? <CareersApplicationList applications={applications} />
          : <p className="plugin-empty">You haven&apos;t applied to any jobs on Xedruo Careers yet.</p>)}
        {!listLoading && tab === "saved" && (savedJobs?.length
          ? <CareersJobList key={savedJobs.map((job) => job.id).join()} jobs={savedJobs} canSave initiallySaved />
          : <p className="plugin-empty">You haven&apos;t saved any jobs yet.</p>)}
        {tab === "search" && <>
          <form className="plugin-connect-form careers-search" onSubmit={(event) => void search(event)}>
            <label>Keywords <input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="e.g. accountant, designer" maxLength={200} /></label>
            <label>Location <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Lagos" maxLength={80} /></label>
            <label>Workplace <select value={workplace} onChange={(event) => setWorkplace(event.target.value)}>
              <option value="">Any</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
            </select></label>
            <button type="submit" disabled={listLoading}>{listLoading ? "Searching…" : "Search jobs"}</button>
          </form>
          {!listLoading && results && (results.jobs.length
            ? <><small className="plugin-security-note">{results.total} open job{results.total === 1 ? "" : "s"} found</small>
                <CareersJobList key={results.jobs.map((job) => job.id).join()} jobs={results.jobs} canSave={personalReady} /></>
            : <p className="plugin-empty">No open jobs match that search. Try fewer words or a wider location.</p>)}
          {results?.browseUrl && <a className="careers-browse" href={results.browseUrl} target="_blank" rel="noreferrer">Browse all jobs on Xedruo Careers ↗</a>}
        </>}
        <small className="plugin-security-note">Tip: you can also ask in chat, like &ldquo;find hybrid marketing jobs in Abuja&rdquo; or &ldquo;did I get shortlisted?&rdquo;.</small>
      </div>}
    </article>
    {!hasAccount && <small className="plugin-security-note">Sign in to Xedrion to add Xedruo Careers.</small>}
  </section>;
}
