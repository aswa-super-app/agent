"use client";

import { useState, useRef, useEffect, useCallback } from "react";

// ── Types ──────────────────────────────────────────────────────────────

export interface ChatFile {
  name: string;
  type: string;
  size: number;
  /** Text content extracted client-side (txt, csv, json, md, code files) */
  content?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  table?: { headers: string[]; rows: (string | number)[][] };
  files?: ChatFile[];
  timestamp: Date;
  provider?: string;
}

interface ChatPanelProps {
  /** Compact mode for the bubble (reduced header, no quick commands bar) */
  compact?: boolean;
  /** Additional class names for the root container */
  className?: string;
}

// ── File helpers ───────────────────────────────────────────────────────

const TEXT_EXTENSIONS = new Set([
  "txt", "csv", "json", "md", "xml", "html", "css", "js", "ts",
  "tsx", "jsx", "py", "sql", "yaml", "yml", "toml", "ini", "env",
  "sh", "bash", "prisma", "graphql", "log",
]);

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per file
const MAX_FILES = 5;

function isTextFile(file: File): boolean {
  if (file.type.startsWith("text/")) return true;
  if (file.type === "application/json") return true;
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  return TEXT_EXTENSIONS.has(ext);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function fileIcon(type: string, name: string): string {
  if (type.startsWith("image/")) return "\uD83D\uDDBC\uFE0F";
  if (type === "application/pdf") return "\uD83D\uDCC4";
  if (type.includes("spreadsheet") || type.includes("excel") || type === "text/csv" || name.endsWith(".csv")) return "\uD83D\uDCCA";
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (["js", "ts", "tsx", "jsx", "py", "sql", "prisma"].includes(ext)) return "\uD83D\uDCBB";
  if (["json", "xml", "yaml", "yml", "toml"].includes(ext)) return "\u2699\uFE0F";
  return "\uD83D\uDCCE";
}

async function readFileContent(file: File): Promise<ChatFile> {
  const base: ChatFile = {
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
  };

  if (isTextFile(file) && file.size <= MAX_FILE_SIZE) {
    try {
      base.content = await file.text();
    } catch { /* non-critical — send without content */ }
  }

  return base;
}

// ── Copy button for code blocks ────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="absolute top-2 right-2 px-2 py-1 text-[10px] rounded transition-colors
        bg-[var(--color-surface-tertiary)] text-[var(--color-text-secondary)]
        hover:bg-[var(--color-border)]"
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

// ── Markdown-lite renderer ─────────────────────────────────────────────

function renderText(text: string) {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  lines.forEach((line, li) => {
    if (line.startsWith("```")) {
      if (inCodeBlock) {
        const code = codeLines.join("\n");
        elements.push(
          <div key={`code-${li}`} className="relative my-2">
            <CopyButton text={code} />
            <pre className="bg-gray-900 text-green-400 text-xs rounded p-3 pr-16 overflow-x-auto font-mono">
              {code}
            </pre>
          </div>
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      return;
    }

    // Inline formatting
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    const formatted = parts.map((part, pi) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={pi} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={pi}
            className="px-1 py-0.5 rounded text-xs font-mono
              bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });

    const isBullet = line.match(/^[-•]\s+/);
    if (isBullet) {
      elements.push(
        <div key={li} className="flex gap-2 pl-2">
          <span className="text-[var(--color-text-muted)] select-none">
            &bull;
          </span>
          <span>
            {formatted.map((f) =>
              typeof f === "string" ? f.replace(/^[-•]\s+/, "") : f
            )}
          </span>
        </div>
      );
    } else if (line.trim() === "") {
      elements.push(<div key={li} className="h-2" />);
    } else {
      elements.push(<div key={li}>{formatted}</div>);
    }
  });

  return <>{elements}</>;
}

// ── Table renderer ─────────────────────────────────────────────────────

function renderTable(table: {
  headers: string[];
  rows: (string | number)[][];
}) {
  return (
    <div className="my-2 overflow-x-auto border border-[var(--color-border)] rounded">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-[var(--color-surface-secondary)] border-b border-[var(--color-border)]">
            {table.headers.map((h, i) => (
              <th
                key={i}
                className="px-3 py-2 text-left font-medium text-[var(--color-text-secondary)] whitespace-nowrap"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr
              key={ri}
              className={
                ri % 2 === 0
                  ? "bg-[var(--color-surface)]"
                  : "bg-[var(--color-surface-secondary)]"
              }
            >
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className={`px-3 py-1.5 whitespace-nowrap ${typeof cell === "number" ? "text-right tabular-nums" : ""}`}
                >
                  {typeof cell === "number" ? cell.toLocaleString() : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────

export default function ChatPanel({ compact = false, className = "" }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<ChatFile[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [ratings, setRatings] = useState<Record<string, "thumbs_up" | "thumbs_down">>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const greetedRef = useRef(false);

  // File handling
  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    const toAdd: ChatFile[] = [];

    for (const file of files) {
      if (pendingFiles.length + toAdd.length >= MAX_FILES) break;
      if (file.size > MAX_FILE_SIZE) continue;
      toAdd.push(await readFileContent(file));
    }

    if (toAdd.length > 0) setPendingFiles((prev) => [...prev, ...toAdd].slice(0, MAX_FILES));
  }, [pendingFiles.length]);

  const removeFile = useCallback((index: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // Quality rating for assistant messages
  const handleRate = useCallback(async (msg: ChatMessage, quality: "thumbs_up" | "thumbs_down") => {
    // Toggle off if same rating clicked again
    if (ratings[msg.id] === quality) {
      setRatings((prev) => { const next = { ...prev }; delete next[msg.id]; return next; });
      return;
    }
    setRatings((prev) => ({ ...prev, [msg.id]: quality }));
    // Find the preceding user message for context
    const idx = messages.findIndex((m) => m.id === msg.id);
    const userMsg = messages.slice(0, idx).reverse().find((m) => m.role === "user");
    if (!userMsg) return;
    try {
      await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rate", userMessage: userMsg.text, quality }),
      });
    } catch { /* fire-and-forget */ }
  }, [ratings, messages]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
  }, [addFiles]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Auto-greet on first load
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;

    const autoGreet = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: "Hello!", history: [] }),
        });
        if (res.ok) {
          const data = await res.json();
          setMessages([
            {
              id: "welcome",
              role: "assistant",
              text: data.text || "Welcome! How can I help?",
              table: data.table,
              provider: data.provider,
              timestamp: new Date(),
            },
          ]);
        } else {
          setMessages([
            {
              id: "welcome",
              role: "assistant",
              text: "Welcome to **ASWA Agent**! How can I help you today?",
              timestamp: new Date(),
            },
          ]);
        }
      } catch {
        setMessages([
          {
            id: "welcome",
            role: "assistant",
            text: "Welcome to **ASWA Agent**! How can I help you today?",
            timestamp: new Date(),
          },
        ]);
      } finally {
        setLoading(false);
        inputRef.current?.focus();
      }
    };

    autoGreet();
  }, []);

  const sendMessage = async () => {
    const msg = input.trim();
    if ((!msg && pendingFiles.length === 0) || loading) return;

    const attachedFiles = pendingFiles.length > 0 ? [...pendingFiles] : undefined;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: msg || `[Attached ${attachedFiles?.length} file${attachedFiles && attachedFiles.length > 1 ? "s" : ""}]`,
      files: attachedFiles,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setPendingFiles([]);
    setLoading(true);

    // Build file context for the AI
    const fileContext = attachedFiles
      ?.filter((f) => f.content)
      .map((f) => `--- File: ${f.name} (${f.type}, ${formatFileSize(f.size)}) ---\n${f.content}`)
      .join("\n\n");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg || "Please analyze the attached files.",
          fileContext: fileContext || undefined,
          fileNames: attachedFiles?.map((f) => f.name),
          history: messages
            .filter((m) => m.id !== "welcome")
            .slice(-10)
            .map((m) => ({
              role: m.role === "user" ? "user" : "assistant",
              text: m.text,
            })),
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }

      const data = await res.json();

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.text || "No response.",
          table: data.table,
          provider: data.provider,
          timestamp: new Date(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: `Error: ${err instanceof Error ? err.message : String(err)}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const quickCommands = [
    "health",
    "overview",
    "principals",
    "clients",
    "submissions",
    "invoices",
    "advisers",
    "agents",
    "skills",
    "workflows",
  ];

  const sendQuickCommand = useCallback(
    async (cmd: string) => {
      if (loading) return;
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: cmd,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: cmd,
            history: messages
              .filter((m) => m.id !== "welcome")
              .slice(-10)
              .map((m) => ({
                role: m.role === "user" ? "user" : "assistant",
                text: m.text,
              })),
          }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: data.text || "No response.",
            table: data.table,
            provider: data.provider,
            timestamp: new Date(),
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            timestamp: new Date(),
          },
        ]);
      } finally {
        setLoading(false);
        inputRef.current?.focus();
      }
    },
    [loading, messages]
  );

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Header — hidden in compact mode (bubble provides its own) */}
      {!compact && (
        <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
          <div>
            <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
              ASWA Agent
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)]">
              AI-powered data assistant &amp; code generator
            </p>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {quickCommands.map((cmd) => (
              <button
                key={cmd}
                onClick={() => sendQuickCommand(cmd)}
                disabled={loading}
                className="px-2 py-1 text-xs border rounded transition-colors disabled:opacity-50
                  border-[var(--color-border)] text-[var(--color-text-secondary)]
                  hover:bg-[var(--color-surface-secondary)]"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages — with drag-drop zone */}
      <div
        ref={scrollRef}
        className={`flex-1 overflow-y-auto py-4 space-y-4 relative ${dragOver ? "ring-2 ring-[var(--color-primary)] ring-inset rounded-lg" : ""}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {dragOver && (
          <div className="absolute inset-0 bg-[var(--color-primary)]/5 flex items-center justify-center z-10 rounded-lg pointer-events-none">
            <div className="text-sm font-medium text-[var(--color-primary)]">
              Drop files here
            </div>
          </div>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-lg px-4 py-3 text-sm ${
                msg.role === "user"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)]"
              }`}
            >
              {/* Attached files */}
              {msg.files && msg.files.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {msg.files.map((f, fi) => (
                    <span
                      key={fi}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] ${
                        msg.role === "user"
                          ? "bg-white/15 text-white/90"
                          : "bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      {fileIcon(f.type, f.name)} {f.name}
                      <span className="opacity-60">({formatFileSize(f.size)})</span>
                    </span>
                  ))}
                </div>
              )}
              {renderText(msg.text)}
              {msg.table && renderTable(msg.table)}
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-[10px] text-[var(--color-text-muted)]">
                  {msg.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {msg.provider && (
                    <span className="ml-2 opacity-60">via {msg.provider}</span>
                  )}
                </span>
                {msg.role === "assistant" && (
                  <span className="flex gap-0.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => handleRate(msg, "thumbs_up")}
                      className={`p-0.5 rounded transition-colors ${
                        ratings[msg.id] === "thumbs_up"
                          ? "text-green-600 dark:text-green-400"
                          : "text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
                      }`}
                      title="Good response"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
                        <path d="M2.09 15a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.73a1 1 0 0 0 .78-.37l3.23-4.05a.5.5 0 0 1 .87.33V5.5a1 1 0 0 0 1 1h3.78a1 1 0 0 1 .97 1.22l-1.14 5A1 1 0 0 1 11.34 13H6.09a1 1 0 0 1-1-1V7.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(msg, "thumbs_down")}
                      className={`p-0.5 rounded transition-colors ${
                        ratings[msg.id] === "thumbs_down"
                          ? "text-red-600 dark:text-red-400"
                          : "text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
                      }`}
                      title="Poor response"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
                        <path d="M13.91 1a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1.73a1 1 0 0 0-.78.37l-3.23 4.05a.5.5 0 0 1-.87-.33V10.5a1 1 0 0 0-1-1H2.52a1 1 0 0 1-.97-1.22l1.14-5A1 1 0 0 1 3.66 3h5.25a1 1 0 0 1 1 1v4.5" />
                      </svg>
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-4 py-3">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-[var(--color-text-muted)] rounded-full animate-bounce" />
                <span className="w-2 h-2 bg-[var(--color-text-muted)] rounded-full animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 bg-[var(--color-text-muted)] rounded-full animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick commands in compact mode — horizontal scroll */}
      {compact && (
        <div className="flex gap-1 overflow-x-auto pb-2 px-1">
          {quickCommands.slice(0, 6).map((cmd) => (
            <button
              key={cmd}
              onClick={() => sendQuickCommand(cmd)}
              disabled={loading}
              className="px-2 py-0.5 text-[10px] border rounded whitespace-nowrap transition-colors disabled:opacity-50
                border-[var(--color-border)] text-[var(--color-text-secondary)]
                hover:bg-[var(--color-surface-secondary)]"
            >
              {cmd}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-[var(--color-border)] pt-3">
        {/* Pending files bar */}
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {pendingFiles.map((f, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px]
                  bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)]
                  border border-[var(--color-border)]"
              >
                {fileIcon(f.type, f.name)} {f.name}
                <button
                  onClick={() => removeFile(i)}
                  className="ml-0.5 hover:text-red-500 text-[var(--color-text-muted)]"
                  title="Remove"
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          {/* File attach button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || pendingFiles.length >= MAX_FILES}
            className="px-3 py-2.5 border rounded-lg transition-colors disabled:opacity-50
              border-[var(--color-border)] text-[var(--color-text-secondary)]
              hover:bg-[var(--color-surface-secondary)]"
            title={`Attach files (${pendingFiles.length}/${MAX_FILES})`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            aria-label="Attach files"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
            accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx,.txt,.json,.md,.xml,.html,.css,.js,.ts,.tsx,.jsx,.py,.sql,.yaml,.yml,.toml,.prisma,.graphql,.log,.env,.sh"
          />
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              compact
                ? "Ask anything..."
                : "Ask anything — query data, generate code, search knowledge..."
            }
            disabled={loading}
            className="flex-1 px-4 py-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 disabled:opacity-50
              border-[var(--color-border)] bg-[var(--color-surface)]
              text-[var(--color-text-primary)]
              focus:ring-[var(--color-primary)] focus:border-transparent"
          />
          <button
            onClick={sendMessage}
            disabled={loading || (!input.trim() && pendingFiles.length === 0)}
            className="px-4 py-2.5 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed
              bg-[var(--color-primary)] text-white hover:opacity-90"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
