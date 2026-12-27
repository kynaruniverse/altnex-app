"use client";
import Link from "next/link";
import { Clock } from "@phosphor-icons/react";

interface Progress24h {
  premises: number;
  entries: number;
  activeWps: number;
  blockedWps: number;
  totalOpenWps: number;
  plannedOpenThp: number;
}

interface Props {
  progress24h: Progress24h;
  remainingThp: number | null;
  plannedIndicator: { label: string; tone: "neutral" | "ok" | "warn" | "danger" };
}

export default function WorksOverview({ progress24h, remainingThp, plannedIndicator }: Props) {
  const toneClass =
    plannedIndicator.tone === "ok"
      ? "border-green-800/60 bg-green-950/20 text-green-300"
      : plannedIndicator.tone === "warn"
      ? "border-amber-800/60 bg-amber-950/20 text-amber-300"
      : plannedIndicator.tone === "danger"
      ? "border-red-800/60 bg-red-950/20 text-red-300"
      : "border-app-border bg-app-bg text-neutral-400";

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <Clock size={14} weight="regular" className="text-gold" />
          24h Works Overview
        </h2>
        <Link href="/jobs" className="text-xs text-gold hover:text-gold-hl transition-colors">
          Manage packages →
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="bg-app-bg border border-app-border rounded-md p-2.5 text-center">
          <div className="text-lg font-bold text-neutral-100">{progress24h.premises}</div>
          <div className="text-[10px] uppercase text-neutral-500 mt-0.5">Premises done</div>
        </div>
        <div className="bg-app-bg border border-app-border rounded-md p-2.5 text-center">
          <div className="text-lg font-bold text-neutral-100">{progress24h.activeWps}</div>
          <div className="text-[10px] uppercase text-neutral-500 mt-0.5">Active WPs</div>
        </div>
        <div className={`bg-app-bg border rounded-md p-2.5 text-center ${progress24h.blockedWps > 0 ? "border-red-800/60" : "border-app-border"}`}>
          <div className={`text-lg font-bold ${progress24h.blockedWps > 0 ? "text-red-400" : "text-neutral-100"}`}>
            {progress24h.blockedWps}
          </div>
          <div className="text-[10px] uppercase text-neutral-500 mt-0.5">Blocked WPs</div>
        </div>
      </div>

      {remainingThp !== null ? (
        <div className="text-xs space-y-1">
          <div className="flex justify-between text-neutral-400">
            <span>Planned open work</span>
            <span className="text-neutral-200">
              {progress24h.plannedOpenThp} THP across {progress24h.totalOpenWps} WP{progress24h.totalOpenWps === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex justify-between text-neutral-400">
            <span>Remaining to hit target</span>
            <span className="text-neutral-200">{remainingThp} THP</span>
          </div>
          <div className={`mt-2 px-2 py-1.5 rounded-md border text-[11px] font-medium ${toneClass}`}>
            {plannedIndicator.label}
          </div>
        </div>
      ) : (
        <div className="text-xs text-neutral-500">
          Upload THP data on THP Progress to compare planned work against target.
        </div>
      )}
    </div>
  );
}