"use client";
import Link from "next/link";
import { Sparkle, ArrowRight } from "@phosphor-icons/react";

interface Props {
  headline: string;
  insights: string[];
  suggestedActions: Array<{ label: string; href: string }>;
}

export default function AIAssistantPanel({ headline, insights, suggestedActions }: Props) {
  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <Sparkle size={14} weight="regular" className="text-gold" />
          AI Assistant
        </h2>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gold/15 text-gold border border-gold/30 font-medium">
          Beta
        </span>
      </div>

      <p className="text-xs text-neutral-400">
        {headline}. Here are today&apos;s key insights.
      </p>

      <ul className="space-y-1.5 text-xs text-neutral-300">
        {insights.map((line, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="text-gold mt-0.5 shrink-0">▸</span>
            <span>{line}</span>
          </li>
        ))}
      </ul>

      {suggestedActions.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-app-border">
          <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-medium">
            Suggested actions
          </div>
          {suggestedActions.map((a, i) => (
            <Link
              key={i}
              href={a.href}
              className="flex items-center justify-between text-xs bg-app-bg hover:bg-neutral-900 border border-app-border rounded-md px-3 py-2 text-neutral-200 transition-colors"
            >
              <span>{a.label}</span>
              <ArrowRight size={12} weight="regular" className="text-neutral-500" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}