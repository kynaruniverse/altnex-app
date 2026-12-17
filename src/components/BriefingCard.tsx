"use client";
import { useState } from "react";
import { BriefingOutput } from "@/lib/briefing";

export default function BriefingCard({ briefing }: { briefing: BriefingOutput }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(briefing.copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const toneStyles = {
    ok: "border-l-green-500",
    warn: "border-l-amber-500",
    danger: "border-l-red-500",
    neutral: "border-l-neutral-600",
  };

  return (
    <div className="bg-gradient-to-br from-neutral-900 to-neutral-900/50 border border-neutral-800 rounded-lg p-5">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h2 className="text-lg font-semibold">{briefing.greeting}</h2>
          <p className="text-sm text-neutral-400 mt-0.5">Headline: <span className="text-neutral-200">{briefing.headline}</span></p>
        </div>
        <button
          onClick={copy}
          className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm"
        >
          {copied ? "✓ Copied" : "📋 Copy Brief"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {briefing.sections.map((s, i) => (
          <div key={i} className={`bg-neutral-950/50 border-l-2 pl-3 py-2 ${toneStyles[s.tone ?? "neutral"]}`}>
            <div className="text-xs font-semibold text-neutral-300 uppercase tracking-wide mb-1.5">
              {s.heading}
            </div>
            <ul className="space-y-1">
              {s.lines.map((l, j) => (
                <li key={j} className="text-sm text-neutral-200">{l}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}