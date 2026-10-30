"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import * as XLSX from "xlsx";

type Source = { title: string; url: string; snippet?: string; datePublished?: string };
type SearchResult = { answer: string; sources: Source[]; cached?: boolean; message?: string };
type ChatMessage = { role: "user" | "assistant"; content: string; sources?: Source[]; imageUrl?: string; downloadUrl?: string; downloadName?: string; feedbackStatus?: "helpful" | "needs_work" | "saving" };
type ChatItem = { id: string; title: string; updated_at?: string };
type ToolMode = "search" | "image" | "video" | "file";
type FileFormat = "pdf" | "xlsx" | "docx" | "pptx" | "csv" | "txt" | "md" | "json";

const quickGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|how are you)[!.?\s]*$/i;

function isFileGenerationIntent(prompt: string) {
  const text = prompt.trim().toLowerCase();
  const fileType = /\b(pdf|word|docx|excel|xlsx|spreadsheet|powerpoint|pptx|csv|markdown|txt|json|document|file)\b/i;
  const requestStart = /^(?:please\s+)?(?:can you|could you|would you|please|create|generate|make|draft|write|produce|export|convert|turn|save|build)\b/i;
  const directAction = /\b(create|generate|make|draft|write|produce|export|convert|turn|save|build)\b.{0,70}\b(pdf|word|docx|excel|xlsx|spreadsheet|powerpoint|pptx|csv|markdown|txt|json|document|file)\b/i;
  const reverseAction = /\b(pdf|word|docx|excel|xlsx|spreadsheet|powerpoint|pptx|csv|markdown|txt|json|document|file)\b.{0,50}\b(for me|download|export|generate|create|make|convert|save)\b/i;
  return fileType.test(text) && (requestStart.test(text) || directAction.test(text) || reverseAction.test(text));
}


function renderInlineText(text: string, keyPrefix: string, sources: Source[] = []) {
  const tokenPattern = /(\[\d{1,2}\]|\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  return text.split(tokenPattern).map((part, index) => {
    const key = keyPrefix + "-inline-" + index;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={key}>{part.slice(2, -2)}</del>;
    if (part.startsWith("`") && part.endsWith("`")) return <code className="answer-inline-code" key={key}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={key}>{part.slice(1, -1)}</em>;
    const citation = part.match(/^\[(\d{1,2})\]$/);
    if (citation) {
      const source = sources[Number(citation[1]) - 1];
      if (source) return <a className="answer-citation" key={key} href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}>[{citation[1]}]</a>;
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) {
      try {
        const url = new URL(link[2]);
        if (url.protocol === "https:" || url.protocol === "http:") {
          return <a className="answer-link" key={key} href={url.toString()} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
        }
      } catch { /* render malformed links as plain text */ }
    }
    return part;
  });
}

function parseTableCells(line: string) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function renderAnswer(content: string, sources: Source[] = []) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const nodes: React.ReactNode[] = [];
  const isBlockStart = (value: string) =>
    /^(#{1,4}\s+|[-*•]\s+|\d{1,3}[.)]\s+|>\s?|\x60{3}|[-*_]{3,}$)/.test(value.trim());

  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    const key = "answer-block-" + index;
    if (!line) { index += 1; continue; }

    if (line.startsWith("```")) {
      const language = line.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      nodes.push(<pre className="answer-code-block" key={key}><code data-language={language || undefined}>{codeLines.join("\n")}</code></pre>);
      continue;
    }

    const nextLine = lines[index + 1]?.trim() || "";
    const isTableSeparator = /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?$/.test(nextLine);
    if (line.includes("|") && isTableSeparator) {
      const headers = parseTableCells(line);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].trim().includes("|")) {
        rows.push(parseTableCells(lines[index]));
        index += 1;
      }
      nodes.push(<div className="answer-table-wrap" key={key}><table className="answer-table">
        <thead><tr>{headers.map((cell, cellIndex) => <th key={cellIndex}>{renderInlineText(cell, key + "-h-" + cellIndex, sources)}</th>)}</tr></thead>
        <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex}>{renderInlineText(row[cellIndex] || "—", key + "-r-" + rowIndex + "-" + cellIndex, sources)}</td>)}</tr>)}</tbody>
      </table></div>);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const Heading = heading[1].length === 1 ? "h2" : heading[1].length === 2 ? "h3" : "h4";
      nodes.push(<Heading className="answer-heading" key={key}>{renderInlineText(heading[2], key, sources)}</Heading>);
      index += 1;
      continue;
    }

    const numbered = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
    if (numbered) {
      const items: string[] = [numbered[2]];
      index += 1;
      while (index < lines.length) {
        const match = lines[index].trim().match(/^\d{1,3}[.)]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      nodes.push(<ol className="answer-list answer-ordered-list" start={Number(numbered[1])} key={key}>
        {items.map((item, itemIndex) => <li key={itemIndex}>{renderInlineText(item, key + "-item-" + itemIndex, sources)}</li>)}
      </ol>);
      continue;
    }

    const bullet = line.match(/^[-*•]\s+(.+)$/);
    if (bullet) {
      const items: string[] = [bullet[1]];
      index += 1;
      while (index < lines.length) {
        const match = lines[index].trim().match(/^[-*•]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      nodes.push(<ul className="answer-list answer-bullet-list" key={key}>
        {items.map((item, itemIndex) => <li key={itemIndex}>{renderInlineText(item, key + "-item-" + itemIndex, sources)}</li>)}
      </ul>);
      continue;
    }

    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/, ""));
        index += 1;
      }
      nodes.push(<blockquote className="answer-quote" key={key}>{renderInlineText(quoteLines.join(" "), key, sources)}</blockquote>);
      continue;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      nodes.push(<hr className="answer-divider" key={key} />);
      index += 1;
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index]) &&
      !(lines[index].includes("|") && /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?$/.test(lines[index + 1]?.trim() || ""))) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }
    nodes.push(<p className="answer-paragraph" key={key}>{renderInlineText(paragraphLines.join(" "), key, sources)}</p>);
  }
  return <div className="answer-rich-text">{nodes}</div>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [promptCount, setPromptCount] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showVideoGate, setShowVideoGate] = useState(false);
  const [gateCountdown, setGateCountdown] = useState(30);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [topActionsOpen, setTopActionsOpen] = useState(false);
  const [chatMenuOpenId, setChatMenuOpenId] = useState<string | null>(null);
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>([]);
  const [actionNotice, setActionNotice] = useState("");
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [activeView, setActiveView] = useState("Search");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountId, setAccountId] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [feedbackForIndex, setFeedbackForIndex] = useState<number | null>(null);
  const [feedbackReason, setFeedbackReason] = useState("incorrect");
  const [feedbackComment, setFeedbackComment] = useState("");
  const [toolMode, setToolMode] = useState<ToolMode>("search");
  const [toolLoading, setToolLoading] = useState(false);
  const [toolError, setToolError] = useState("");
  const [generatedImage, setGeneratedImage] = useState("");
  const [generatedVideo, setGeneratedVideo] = useState("");
  const [fileFormat, setFileFormat] = useState<FileFormat>("pdf");
  const [fileTitle, setFileTitle] = useState("Xedrion document");
  const resultsEndRef = useRef<HTMLDivElement>(null);
  const mediaAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      setPinnedChatIds(JSON.parse(localStorage.getItem("xedrion-pinned-chats") || "[]"));
      setPromptCount(Number(localStorage.getItem("xedrion-prompt-count") || "0"));
      setBannerDismissed(localStorage.getItem("xedrion-ad-banner-dismissed") === "1");
    } catch { setPinnedChatIds([]); }
  }, []);

  useEffect(() => {
    if (!showVideoGate) return;
    const started = Date.now();
    setGateCountdown(30);
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, 30 - Math.floor((Date.now() - started) / 1000));
      setGateCountdown(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        setShowVideoGate(false);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [showVideoGate]);

  function dismissAdBanner() {
    setBannerDismissed(true);
    try { localStorage.setItem("xedrion-ad-banner-dismissed", "1"); } catch {}
  }

  function continueAfterAd() {
    setShowVideoGate(false);
  }

  useEffect(() => {
    try { localStorage.setItem("xedrion-pinned-chats", JSON.stringify(pinnedChatIds)); } catch { /* browser storage may be unavailable */ }
  }, [pinnedChatIds]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getSession().then(async ({data}) => { const session = data.session; setAccountEmail(session?.user.email || ""); setAccountId(session?.user.id || ""); if (session?.user) await loadChats(); });
    const {data:{subscription}} = supabase.auth.onAuthStateChange(async (_event, session) => { setAccountEmail(session?.user.email || ""); setAccountId(session?.user.id || ""); if (session?.user) await loadChats(); else { setChats([]); setActiveChatId(null); } });
    return () => subscription.unsubscribe();
  }, []);

  async function loadChats() {
    const supabase = getSupabaseBrowserClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) { setChats([]); return; }
    const { data, error } = await supabase.from("xedrion_chats").select("id,title,updated_at").eq("user_id", userId).order("updated_at", { ascending: false }).limit(50);
    if (error) { console.error("Could not load Xedrion chat history:", error.message); return; }
    setChats((data || []) as ChatItem[]);
  }

  useEffect(() => { resultsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, loading, toolLoading]);

  async function openChat(chat: ChatItem) {
    setActiveChatId(chat.id); setQuery(""); setResult(null); setError(""); setMessages([]); setMenuOpen(false);
    const { data, error } = await getSupabaseBrowserClient().from("xedrion_chat_messages").select("role,content,sources,image_url").eq("chat_id", chat.id).order("created_at", { ascending: true });
    if (error) { setError("Could not load this conversation. Please try again."); return; }
    setMessages((data || []).map((m: { role: "user" | "assistant"; content: string; sources?: Source[]; image_url?: string | null }) => ({ role: m.role, content: m.content, sources: Array.isArray(m.sources) ? m.sources : [], imageUrl: m.image_url || undefined })));
    setActiveView("Search");
  }

  async function googleSignIn(switchAccount = false) {
    setAuthBusy(true); setAuthError("");
    const supabase = getSupabaseBrowserClient();
    if (switchAccount) await supabase.auth.signOut({ scope: "local" });
    const {error} = await supabase.auth.signInWithOAuth({
      provider:"google",
      options:{
        redirectTo:"https://xedrion-ai.vercel.app/auth/callback",
        queryParams: switchAccount ? { prompt: "select_account" } : undefined
      }
    });
    if (error) { setAuthError(error.message); setAuthBusy(false); }
  }

  function newChat() {
    setQuery("");
    
    setResult(null);
    setMessages([]);
    setActiveChatId(null);
    setError("");
    setLoading(false);
    setActiveView("Search");
    setToolError("");
    setGeneratedImage("");
    setGeneratedVideo("");
    setToolMode("search");
    setMenuOpen(false);
    setTopActionsOpen(false);
    setChatMenuOpenId(null);
    setAttachmentMenuOpen(false);
    setAttachment(null);
  }

  async function search(event?: FormEvent, preset?: string) {
    event?.preventDefault();
    const q = (preset ?? query).trim();
    if (!q || loading || showVideoGate) return;
    const nextPromptCount = promptCount + 1;
    setPromptCount(nextPromptCount);
    try { localStorage.setItem("xedrion-prompt-count", String(nextPromptCount)); } catch {}
    const priorMessages = messages.slice(-16);
    setMessages((items) => [...items, { role: "user", content: q }]);
    setQuery(""); setLoading(true); setError(""); setResult(null); setActiveView("Search");
    let chatId = activeChatId;
    const supabase = getSupabaseBrowserClient();
    if (accountId && !chatId) {
      const { data: chat, error: chatError } = await supabase.from("xedrion_chats").insert({ user_id: accountId, title: q.slice(0, 80) || "New chat" }).select("id,title,updated_at").single();
      if (chatError) console.error("Could not create saved chat:", chatError.message);
      if (chat) { chatId = chat.id; setActiveChatId(chat.id); setChats((items) => [chat as ChatItem, ...items.filter((item) => item.id !== chat.id)]); }
    }
    if (accountId && chatId) {
      const { error: saveUserError } = await supabase.from("xedrion_chat_messages").insert({ chat_id: chatId, user_id: accountId, role: "user", content: q, sources: [] });
      if (saveUserError) console.error("Could not save user message:", saveUserError.message);
    }
    try {
      let data: SearchResult;
      if (quickGreeting.test(q)) {
        data = { answer: /good morning/i.test(q) ? "Good morning! ☀️ How can I help you today?" : "Hello! 👋 What would you like to explore?", sources: [] };
      } else {
        const response = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, conversation: priorMessages.map((m) => ({ role: m.role, content: m.content })) }) });
        const payload = await response.json() as SearchResult & { error?: string };
        data = payload;
        if (!response.ok) throw new Error(payload.error || "I couldn't complete that search. Please try again.");
      }
      setResult(data);
      setMessages((items) => [...items, { role: "assistant", content: data.answer, sources: data.sources || [] }]);
      if (accountId && chatId) { const { error: saveAnswerError } = await supabase.from("xedrion_chat_messages").insert({ chat_id: chatId, user_id: accountId, role: "assistant", content: data.answer, sources: data.sources || [] }); if (saveAnswerError) console.error("Could not save assistant message:", saveAnswerError.message); await supabase.from("xedrion_chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId); await loadChats(); }
    } catch (e) {
      setMessages((items) => { const copy = [...items]; const last = copy[copy.length - 1]; if (last?.role === "user" && last.content === q) copy.pop(); return copy; });
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally { setLoading(false); }
  }

  async function sendFeedback(index: number, rating: "helpful" | "needs_work", feedbackNote = "") {
    const message = messages[index];
    if (!message || message.role !== "assistant" || message.feedbackStatus) return;
    const question = [...messages.slice(0, index)].reverse().find((item) => item.role === "user")?.content || "";
    if (!question.trim()) return;
    setMessages((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, feedbackStatus: "saving" } : item));
    const lowerQuestion = question.toLowerCase();
    const taskType = /\b(football|soccer|match|score|result|arsenal|manchester city|premier league|sports?)\b/.test(lowerQuestion)
      ? "sports"
      : /\b(excel|spreadsheet|csv|xlsx|uploaded file|analyse this file|analyze this file)\b/.test(lowerQuestion)
        ? "file_analysis"
        : /\b(code|coding|typescript|javascript|python|api|debug|error|deploy)\b/.test(lowerQuestion)
          ? "coding"
          : /\b(business|company|startup|revenue|market|strategy)\b/.test(lowerQuestion)
            ? "business"
            : "general";
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: question, answer: message.content, rating, taskType, feedbackNote: rating === "needs_work" ? [feedbackReason, feedbackNote.trim()].filter(Boolean).join(": ") : "" }),
      });
      if (!response.ok) throw new Error("Feedback could not be saved");
      setMessages((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, feedbackStatus: rating } : item));
      setFeedbackForIndex(null);
      setFeedbackComment("");
      setFeedbackReason("incorrect");
    } catch {
      setMessages((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, feedbackStatus: undefined } : item));
      setError("Xedrion couldn't save your feedback. Please try again.");
    }
  }

  async function submitComposer() {
    let prompt = query.trim();
    if (!attachment && /^(stop|cancel|never mind|nevermind|abort|don't continue)[.!\s]*$/i.test(prompt) && toolLoading) {
      mediaAbortRef.current?.abort();
      mediaAbortRef.current = null;
      setToolLoading(false);
      setToolError("");
      setQuery("");
      setToolMode("search");
      return;
    }
    if (!prompt && !attachment) return;
    if (attachment) {
      const file = attachment;
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      try {
        if (["xlsx", "xls", "csv"].includes(ext)) {
          const workbook = ext === "csv"
            ? XLSX.read(await file.text(), { type: "string" })
            : XLSX.read(await file.arrayBuffer(), { type: "array" });
          const sheets = workbook.SheetNames.slice(0, 5).map((name) => {
            const sheet = workbook.Sheets[name];
            const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
            const trimmed = grid.slice(0, 1201).map((row) => row.slice(0, 40));
            const headers = (trimmed[0] || []).map((value, index) => String(value || "Column " + (index + 1)));
            const rows = trimmed.slice(1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
            return { name, headers, rows, totalRows: Math.max(0, grid.length - 1), truncated: grid.length > 1201 };
          });
          setAttachment(null);
          setMessages((items) => [...items, { role: "user", content: (prompt || "Analyse this spreadsheet, perform the requested calculations and logical checks, and prepare a downloadable report.") + "\n\nUploaded spreadsheet: " + file.name }]);
          setLoading(true);
          setError("");
          setResult(null);
          setActiveView("Search");
          try {
            const response = await fetch("/api/files/analyze", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ fileName: file.name, prompt: prompt || "Analyse the report. Identify key findings, errors, missing values, unusual values, trends, and any useful calculations or logical tests supported by the columns.", sheets }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "The spreadsheet could not be analysed.");
            const analysis = String(payload.analysis || "").trim();
            if (!analysis) throw new Error("The analysis returned no results. Please try again.");
            const output = XLSX.utils.book_new();
            const analysisRows = [["Xedrion AI — Spreadsheet Analysis"], ["File", file.name], ["Generated", new Date().toISOString()], [], ...analysis.split(/\r?\n/).map((line: string) => [line])];
            XLSX.utils.book_append_sheet(output, XLSX.utils.aoa_to_sheet(analysisRows), "Analysis");
            for (const name of workbook.SheetNames.slice(0, 5)) {
              const original = workbook.Sheets[name];
              XLSX.utils.book_append_sheet(output, original, name.slice(0, 31));
            }
            const bytes = XLSX.write(output, { bookType: "xlsx", type: "array" });
            const downloadUrl = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
            const downloadName = file.name.replace(/\.(xlsx|xls|csv)$/i, "") + "-analysis.xlsx";
            const preview = analysis.length > 9000 ? analysis.slice(0, 9000) + "\n\n[Preview shortened. Download the Excel report for the complete analysis.]" : analysis;
            setMessages((items) => [...items, { role: "assistant", content: preview, downloadUrl, downloadName }]);
          } catch (analysisError) {
            setError(analysisError instanceof Error ? analysisError.message : "Spreadsheet analysis failed.");
          } finally {
            setLoading(false);
          }
          return;
        } else if (["txt", "md", "json"].includes(ext)) {
          prompt = [prompt, "Attached file: " + file.name, (await file.text()).slice(0, 18000)].filter(Boolean).join("\n\n");
        } else if (ext === "pdf") {
          prompt = [prompt, "The user attached a PDF named " + file.name + ". Ask them to paste the relevant text if the PDF content is needed, because direct PDF text extraction is not configured yet."].filter(Boolean).join("\n\n");
        } else if (file.type.startsWith("image/")) {
          prompt = [prompt, "Attached image: " + file.name].filter(Boolean).join("\n\n");
        } else if (file.type.startsWith("video/")) {
          prompt = [prompt, "Attached video: " + file.name].filter(Boolean).join("\n\n");
        } else {
          prompt = [prompt, "Attached file: " + file.name].filter(Boolean).join("\n\n");
        }
      } catch (e) {
        setError(e instanceof Error ? "Could not read the attachment: " + e.message : "Could not read the attachment.");
        return;
      }
      setAttachment(null);
    }
    if (!prompt.trim()) return;
    const stopOrPraise = /^(stop|cancel|thanks|thank you|love it|i like it|looks good|perfect|great|nice|that's good)[.!\s]*$/i.test(prompt);
    const imageIntent = !stopOrPraise && /\b(generate|create|draw|make|design|produce|render|show me|give me)\b/i.test(prompt) &&
      /\b(image|picture|photo|illustration|artwork|poster|product shot|product image|commerce|commercial|advert|ad creative|logo|banner|thumbnail|cover art)\b/i.test(prompt);
    if (imageIntent) {
      setToolMode("image");
      void runMediaTool("image", prompt);
    } else if (isFileGenerationIntent(prompt)) {
      setToolMode("file");
      void runMediaTool("file", prompt);
    } else if (toolMode === "search" || toolMode === "image") {
      void search(undefined, prompt);
    } else {
      void runMediaTool(toolMode, prompt);
    }
    setQuery("");
  }

  async function runMediaTool(modeOverride?: ToolMode, promptOverride?: string) {
    const mode = modeOverride ?? toolMode;
    const prompt = (promptOverride ?? query).trim();
    if (!prompt || toolLoading) return;
    if (mode === "image" || mode === "video" || mode === "file") {
      setMessages((items) => [...items, { role: "user", content: prompt }]);
      setQuery("");
    }
    setToolLoading(true);
    setToolError("");
    setGeneratedImage("");
    setGeneratedVideo("");
    try {
      if (mode === "image" || mode === "video") {
        const controller = new AbortController();
        mediaAbortRef.current = controller;
        const response = await fetch(mode === "image" ? "/api/media/image" : "/api/media/video", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }), signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "The media could not be generated.");
        if (mode === "image") {
          setGeneratedImage(data.image);
          setToolMode("search");
          setMessages((items) => [...items, { role: "assistant", content: "Created one image based on your request.", imageUrl: data.image }]);
          if (accountId) {
            const supabase = getSupabaseBrowserClient();
            let chatId = activeChatId;
            if (!chatId) {
              const { data: chat, error: createError } = await supabase.from("xedrion_chats").insert({ user_id: accountId, title: prompt.slice(0, 80) || "Image generation" }).select("id,title,updated_at").single();
              if (createError) console.error("Could not save image chat:", createError.message);
              if (chat) { chatId = chat.id; setActiveChatId(chat.id); setChats((items) => [chat as ChatItem, ...items.filter((item) => item.id !== chat.id)]); }
            }
            if (chatId) {
              const { error: userSaveError } = await supabase.from("xedrion_chat_messages").insert({ chat_id: chatId, user_id: accountId, role: "user", content: prompt, sources: [] });
              if (userSaveError) console.error("Could not save image prompt:", userSaveError.message);
              const { error: imageSaveError } = await supabase.from("xedrion_chat_messages").insert({ chat_id: chatId, user_id: accountId, role: "assistant", content: "Here is the image I generated for your prompt.", image_url: data.image, sources: [] });
              if (imageSaveError) console.error("Could not save generated image:", imageSaveError.message);
              await supabase.from("xedrion_chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
              await loadChats();
            }
          }
        }
        else if (data.videoUrl) setGeneratedVideo(data.videoUrl);
        else throw new Error(data.message || "The video job was accepted, but completed-video retrieval is not configured yet.");
      } else if (mode === "file") {
        const draftResponse = await fetch("/api/files/draft", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: fileTitle || "Xedrion document", prompt, format: fileFormat }),
        });
        const draft = await draftResponse.json().catch(() => ({}));
        if (!draftResponse.ok) throw new Error(draft.error || "Xedrion could not draft the requested document.");
        const content = typeof draft.content === "string" ? draft.content : "";
        if (!content.trim()) throw new Error("Xedrion returned an empty document. Please try again.");
        const response = await fetch("/api/files/generate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: fileTitle || "Xedrion document", content, format: fileFormat }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || "The file could not be generated.");
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const downloadName = (fileTitle || "xedrion-document").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "." + fileFormat;
        setMessages((items) => [...items, { role: "assistant", content: "Your " + fileFormat.toUpperCase() + " file is ready: " + (fileTitle || "Xedrion document") + ". Use the download link below to save it. Request any edits you need.", downloadUrl: url, downloadName }]);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setToolError(e instanceof Error ? e.message : "Something went wrong.");
      }
    } finally {
      mediaAbortRef.current = null;
      setToolLoading(false);
    }
  }

  function togglePin(chatId: string) {
    setPinnedChatIds((ids) => ids.includes(chatId) ? ids.filter((id) => id !== chatId) : [chatId, ...ids]);
    setChatMenuOpenId(null);
    setTopActionsOpen(false);
  }

  async function shareChat(chat: ChatItem | null = null) {
    let shareMessages: { role: "user" | "assistant"; content: string }[] = messages;
    const title = chat?.title || chats.find((item) => item.id === activeChatId)?.title || "Xedrion AI chat";
    if (chat && chat.id !== activeChatId) {
      const { data, error } = await getSupabaseBrowserClient().from("xedrion_chat_messages")
        .select("role,content").eq("chat_id", chat.id).order("created_at", { ascending: true });
      if (error) { setActionNotice("Could not load this chat to share."); return; }
      shareMessages = (data || []).map((item: {role: "user" | "assistant"; content: string}) => ({role:item.role,content:item.content}));
    }
    const shareText = title + "\n\n" + shareMessages.map((item) => (item.role === "user" ? "You: " : "Xedrion AI: ") + item.content).join("\n\n");
    if (!shareMessages.length) { setActionNotice("There are no messages to share yet."); return; }
    try {
      if (typeof navigator !== "undefined" && navigator.share) await navigator.share({ title, text: shareText });
      else if (typeof navigator !== "undefined" && navigator.clipboard) { await navigator.clipboard.writeText(shareText); setActionNotice("Chat copied to clipboard to share."); }
      else setActionNotice("Sharing is not available in this browser.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setActionNotice("Could not share this chat. Please try again.");
    }
    setChatMenuOpenId(null);
    setTopActionsOpen(false);
  }

  async function deleteChat(chat: ChatItem | null = null) {
    const chatId = chat?.id || activeChatId;
    if (!chatId) {
      if (window.confirm("Clear this unsaved chat from the current view?")) newChat();
      setTopActionsOpen(false);
      return;
    }
    if (!window.confirm("Delete this chat? This action cannot be undone.")) return;
    if (!accountId) {
      if (chatId === activeChatId) newChat();
      setChats((items) => items.filter((item) => item.id !== chatId));
      setPinnedChatIds((ids) => ids.filter((id) => id !== chatId));
      setChatMenuOpenId(null);
      setTopActionsOpen(false);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    const { error: messagesError } = await supabase.from("xedrion_chat_messages").delete().eq("chat_id", chatId).eq("user_id", accountId);
    if (messagesError) { setActionNotice("Chat was not deleted. Please try again."); return; }
    const { error: chatError } = await supabase.from("xedrion_chats").delete().eq("id", chatId).eq("user_id", accountId);
    if (chatError) { setActionNotice("Chat messages were removed, but the chat record could not be deleted. Please try again."); return; }
    setChats((items) => items.filter((item) => item.id !== chatId));
    setPinnedChatIds((ids) => ids.filter((id) => id !== chatId));
    if (chatId === activeChatId) newChat();
    setChatMenuOpenId(null);
    setTopActionsOpen(false);
    setActionNotice("Chat deleted.");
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
          <Link className="brand-name" href="/" onClick={(event) => { event.preventDefault(); setMenuOpen((open) => !open); }} aria-label="Open Xedrion menu">Xedrion</Link>
          <span className="brand-ai">AI</span>
        </div>
        <div className="topbar-right">{!accountEmail && <button className="signin-top" onClick={() => void googleSignIn()} disabled={authBusy}>{authBusy ? "Connecting…" : "Sign in"}</button>}<button type="button" className="top-icon-button" onClick={newChat} aria-label="New chat" title="New chat">✎</button><div className="top-actions-anchor"><button type="button" className="top-icon-button" aria-label="Current chat options" aria-expanded={topActionsOpen} onClick={() => { setTopActionsOpen((open) => !open); setChatMenuOpenId(null); }}>⋯</button>{topActionsOpen && <div className="chat-action-menu top-action-menu" role="menu"><button role="menuitem" onClick={() => void shareChat()}>↗ <span>Share current chat</span></button><button role="menuitem" onClick={() => activeChatId ? togglePin(activeChatId) : setActionNotice("Start and save a chat before pinning it.")}>⌖ <span>{activeChatId && pinnedChatIds.includes(activeChatId) ? "Unpin current chat" : "Pin current chat"}</span></button><button role="menuitem" className="danger-action" onClick={() => void deleteChat()}>⌫ <span>Delete current chat</span></button></div>}</div></div>
      </header>

      {menuOpen && <button className="menu-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`side-menu ${menuOpen ? "open" : ""}`} aria-label="Xedrion navigation">
        <div className="menu-top"><span className="menu-title">Xedrion</span><button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="Close menu">×</button></div>
        <button className="menu-item primary" onClick={() => chooseView("New chat")}><span className="menu-icon">＋</span> New chat</button>
        <button className={`menu-item ${activeView === "Search" ? "selected" : ""}`} onClick={() => chooseView("Search")}><span className="menu-icon">⌕</span> Search</button>
        <div className="menu-section-label">WORKSPACE</div>
        <button className="menu-item" onClick={() => chooseView("User")}><span className="menu-icon">♙</span> User <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("ID")}><span className="menu-icon">▤</span> ID <span className="menu-chevron">›</span></button>
        {activeView === "ID" && <div className="account-id-panel"><span className="menu-section-label">YOUR USER ID</span><code>{accountId || "Sign in to view your account ID"}</code>{accountId && <button className="history-item" onClick={() => void navigator.clipboard?.writeText(accountId)}>Copy ID</button>}</div>}
        <button className="menu-item" onClick={() => chooseView("Referral")}><span className="menu-icon">↗</span> Referral <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("Project")}><span className="menu-icon">▦</span> Project <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("Plug-in")}><span className="menu-icon">⌘</span> Plug-in <span className="menu-chevron">›</span></button>
        <button className="menu-item" onClick={() => chooseView("All")}><span className="menu-icon">☷</span> All <span className="menu-chevron">›</span></button>
        <div className="menu-divider" />
        <div className="menu-section-label history-heading">CHAT HISTORY</div>
        <div className="history-scroll" aria-label="Scrollable chat history">
          {chats.length ? [...chats].sort((a, b) => Number(pinnedChatIds.includes(b.id)) - Number(pinnedChatIds.includes(a.id)) || new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()).map((chat) => <div className={`history-row ${chat.id === activeChatId ? "active" : ""}`} key={chat.id}><button className="history-item" onClick={() => void openChat(chat)} title={chat.title}>{pinnedChatIds.includes(chat.id) ? "⌖ " : ""}{chat.title}</button><div className="history-actions"><button type="button" className="history-more" aria-label={`Options for ${chat.title}`} aria-expanded={chatMenuOpenId === chat.id} onClick={() => { setChatMenuOpenId((id) => id === chat.id ? null : chat.id); setTopActionsOpen(false); }}>⋯</button>{chatMenuOpenId === chat.id && <div className="chat-action-menu history-action-menu" role="menu"><button role="menuitem" onClick={() => { setChatMenuOpenId(null); void openChat(chat); }}>↗ <span>View chat</span></button><button role="menuitem" onClick={() => togglePin(chat.id)}>⌖ <span>{pinnedChatIds.includes(chat.id) ? "Unpin chat" : "Pin chat"}</span></button><button role="menuitem" onClick={() => void shareChat(chat)}>⇧ <span>Share chat</span></button><button role="menuitem" className="danger-action" onClick={() => void deleteChat(chat)}>⌫ <span>Delete chat</span></button></div>}</div></div>) : <p className="empty-history">{accountEmail ? "Your saved chats will appear here." : "Sign in to save and reopen chats."}</p>}
        </div>
        <div className="menu-bottom"><div className="user-avatar">{accountEmail ? accountEmail[0].toUpperCase() : "•"}</div><div className="account-summary"><strong>{accountEmail ? "Signed in" : "Guest"}</strong><small>{accountEmail ? "User ID: " + accountId : "Sign in to sync history"}</small>{accountEmail && <div className="account-actions"><button onClick={() => void googleSignIn(true)} disabled={authBusy}>Switch account</button><button onClick={async () => { await getSupabaseBrowserClient().auth.signOut(); setAccountEmail(""); setAccountId(""); setMessages([]); setActiveChatId(null); }}>Sign out</button></div>}</div></div>
      </aside>

      {actionNotice && <div className="action-notice" role="status"><span>{actionNotice}</span><button type="button" aria-label="Dismiss notice" onClick={() => setActionNotice("")}>×</button></div>}

      <input ref={cameraInput} className="hidden-file-input" type="file" accept="image/*" capture="environment" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
      <input ref={photoInput} className="hidden-file-input" type="file" accept="image/*" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
      <input ref={fileInput} className="hidden-file-input" type="file" accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.ppt,.pptx,.json,.md,image/*" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
      <section className="main-content">
        {!bannerDismissed && messages.length === 0 && <div className="xedrion-ad-banner" role="complementary" aria-label="Sponsored placement">
          <div><span className="ad-label">Sponsored</span><strong>Support free AI search</strong><p>Explore partner offers while keeping your AI chat available.</p></div>
          <button type="button" onClick={dismissAdBanner} aria-label="Dismiss sponsored banner">×</button>
        </div>}
        {authError && <div className="notice error"><p>{authError}</p></div>}
        <form className="composer" onSubmit={(e) => { e.preventDefault(); submitComposer(); }}>
          <label className="sr-only" htmlFor="query">Message</label>
          <textarea id="query" rows={2} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); } }} placeholder={toolMode === "image" ? "Describe the image to generate..." : toolMode === "video" ? "Describe the video to create..." : toolMode === "file" ? "Enter the document content or spreadsheet rows..." : "Ask anything..."} />
          <div className="composer-bottom">
            <div className="composer-tools attachment-tools">
              <div className="attachment-anchor">
                <button type="button" className="plus-button" aria-label="Add attachment" aria-expanded={attachmentMenuOpen} onClick={() => setAttachmentMenuOpen((open) => !open)}>＋</button>
                {attachmentMenuOpen && <div className="attachment-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setAttachmentMenuOpen(false); cameraInput.current?.click(); }}> <span>◉</span> Upload from camera</button>
                  <button type="button" role="menuitem" onClick={() => { setAttachmentMenuOpen(false); photoInput.current?.click(); }}><span>▧</span> Photo</button>
                  <button type="button" role="menuitem" onClick={() => { setAttachmentMenuOpen(false); fileInput.current?.click(); }}><span>▤</span> File</button>
                </div>}
              </div>
              <span className="search-mode"><span className="online-dot" /> {toolMode === "search" ? "Web search" : toolMode === "image" ? "Image studio" : toolMode === "video" ? "Video studio" : "File creator"}</span>
            </div>
            {toolMode === "file" && <div className="file-options"><input aria-label="File title" value={fileTitle} onChange={(e) => setFileTitle(e.target.value)} placeholder="File title" /><select aria-label="File format" value={fileFormat} onChange={(e) => setFileFormat(e.target.value as FileFormat)}><option value="pdf">PDF</option><option value="xlsx">Excel (.xlsx)</option><option value="docx">Word (.docx)</option><option value="pptx">PowerPoint (.pptx)</option><option value="csv">CSV</option><option value="txt">TXT</option><option value="md">Markdown</option><option value="json">JSON</option></select></div>}<button className="send-button" type="button" onClick={() => { if (toolMode === "search" || toolMode === "image") void submitComposer(); else void runMediaTool(); }} disabled={(!query.trim() && !attachment) || loading || toolLoading} aria-label={toolMode === "search" ? "Send message" : "Generate"}>{loading || toolLoading ? <span className="spinner" /> : <span>↑</span>}</button>
          </div>
          {attachment && <div className="attachment-chip"><span>📎</span><span>{attachment.name}</span><button type="button" aria-label="Remove attachment" onClick={() => setAttachment(null)}>×</button></div>}
        </form>

        {toolError && <div className="notice error"><strong>Tool could not finish</strong><p>{toolError}</p></div>}
        {generatedVideo && <div className="generated-media"><video controls playsInline src={generatedVideo} /><a className="tool-button" href={generatedVideo} target="_blank" rel="noreferrer" download>Open / download video</a></div>}
        <section className="results" aria-live="polite">
          {error && <div className="notice error"><strong>Search did not finish</strong><p>{error}</p><button className="retry-button" onClick={() => void search()}>Try again</button></div>}
          {messages.map((message, index) => {
            const userQuestionNumber = message.role === "user"
              ? messages.slice(0, index + 1).filter((item) => item.role === "user").length
              : 0;
            const showConversationAd = message.role === "user" && userQuestionNumber > 0 && userQuestionNumber % 6 === 0;
            return <div className="response-wrap" key={index}>
            {message.role === "user" ? <><div className="user-question"><p>{message.content}</p></div></> :
            <div className="assistant-response"><div className="response-body"><div className="answer-text">{renderAnswer(message.content, message.sources || [])}</div>{message.imageUrl && <div className="generated-media"><img src={message.imageUrl} alt="Image generated by Xedrion AI" /><a className="tool-button" href={message.imageUrl} download="xedrion-image.png">Download image</a></div>}{message.downloadUrl && <div className="generated-media"><a className="tool-button" href={message.downloadUrl} download={message.downloadName || "xedrion-analysis.xlsx"}>Download generated file</a></div>}{message.sources && message.sources.length > 0 && <div className="answer-sources" aria-label="Web sources"><strong>Sources ({message.sources.length})</strong>{message.sources.slice(0, 8).map((source, sourceIndex) => { const parsedDate = source.datePublished ? new Date(source.datePublished) : null; const published = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : ""; return <a key={source.url + "-" + sourceIndex} href={source.url} target="_blank" rel="noopener noreferrer"><span>{source.title || source.url}</span>{published && <small>Published {published}</small>}{source.snippet && <small>{source.snippet}</small>}</a>; })}</div>}
              <div className="response-actions"><button onClick={() => { void navigator.clipboard?.writeText(message.content); }} title="Copy answer">Copy</button>{message.feedbackStatus === "helpful" || message.feedbackStatus === "needs_work" ? <span aria-live="polite">Feedback saved</span> : <><button type="button" onClick={() => void sendFeedback(index, "helpful")} disabled={message.feedbackStatus === "saving"} title="This answer was helpful">👍 Helpful</button><button type="button" onClick={() => { setFeedbackForIndex(feedbackForIndex === index ? null : index); setFeedbackReason("incorrect"); setFeedbackComment(""); }} disabled={message.feedbackStatus === "saving"} title="Tell us what went wrong">👎</button></>}</div>{feedbackForIndex === index && <form className="feedback-panel" onSubmit={(event) => { event.preventDefault(); void sendFeedback(index, "needs_work", feedbackComment); }}><strong>What went wrong?</strong><label><input type="radio" name={"feedback-reason-" + index} value="incorrect" checked={feedbackReason === "incorrect"} onChange={() => setFeedbackReason("incorrect")} /> Incorrect answer</label><label><input type="radio" name={"feedback-reason-" + index} value="outdated" checked={feedbackReason === "outdated"} onChange={() => setFeedbackReason("outdated")} /> Outdated information</label><label><input type="radio" name={"feedback-reason-" + index} value="did_not_follow_instructions" checked={feedbackReason === "did_not_follow_instructions"} onChange={() => setFeedbackReason("did_not_follow_instructions")} /> Didn’t follow my instructions</label><label><input type="radio" name={"feedback-reason-" + index} value="poorly_formatted" checked={feedbackReason === "poorly_formatted"} onChange={() => setFeedbackReason("poorly_formatted")} /> Poorly formatted or unclear</label><label><input type="radio" name={"feedback-reason-" + index} value="other" checked={feedbackReason === "other"} onChange={() => setFeedbackReason("other")} /> Other</label><textarea value={feedbackComment} onChange={(event) => setFeedbackComment(event.target.value)} rows={2} maxLength={2000} placeholder="Add details (optional)" /><div><button type="button" onClick={() => setFeedbackForIndex(null)}>Cancel</button><button type="submit">Send feedback</button></div></form>}
            </div></div>}
          </div>;
          })}
          {(loading || toolLoading) && <div className="response-wrap pending-response"><div className="assistant-response"><div className="answer-text"><span className="spinner" /> {toolLoading ? (toolMode === "image" ? "Creating one image from your request…" : toolMode === "video" ? "Creating your video…" : "Preparing your file…") : "Searching and thinking…"} {toolLoading && <button className="retry-button" type="button" onClick={() => { mediaAbortRef.current?.abort(); mediaAbortRef.current = null; setToolLoading(false); setToolMode("search"); setToolError(""); }}>Stop</button>}</div></div></div>}
          <div ref={resultsEndRef} />

        </section>
      </section>
      {showVideoGate && <div className="ad-gate-backdrop" role="dialog" aria-modal="true" aria-labelledby="ad-gate-title">
        <section className="ad-gate">
          <button className="ad-gate-close" type="button" onClick={() => setShowVideoGate(false)} aria-label="Close ad">×</button>
          <span className="ad-label">Sponsored video</span>
          <h2 id="ad-gate-title">Watch ads to continue</h2>
          <p>Help support free access to Xedrion AI. This prompt closes automatically in {gateCountdown} seconds.</p>
          <div className="ad-video-placeholder"><span aria-hidden="true">▶</span><strong>Video ad placement</strong><small>Connect approved video inventory to show a real ad here.</small></div>
          <button className="ad-gate-continue" type="button" onClick={continueAfterAd}>Watch ad to continue</button>
          <button className="ad-gate-skip" type="button" onClick={() => setShowVideoGate(false)}>Continue to AI</button>
        </section>
      </div>}
      <footer className="footer">Xedrion can make mistakes. Check important information.</footer>
    </main>
  );
}
