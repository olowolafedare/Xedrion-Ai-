"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CareersJobList } from "@/components/CareersCards";
import type { CareersJob } from "@/lib/careers-types";

/**
 * "Xedruo Careers" in the plugin marketplace. Adding it lets the person search
 * open jobs on hireuo.xedruo.com here and in chat. Removing it switches both off.
 */

type Results = { jobs: CareersJob[]; total: number; url: string };

async function careersApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/integrations/careers" + path, { credentials: "same-origin", cache: "no-store", ...init });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((payload as { error?: string }).error || "Xedruo Careers could not complete this request.");
  return payload as T;
}

export default function CareersPluginCard({ hasAccount, onSignIn }: { hasAccount: boolean; onSignIn: () => void }) {
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keywords, setKeywords] = useState("");
  const [location, setLocation] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Results | null>(null);

  const loadStatus = useCallback(async () => {
    if (!hasAccount) { setAdded(false); return; }
    try { setAdded((await careersApi<{ added: boolean }>("")).added); }
    catch { setAdded(false); }
  }, [hasAccount]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  async function addPlugin() {
    if (!hasAccount) { onSignIn(); return; }
    setBusy(true); setError("");
    try { await careersApi("", { method: "POST" }); setAdded(true); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not add Xedruo Careers."); }
    finally { setBusy(false); }
  }

  async function removePlugin() {
    setBusy(true); setError("");
    try { await careersApi("", { method: "DELETE" }); setAdded(false); setResults(null); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not remove Xedruo Careers."); }
    finally { setBusy(false); }
  }

  async function search(event: FormEvent) {
    event.preventDefault(); setError(""); setSearching(true);
    try { setResults(await careersApi<Results>("/jobs?" + new URLSearchParams({ q: keywords.trim(), location: location.trim() }).toString())); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not search jobs."); }
    finally { setSearching(false); }
  }

  return <section className="plugin-panel plugin-catalog">
    <article className="plugin-card">
      <div className="plugin-card-top">
        <div><strong>Xedruo Careers</strong><small>Open jobs from hireuo.xedruo.com</small></div>
        <span className={added ? "plugin-status connected" : "plugin-status"}>{added ? "added" : "not added"}</span>
      </div>
      <p>{added ? "Search jobs here or ask in chat." : "Add Xedruo Careers to search jobs here and in chat."}</p>
      <div className="plugin-card-bottom">
        <span>Public job listings</span>
        <div>{!added
          ? <button type="button" onClick={() => void addPlugin()} disabled={busy}>{busy ? "Adding…" : "Add"}</button>
          : <button type="button" className="plugin-remove" onClick={() => void removePlugin()} disabled={busy}>Remove</button>}</div>
      </div>
      {error && <small className="plugin-security-note" role="alert">{error}</small>}
      {added && <div className="plugin-tool-list">
        <form className="plugin-connect-form careers-search" onSubmit={(event) => void search(event)}>
          <input aria-label="Job title or keyword" value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="Job title or keyword" maxLength={100} />
          <input aria-label="Location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City or remote" maxLength={100} />
          <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button>
        </form>
        {results && (results.jobs.length
          ? <CareersJobList key={results.url} jobs={results.jobs} />
          : <p className="plugin-empty">No open jobs match that search.</p>)}
        {results && <a className="careers-browse" href={results.url} target="_blank" rel="noreferrer">See all on Xedruo Careers ↗</a>}
      </div>}
    </article>
  </section>;
}
