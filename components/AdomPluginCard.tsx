"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AdomProductList } from "@/components/AdomCards";
import type { AdomProduct } from "@/lib/adom-types";

/**
 * "Adom Global Commerce" in the plugin marketplace. Adding it lets the person
 * search products on Adom here and in chat. Removing it switches both off.
 */

type Results = { products: AdomProduct[]; total: number; url: string };

async function adomApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/integrations/adom" + path, { credentials: "same-origin", cache: "no-store", ...init });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((payload as { error?: string }).error || "Adom Global Commerce could not complete this request.");
  return payload as T;
}

export default function AdomPluginCard({ hasAccount, onSignIn }: { hasAccount: boolean; onSignIn: () => void }) {
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keywords, setKeywords] = useState("");
  const [location, setLocation] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Results | null>(null);

  const loadStatus = useCallback(async () => {
    if (!hasAccount) { setAdded(false); setResults(null); return; }
    try { setAdded((await adomApi<{ added: boolean }>("")).added); }
    catch { setAdded(false); }
  }, [hasAccount]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  async function addPlugin() {
    if (!hasAccount) { onSignIn(); return; }
    setBusy(true); setError("");
    try { await adomApi("", { method: "POST" }); setAdded(true); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not add Adom Global Commerce."); }
    finally { setBusy(false); }
  }

  async function removePlugin() {
    setBusy(true); setError("");
    try { await adomApi("", { method: "DELETE" }); setAdded(false); setResults(null); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not remove Adom Global Commerce."); }
    finally { setBusy(false); }
  }

  async function search(event: FormEvent) {
    event.preventDefault(); setError(""); setSearching(true);
    try { setResults(await adomApi<Results>("/products?" + new URLSearchParams({ q: keywords.trim(), location: location.trim() }).toString())); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not search products."); }
    finally { setSearching(false); }
  }

  return <section className="plugin-panel plugin-catalog">
    <article className="plugin-card">
      <div className="plugin-card-top">
        <div><strong>Adom Global Commerce</strong><small>Products from adom-global-commerce.xedruo.com</small></div>
        <span className={added ? "plugin-status connected" : "plugin-status"}>{added ? "added" : "not added"}</span>
      </div>
      <div className="plugin-card-bottom">
        <div>{!added
          ? <button type="button" onClick={() => void addPlugin()} disabled={busy}>{busy ? "Adding…" : "Add"}</button>
          : <button type="button" className="plugin-remove" onClick={() => void removePlugin()} disabled={busy}>Remove</button>}</div>
      </div>
      {error && <small className="plugin-security-note" role="alert">{error}</small>}
      {added && <div className="plugin-tool-list">
        <form className="plugin-connect-form" onSubmit={(event) => void search(event)}>
          <input aria-label="Product or brand" value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="Product or brand" maxLength={100} />
          <input aria-label="Location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location" maxLength={100} />
          <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button>
        </form>
        {results && (results.products.length
          ? <AdomProductList products={results.products} />
          : <p className="plugin-empty">No products match that search.</p>)}
        {results && <a className="careers-browse" href={results.url} target="_blank" rel="noreferrer">Browse Adom Global Commerce ↗</a>}
      </div>}
    </article>
  </section>;
}
