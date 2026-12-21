"use client";

import * as React from "react";
import { Sparkles, X, Send, Loader2, FileText } from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Which deadline is nearest?",
  "What should I work on today?",
  "Which results are pending?",
  "What is the next round?",
  "What tasks are assigned to each member?",
  "Summarize my upcoming week.",
];

export function AIAssistantDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { activeWorkspace } = useWorkspace();
  const [messages, setMessages] = React.useState<Message[]>([
    {
      role: "assistant",
      content:
        "Ask me about your deadlines, today's priorities, pending results, upcoming rounds, or paste a competition rulebook to extract dates and requirements.",
    },
  ]);
  const [input, setInput] = React.useState("");
  const [rulebook, setRulebook] = React.useState("");
  const [showRulebook, setShowRulebook] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const ask = async (questionText: string) => {
    if (!activeWorkspace?.id || !questionText.trim() || loading) return;
    const q = questionText.trim();
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          question: q,
          rulebookText: showRulebook ? rulebook : undefined,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer || data.error || "No response." },
      ]);
      if (showRulebook && rulebook) {
        setRulebook("");
        setShowRulebook(false);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Failed to reach assistant endpoint." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col h-full shadow-2xl animate-page-enter">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">ORBYTE Assistant</h2>
              <p className="text-[10px] text-[var(--text-muted)]">
                Grounded in {activeWorkspace?.name || "your workspace"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[var(--border-subtle)] px-4 py-2.5 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => ask(p)}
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
            Analyze Rulebook
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "ml-8 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--text-primary)]"
                  : "mr-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {m.content}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
              Querying workspace records...
            </div>
          )}
        </div>

        {showRulebook && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2">
            <Textarea
              placeholder="Paste competition rulebook text here, then click Analyze..."
              className="min-h-[80px] text-xs"
              value={rulebook}
              onChange={(e) => setRulebook(e.target.value)}
            />
            <Button
              size="sm"
              className="w-full h-8 text-xs"
              onClick={() => ask("Analyze this competition's rulebook")}
              disabled={!rulebook.trim() || loading}
            >
              Analyze Rulebook
            </Button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="border-t border-[var(--border-subtle)] p-3 flex gap-2"
        >
          <Input
            placeholder="Ask about deadlines, tasks, rounds..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button type="submit" size="icon" disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
