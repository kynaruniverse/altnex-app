"use client";
import { Clock } from "@phosphor-icons/react";
import type { FeedEvent } from "@/lib/deriveKpis";

function formatRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function ActivityFeedPanel({ feed }: { feed: FeedEvent[] }) {
  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <Clock size={14} weight="regular" className="text-gold" />
          Activity Feed
        </h2>
      </div>
      {feed.length === 0 ? (
        <div className="text-xs text-neutral-500 py-4">
          History builds as snapshots are saved. First meaningful change creates a point.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[280px] overflow-y-auto">
          {feed.slice(0, 8).map((e, i) => (
            <div key={i} className="flex items-start gap-2.5 text-xs">
              <span
                className={`mt-1 inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                  e.severity === "danger" ? "bg-red-400" : e.severity === "warn" ? "bg-amber-400" : "bg-gold"
                }`}
              />
              <div className="flex-1 min-w-0">
                <div className="text-neutral-200">{e.summary}</div>
                <div className="text-neutral-500 text-[10px] mt-0.5">{formatRelative(e.time)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}