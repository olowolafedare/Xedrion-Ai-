"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type Source = { title: string; url: string; snippet?: string };
type SearchResult = { answer: string; sources: Source[]; cached?: boolean; message?: string };

const suggestions = [
  "What is happening in artificial intelligence?",
  "Explain a complex idea simply",
  "Find reliable sources about climate change",
];

const quickGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|how are you)[!.?\s]*$/i;

export default function Home() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState("Search");
  const [history, setHistory] = useState<string[]>([]);

  function newChat() {
    setQuery("");
    setResult(null);
    setError("");
    setLoading(false);
    setActiveView("Search");
    setMenuOpen(false);
  }

  async function search(event?: FormEvent, preset?: string) {
    event?.preventDefault();
    const q = (preset ?? query).trim();
    if (!q || loading) return;
    setQuery(q);
    setLoading(true);
    setError("");
    setResult(null);
    setActiveView("Search");
    setHistory((items) => [q, ...items.filter((item) => item !== q)].slice(0, 8));

    // Keep basic conversation natural; a greeting should not require web-index coverage.
    if (quickGreeting.test(q)) {
      setResult({
        answer: "Hello! 👋 I'm Xedrion. What would you like to explore?",
        sources: [],
      });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "I couldn't complete that search. Please try again.");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function chooseView(view: string) {
    setActiveView(view);
    setMenuOpen(false);
    if (view === "New chat") newChat();
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-area">
          <button className="brand-mark" onClick={() => setMenuOpen((open) => !open)} aria-label="Open Xedrion menu" aria-expanded={menuOpen}>X</button>
          <Link className="brand-name" href="/" onClick={newChat}>Xedrion</Link>
          <span className="brand-ai">AI</span>
        </div>
        <div className="topbar-right"><span className="online-dot" /> Worldwide</div>
      </header>

      {menuOpen && <button className="menu-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`side-menu ${menuOpen ? "open" : ""}`} aria-label="Xedrion navigation">
        <div className="menu-top"><span className="menu-title">Xedrion</span><button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="Close menu">×</button></div>
        <button className="menu-item primary" onClick={() => chooseView("New chat")}><span className="menu-icon">＋</span> New chat</button>
        <button className={`menu-item ${activeView === "Search" ? "selected" : ""}`} onClick={() => chooseView("Search")}><span className="menu-icon">⌕</span> Search</button>
        <div className="menu-section-label">WORKSPACE</div>
        <button className="menu-item" onClick={() => chooseView("User")}><span className="menu-icon">♙</span> User <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("ID")}><span className="menu-icon">▤</span> ID <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("Referral")}><span className="menu-icon">↗</span> Referral <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("Project")}><span className="menu-icon">▦</span> Project <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("Plug-in")}><span className="menu-icon">⌘</span> Plug-in <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("All")}><span className="menu-icon">☷</span> All <span className="menu-chevron">›</span></button>
        <div className="menu-divider" />
        <div className="menu-section-label">RECENT CHATS</div>
        {history.length ? history.map((item, i) => <button className="history-item" key={item + i} onClick={() => { setQuery(item); setMenuOpen(false); }}>{item}</button>) : <p className="empty-history">Your recent searches will appear here.</p>}
        <div className="menu-bottom"><div className="user-avatar">U</div><div><strong>User</strong><small>Xedrion account</small></div></div>
      </aside>

      <section className="main-content">
        {!result && !error && !loading && <section className="welcome">
          <div className="welcome-symbol">X</div>
          <h1>What can I help you with?</h1>
          <p>Ask anything. Explore ideas, discover information, and find answers.</p>
        </section>}

        <form className="composer" onSubmit={(e) => search(e)}>
          <label className="sr-only" htmlFor="query">Message Xedrion</label>
          <textarea id="query" rows={2} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void search(); } }} placeholder="Ask anything..." />
          <div className="composer-bottom">
            <div className="composer-tools"><button type="button" className="tool-button" onClick={() => { setActiveView("Plug-in"); setMenuOpen(true); }}><span>＋</span> Plug-in</button><span className="search-mode"><span className="online-dot" /> Web search</span></div>
            <button className="send-button" type="submit" disabled={!query.trim() || loading} aria-label="Send message">{loading ? <span className="spinner" /> : <span>↑</span>}</button>
          </div>
        </form>

        {!result && !error && !loading && <div className="suggestions">{suggestions.map((item) => <button key={item} className="suggestion" onClick={() => void search(undefined, item)}>{item}<span>↗</span></button>)}</div>}

        <section className="results" aria-live="polite">
          {loading && <div className="loading-line"><span className="spinner" /> Searching the Xedrion index…</div>}
          {error && <div className="notice error"><strong>Search did not finish</strong><p>{error}</p><button className="retry-button" onClick={() => void search()}>Try again</button></div>}
          {result && <div className="response-wrap">
            <div className="user-question"><span className="user-avatar small">U</span><p>{query}</p></div>
            <div className="assistant-response"><div className="assistant-avatar">X</div><div className="response-body"><div className="response-label">Xedrion</div><div className="answer-text">{result.answer}</div>
              {result.sources.length > 0 && <div className="sources"><div className="sources-heading">Sources</div>{result.sources.map((source, i) => <a className="source-card" key={source.url} href={source.url} target="_blank" rel="noreferrer"><span className="source-number">{i + 1}</span><span className="source-info"><strong>{source.title}</strong><small>{source.url}</small>{source.snippet && <p>{source.snippet}</p>}</span><span>↗</span></a>)}</div>}
              {result.message && <p className="subtle-note">{result.message}</p>}
              <div className="response-actions"><button onClick={() => { void navigator.clipboard?.writeText(result.answer); }} title="Copy answer">Copy</button><button onClick={newChat}>New chat</button></div>
            </div></div>
          </div>}
        </section>
      </section>
      <footer className="footer">Xedrion can make mistakes. Check important information.</footer>
    </main>
  );
}
