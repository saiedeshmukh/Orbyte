"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Sparkles,
  X,
  Send,
  Loader2,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  History,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import type {
  AssistantContextState,
  PendingConfirmation,
} from "@/backend/lib/assistant-engine";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  actionResult?: { ok: boolean; label: string };
  pendingConfirmation?: PendingConfirmation;
}

interface SavedChat {
  id: string;
  title: string;
  updatedAt: string;
  messages: Message[];
}

const QUICK_PROMPTS = [
  "Check hackathon readiness",
  "Plan next steps for this hackathon",
  "Which deadline is closest?",
  "Show me all pending tasks",
  "What is everyone working on?",
  "Summarize our GitHub activity",
];

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={i} className="italic text-[var(--text-secondary)]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-[var(--bg-canvas)]/80 border border-[var(--border-subtle)] px-1 py-0.5 font-mono text-[11px] text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="my-2 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[#07060b]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-[10px] text-[var(--text-muted)]">
        <span className="font-mono uppercase">{language || "code"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[#e4e4e7]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function FormattedMessage({ content }: { content: string }) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-1.5">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const inner = seg.slice(3, -3);
          const firstNl = inner.indexOf("\n");
          const lang = firstNl > -1 ? inner.slice(0, firstNl).trim() : "";
          const code = firstNl > -1 ? inner.slice(firstNl + 1).trimEnd() : inner.trim();
          return <CodeBlock key={sIdx} language={lang} code={code} />;
        }

        const lines = seg.split("\n");
        return (
          <div key={sIdx} className="space-y-1">
            {lines.map((line, i) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={i} className="h-1" />;
              if (trimmed.startsWith("- ")) {
                return (
                  <div key={i} className="flex items-start gap-2 pl-1">
                    <span className="mt-1.5 h-1 w-1 rounded-full bg-[var(--accent)] shrink-0" />
                    <span>{renderInlineFormatting(trimmed.slice(2))}</span>
                  </div>
                );
              }
              return <p key={i}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

const WELCOME_MSG: Message = {
  id: "welcome",
  role: "assistant",
  content:
    "I'm **ORBYTE AI** — ask me anything (coding, debugging, math, interview prep, writing) or command your ORBYTE workspace.",
};

export function AIAssistantDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const [messages, setMessages] = React.useState<Message[]>([WELCOME_MSG]);
  const [savedChats, setSavedChats] = React.useState<SavedChat[]>([]);
  const [showHistory, setShowHistory] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const [contextState, setContextState] = React.useState<AssistantContextState>({});
  const [insights, setInsights] = React.useState<string[]>([]);
  const [input, setInput] = React.useState("");
  const [rulebook, setRulebook] = React.useState("");
  const [showRulebook, setShowRulebook] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const storageKey = activeWorkspace?.id ? `orbyte_ai_history_${activeWorkspace.id}` : null;

  React.useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setSavedChats(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, [storageKey]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const persistCurrentChat = (msgs: Message[]) => {
    if (!storageKey || msgs.length <= 1) return;
    const firstUser = msgs.find((m) => m.role === "user");
    const title = firstUser ? firstUser.content.slice(0, 42) : "Conversation";
    const entry: SavedChat = {
      id: firstUser?.id || `chat-${Date.now()}`,
      title,
      updatedAt: new Date().toISOString(),
      messages: msgs.slice(-20),
    };
    setSavedChats((prev) => {
      const next = [entry, ...prev.filter((c) => c.id !== entry.id)].slice(0, 8);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const sendRequest = async (payload: {
    questionText?: string;
    confirmedAction?: PendingConfirmation;
  }) => {
    if (!activeWorkspace?.id || loading) return;
    const q = payload.questionText?.trim() || "";
    if (!q && !payload.confirmedAction) return;

    const nextHistory = messages
      .filter((m) => m.id !== "welcome" && m.content)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    if (q) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", content: q },
      ]);
      setInput("");
    }
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          question: q || "Confirm action",
          rulebookText: showRulebook ? rulebook : undefined,
          history: nextHistory,
          context: contextState,
          confirmedAction: payload.confirmedAction,
        }),
      });
      const data = await res.json();
      if (data.contextPatch) {
        setContextState((prev) => ({ ...prev, ...data.contextPatch }));
      }
      if (Array.isArray(data.insights)) {
        setInsights(data.insights);
      }

      const fullText: string = data.answer || data.error || "No response.";
      const msgId = `a-${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          role: "assistant",
          content: "",
          actionResult: data.actionResult,
          pendingConfirmation: data.pendingConfirmation,
        },
      ]);

      let idx = 0;
      const chunk = Math.max(6, Math.ceil(fullText.length / 18));
      const timer = setInterval(() => {
        idx = Math.min(fullText.length, idx + chunk);
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === msgId ? { ...m, content: fullText.slice(0, idx) } : m
          );
          if (idx >= fullText.length) {
            persistCurrentChat(updated);
          }
          return updated;
        });
        if (idx >= fullText.length) clearInterval(timer);
      }, 16);

      if (showRulebook && rulebook) {
        setRulebook("");
        setShowRulebook(false);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: "assistant", content: "Failed to reach ORBYTE AI." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const resetChat = () => {
    persistCurrentChat(messages);
    setContextState({});
    setShowHistory(false);
    setMessages([WELCOME_MSG]);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 w-full max-w-md glass-panel border-l border-[var(--border-subtle)] flex flex-col h-full shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">ORBYTE AI</h2>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    General & Workspace Assistant
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {savedChats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    title="Chat history"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetChat}
                  title="New chat"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {showHistory && savedChats.length > 0 && (
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-1 max-h-44 overflow-y-auto">
                <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Recent Conversations
                </p>
                {savedChats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setMessages(c.messages);
                      setShowHistory(false);
                    }}
                    className="w-full text-left rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] truncate cursor-pointer"
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}

            {/* Proactive Insights Strip */}
            {insights.length > 0 && (
              <div className="border-b border-[var(--border-subtle)] bg-amber-500/10 px-4 py-2 text-[11px] text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">{insights[0]}</span>
              </div>
            )}

            {/* Quick Prompts */}
            <div className="border-b border-[var(--border-subtle)] px-4 py-2 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => sendRequest({ questionText: p })}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowRulebook((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-1 text-[11px] text-[var(--accent)] hover:opacity-90 cursor-pointer"
              >
                <FileText className="h-3 w-3" />
                Rulebook
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`group relative rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "ml-10 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--text-primary)]"
                      : "mr-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {m.actionResult && (
                    <div
                      className={`mb-1.5 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
                        m.actionResult.ok
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {m.actionResult.label}
                    </div>
                  )}
                  <FormattedMessage content={m.content} />
                  {m.role === "assistant" && m.content && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(m.content);
                        setCopiedId(m.id);
                        setTimeout(() => setCopiedId(null), 1600);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-70 group-hover:opacity-100 cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedId === m.id ? "Copied" : "Copy"}
                    </button>
                  )}
                  {m.pendingConfirmation && (
                    <div className="mt-2.5 flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <Button
                        size="sm"
                        className="h-7 text-[11px]"
                        disabled={loading}
                        onClick={() =>
                          sendRequest({ confirmedAction: m.pendingConfirmation })
                        }
                      >
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() =>
                          setMessages((prev) =>
                            prev.map((x) =>
                              x.id === m.id ? { ...x, pendingConfirmation: undefined } : x
                            )
                          )
                        }
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </motion.div>
              ))}
              {loading && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
                  <span className="flex gap-1">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15 }}
                        className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                      />
                    ))}
                  </span>
                  <span>Thinking</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {showRulebook && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2">
                <Textarea
                  placeholder="Paste competition rulebook text..."
                  className="min-h-[72px] text-xs"
                  value={rulebook}
                  onChange={(e) => setRulebook(e.target.value)}
                />
                <Button
                  size="sm"
                  className="w-full h-8 text-xs"
                  onClick={() => sendRequest({ questionText: "Analyze this rulebook" })}
                  disabled={!rulebook.trim() || loading}
                >
                  Analyze Rulebook
                </Button>
              </div>
            )}

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendRequest({ questionText: input });
              }}
              className="border-t border-[var(--border-subtle)] p-3 flex gap-2"
            >
              <Input
                placeholder="Ask anything or command ORBYTE..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="text-xs"
              />
              <Button type="submit" size="icon" disabled={loading || !input.trim()}>
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
