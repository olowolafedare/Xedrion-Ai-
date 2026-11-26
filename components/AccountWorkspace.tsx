"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { appendUniqueChats } from "@/lib/chat-pagination";

type Profile = {
  accountId?: string;
  xedruoId: string | null;
  displayName: string | null;
  email: string | null;
  avatarUrl: string | null;
  bio: string;
  timezone: string;
  locale: string;
  updatedAt?: string;
};
type Chat = { id: string; title: string; updated_at: string };
type Stats = { chats: number; messages: number; connectedPlugins: number };

const panel: CSSProperties = {
  background: "#151a24", border: "1px solid #273244", borderRadius: 16, padding: 20,
};
const field: React.CSSProperties = {
  width: "100%", background: "#0d121b", color: "#f3f6fb", border: "1px solid #344154",
  borderRadius: 10, padding: "12px 13px", outline: "none",
};

export default function AccountWorkspace({ view }: { view: "dashboard" | "profile" }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats>({ chats: 0, messages: 0, connectedPlugins: 0 });
  const [chats, setChats] = useState<Chat[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [locale, setLocale] = useState("en");

  const load = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError("");
    try {
      const [profileResponse, statsResponse, chatsResponse] = await Promise.all([
        fetch("/api/profile", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/account/overview", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/chats?limit=8" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""), { credentials: "same-origin", cache: "no-store" }),
      ]);
      if (profileResponse.status === 401 || statsResponse.status === 401 || chatsResponse.status === 401) {
        window.location.assign("/?auth=1");
        return;
      }
      const [profilePayload, statsPayload, chatsPayload] = await Promise.all([
        profileResponse.json(), statsResponse.json(), chatsResponse.json(),
      ]);
      if (!profileResponse.ok) throw new Error(profilePayload.error || "Profile could not be loaded.");
      if (!statsResponse.ok) throw new Error(statsPayload.error || "Dashboard could not be loaded.");
      if (!chatsResponse.ok) throw new Error(chatsPayload.error || "Chat history could not be loaded.");
      const nextProfile = profilePayload.profile as Profile;
      setProfile(nextProfile);
      setDisplayName(nextProfile.displayName || "");
      setBio(nextProfile.bio || "");
      setTimezone(nextProfile.timezone || "UTC");
      setLocale(nextProfile.locale || "en");
      setStats(statsPayload.stats as Stats);
      const nextChats = chatsPayload.chats as Chat[];
      setChats((current) => cursor ? appendUniqueChats(current, nextChats) : nextChats);
      setNextCursor(chatsPayload.page?.nextCursor || null);
      setHasMore(Boolean(chatsPayload.page?.hasMore));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, bio, timezone, locale }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Profile could not be saved.");
      setProfile((current) => current ? { ...current, ...payload.profile } : current);
      setNotice("Your profile has been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const heading = view === "dashboard" ? "Your dashboard" : "Your profile";
  return (
    <main style={{ minHeight: "100vh", background: "#0b1018", color: "#eef3fb", padding: "32px 18px 60px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 30 }}>
          <Link href="/" style={{ color: "#f3f6fb", fontSize: 22, fontWeight: 800, textDecoration: "none" }}>XEDRION <span style={{ color: "#8b9cff" }}>AI</span></Link>
          <nav aria-label="Account navigation" style={{ display: "flex", gap: 10 }}>
            <Link href="/dashboard" style={{ color: view === "dashboard" ? "#fff" : "#aab6c8", background: view === "dashboard" ? "#27344b" : "transparent", borderRadius: 9, padding: "9px 12px", textDecoration: "none" }}>Dashboard</Link>
            <Link href="/profile" style={{ color: view === "profile" ? "#fff" : "#aab6c8", background: view === "profile" ? "#27344b" : "transparent", borderRadius: 9, padding: "9px 12px", textDecoration: "none" }}>Profile</Link>
          </nav>
        </header>

        <div style={{ marginBottom: 24 }}>
          <p style={{ color: "#8b9cff", fontSize: 12, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Account</p>
          <h1 style={{ fontSize: 32, margin: "8px 0", letterSpacing: -1 }}>{heading}</h1>
          <p style={{ color: "#9eacbf", margin: 0 }}>Manage your Xedrion account and saved activity.</p>
        </div>

        {error && <p role="alert" style={{ background: "#3a2028", color: "#ffd7df", borderRadius: 10, padding: 12, marginBottom: 16 }}>{error}</p>}
        {notice && <p role="status" style={{ background: "#18372e", color: "#c9f7df", borderRadius: 10, padding: 12, marginBottom: 16 }}>{notice}</p>}
        {loading && !profile ? <p style={{ color: "#aab6c8" }}>Loading your account…</p> : !profile ? (
          <section style={panel}><p>Your account information is unavailable.</p><Link href="/?auth=1" style={{ color: "#aab8ff" }}>Return to sign in</Link></section>
        ) : view === "dashboard" ? (
          <>
            <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 22 }}>
              {[
                ["Saved chats", stats.chats],
                ["Messages", stats.messages],
                ["Connected plugins", stats.connectedPlugins],
              ].map(([label, value]) => <div key={label} style={panel}><p style={{ color: "#9eacbf", margin: 0, fontSize: 13 }}>{label}</p><p style={{ fontSize: 30, fontWeight: 800, margin: "12px 0 0" }}>{value}</p></div>)}
            </section>
            <section style={panel}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 19 }}>Recent conversations</h2>
                <Link href="/" style={{ color: "#aab8ff", textDecoration: "none" }}>Open Xedrion AI →</Link>
              </div>
              {chats.length ? chats.map((chat) => (
                <div key={chat.id} style={{ padding: "13px 0", borderTop: "1px solid #273244", display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <span>{chat.title}</span><time style={{ color: "#8290a4", fontSize: 12, whiteSpace: "nowrap" }}>{new Date(chat.updated_at).toLocaleDateString()}</time>
                </div>
              )) : <p style={{ color: "#9eacbf" }}>Your saved conversations will appear here.</p>}
              {hasMore && nextCursor && <button type="button" disabled={loading} onClick={() => void load(nextCursor)} style={{ ...field, width: "auto", marginTop: 14, cursor: "pointer" }}>Load more conversations</button>}
            </section>
            <section style={{ ...panel, marginTop: 16 }}>
              <h2 style={{ marginTop: 0, fontSize: 18 }}>Account details</h2>
              <p style={{ color: "#aab6c8", marginBottom: 6 }}>{profile.displayName || "Xedrion user"}</p>
              <p style={{ color: "#8290a4", margin: 0 }}>{profile.email || (profile.xedruoId ? "Xedruo ID: " + profile.xedruoId : "Account connected")}</p>
              <Link href="/profile" style={{ display: "inline-block", marginTop: 16, color: "#aab8ff" }}>Edit profile →</Link>
            </section>
          </>
        ) : (
          <form onSubmit={saveProfile} style={{ ...panel, maxWidth: 680, display: "grid", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, paddingBottom: 14, borderBottom: "1px solid #273244" }}>
              <div aria-hidden="true" style={{ width: 58, height: 58, flex: "0 0 58px", borderRadius: "50%", background: "#27344b", display: "grid", placeItems: "center", fontSize: 22 }}>{(profile.displayName || profile.xedruoId || "X").slice(0, 1).toUpperCase()}</div>
              <div><strong>{profile.displayName || "Xedrion user"}</strong><p style={{ color: "#9eacbf", margin: "5px 0 0", fontSize: 13 }}>{profile.email || "Xedruo account"}</p></div>
            </div>
            <label style={{ display: "grid", gap: 7, color: "#c6d0df", fontSize: 13 }}>Display name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} style={field} /></label>
            <label style={{ display: "grid", gap: 7, color: "#c6d0df", fontSize: 13 }}>About you<textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={500} rows={4} style={{ ...field, resize: "vertical" }} /></label>
            <label style={{ display: "grid", gap: 7, color: "#c6d0df", fontSize: 13 }}>Timezone<input value={timezone} onChange={(event) => setTimezone(event.target.value)} maxLength={80} placeholder="Africa/Lagos" style={field} /></label>
            <label style={{ display: "grid", gap: 7, color: "#c6d0df", fontSize: 13 }}>Language code<input value={locale} onChange={(event) => setLocale(event.target.value)} minLength={2} maxLength={16} style={field} /></label>
            <p style={{ color: "#8290a4", fontSize: 12, margin: 0 }}>Your Xedruo ID and verified email are managed by Central Auth. Profile preferences are stored securely in Xedrion&apos;s database.</p>
            <button type="submit" disabled={saving} style={{ background: "#7185ff", color: "#08101e", border: 0, borderRadius: 10, padding: "13px 16px", fontWeight: 800, cursor: saving ? "wait" : "pointer" }}>{saving ? "Saving…" : "Save profile"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
