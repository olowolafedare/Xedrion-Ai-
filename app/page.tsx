"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type Source = { title: string; url: string; snippet?: string };
type SearchResult = { answer: string; sources: Source[]; cached?: boolean; message?: string };

const suggestions = [
  "Explain a complex idea in simple terms",
  "Compare the latest developments in AI",
  "Find reliable resources for studying",
];

export default function Home() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function search(event?: FormEvent, preset?: string) {
    event?.preventDefault();
    const q = (preset ?? query).trim();
    if (!q || loading) return;
    setQuery(q);
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Search could not be completed.");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="Xedrion AI home"><span className="brand-mark">X</span><span>XEDRION <b>AI</b></span></Link>
        <span className="global-label"><span className="status-dot" /> Worldwide search</span>
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="sparkle">✳</span> KNOW MORE. GO FURTHER.</div>
        <h1>Answers that take<br /><em>you further.</em></h1>
        <p className="intro">Explore the web, connect the dots, and get clear answers backed by sources.</p>

        <form className="search-box" onSubmit={(e) => search(e)}>
          <label className="sr-only" htmlFor="query">Ask anything</label>
          <textarea id="query" rows={2} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void search(); } }} placeholder="Ask anything. Search the world..." />
          <div className="search-controls">
            <span className="search-hint">Worldwide · Source-backed answers</span>
            <button type="submit" disabled={!query.trim() || loading} aria-label="Search">
              {loading ? <span className="spinner" /> : <>Search <span aria-hidden="true">↗</span></>}
            </button>
          </div>
        </form>

        <div className="suggestions">
          <span className="suggestion-label">TRY ASKING</span>
          {suggestions.map((item) => <button key={item} className="suggestion" onClick={() => void search(undefined, item)}>{item}<span>↗</span></button>)}
        </div>
      </section>

      {(loading || error || result) && <section className="results" aria-live="polite">
        {loading && <div className="loading-line"><span className="spinner dark" /> Searching trusted web sources and preparing your answer…</div>}
        {error && <div className="notice error"><b>Search setup needed</b><p>{error}</p><p>The app interface is ready. Search providers and caching must be configured before live results can be returned.</p></div>}
        {result && <>
          <div className="result-heading"><span className="eyebrow">XEDRION RESPONSE</span>{result.cached && <span className="cache-pill">⚡ Cached answer</span>}</div>
          <article className="answer-card"><p>{result.answer}</p>{result.message && <small>{result.message}</small>}</article>
          {result.sources.length > 0 && <div className="sources"><h2>Sources</h2>{result.sources.map((source, i) => <a className="source-card" key={source.url} href={source.url} target="_blank" rel="noreferrer"><span className="source-number">{i + 1}</span><span><b>{source.title}</b><small>{source.url}</small>{source.snippet && <p>{source.snippet}</p>}</span><span>↗</span></a>)}</div>}
          <button className="share-button" onClick={() => { const text = encodeURIComponent(result.answer + (result.sources.length ? "\n\nSources:\n" + result.sources.map(s => s.url).join("\n") : "")); window.open("https://wa.me/?text=" + text, "_blank", "noopener,noreferrer"); }}>Share answer on WhatsApp ↗</button>
        </>}
      </section>}

      <footer className="footer"><div><span className="footer-mark">X</span> Built for a world of questions.</div><span>Global by design · Sources matter</span></footer>
    </main>
  );
}