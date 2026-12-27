"use client";
import { useEffect, useRef, useState } from "react";
import { answerQuery, CopilotResponse } from "@/lib/copilot";
import { StoreSchema } from "@/lib/store";
import { loadSettings } from "@/lib/settings";

interface Message {
  role: "user" | "bot";
  content: string;
  response?: CopilotResponse;
}

const SUGGESTIONS = [
  "What's our THP progress?",
  "What's our biggest risk?",
  "Which permits are expiring?",
  "Draft a client update",
  "What should I do today?",
  "How many OTDR failures?",
];

export default function CopilotChat({ store }: { store: StoreSchema }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
  
    let response: CopilotResponse | null = null;
    const settings = loadSettings();
    if (settings.llmProvider !== "none" && settings.llmApiKey.trim()) {
      try {
        const sanitizedStore = {
          ...store,
          thp: store.thp
            ? {
                completed_thp: store.thp.completed_thp,
                target_thp: store.thp.target_thp,
                percent_complete: store.thp.percent_complete,
                sprint_days: store.thp.sprint_days,
                days_elapsed: store.thp.days_elapsed,
                days_remaining: store.thp.days_remaining,
                pace_required: store.thp.pace_required,
                pace_actual: store.thp.pace_actual,
                on_track: store.thp.on_track,
                sprint_start: store.thp.sprint_start,
                streets: store.thp.streets,
                polygons: store.thp.polygons,
                total_spend_gbp: store.thp.total_spend_gbp,
                last_updated: store.thp.last_updated,
              }
            : null,
        };
        const res = await fetch("/api/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: trimmed,
            store: sanitizedStore,
            provider: settings.llmProvider,
            api_key: settings.llmApiKey,
            model: settings.llmModel || undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.title && data.body) {
            response = data as CopilotResponse;
          }
        }
      } catch {
        // fall through to rule-based
      }
    }
    if (!response) response = answerQuery(trimmed, store);
  
    setMessages((prev) => [
      ...prev,
      { role: "bot", content: response!.title, response: response! },
    ]);
    inputRef.current?.focus();
  }

  async function copyText(text: string, idx: number) {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  }

  return (
    <div className="bg-app-card border border-app-border rounded-lg flex flex-col h-[600px]">
      <div className="px-4 py-3 border-b border-app-border flex justify-between items-center">
        <div>
          <div className="font-semibold">🤖 Co-Pilot</div>
          <div className="text-xs text-neutral-500">Rule-based query engine · deterministic, no LLM key needed</div>
        </div>
        {messages.length > 0 && (
          <button onClick={() => setMessages([])} className="text-xs text-neutral-400 hover:text-neutral-200">
            Clear
          </button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="text-sm text-neutral-400 space-y-3">
            <div>Ask me anything about your deployment. Try one of these:</div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="text-xs px-2 py-1 rounded bg-app-bg hover:bg-neutral-900 border border-app-border text-neutral-300 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            {m.role === "user" ? (
              <div className="inline-block bg-gold/15 border border-gold/30 text-gold rounded-lg px-3 py-1.5 text-sm max-w-[85%] text-left">
                {m.content}
              </div>
            ) : (
              <div className="bg-app-bg border border-app-border rounded-lg p-3 max-w-full">
                <div className="font-medium text-sm mb-2">{m.response!.title}</div>
                <div className="text-sm text-neutral-200 whitespace-pre-wrap">
                  {renderMarkdownLite(m.response!.body)}
                </div>
                {m.response!.copyText && (
                  <button
                    onClick={() => copyText(m.response!.copyText!, i)}
                    className="mt-2 text-xs bg-gold hover:bg-gold-hl text-neutral-950 font-medium px-2 py-1 rounded transition-colors"
                  >
                    {copiedIdx === i ? "✓ Copied" : "📋 Copy"}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-app-border p-3">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") send(input); }}
            placeholder="Ask a question or type /help..."
            className="flex-1 bg-app-bg border border-app-border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:border-gold/40 transition-colors"
          />
          <button
            onClick={() => send(input)}
            disabled={!input.trim()}
            className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium disabled:opacity-40 px-4 py-1.5 rounded-md text-sm transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

function renderMarkdownLite(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\`[^\`]+\`)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`")) {
      return <code key={i} className="bg-app-bg border border-app-border px-1 rounded text-xs">{p.slice(1, -1)}</code>;
    }
    return <span key={i}>{p}</span>;
  });
}