"use client";
import type { ReactNode } from "react";

export type KpiTone = "neutral" | "ok" | "warn" | "danger";

export interface KpiDelta {
  value: number;
  pct: number;
  label: string;
  direction: "up" | "down" | "flat";
}

interface KpiCardProps {
  icon?: ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone?: KpiTone;
  delta?: KpiDelta | null;
  deltaGoodWhenUp?: boolean;
  size?: "lg" | "md" | "sm";
}

const toneRing: Record<KpiTone, string> = {
  neutral: "border-app-border",
  ok: "border-app-border",
  warn: "border-amber-800/60",
  danger: "border-red-800/60",
};

export default function KpiCard({
  icon,
  label,
  value,
  sub,
  tone = "neutral",
  delta,
  deltaGoodWhenUp = false,
  size = "lg",
}: KpiCardProps) {
  const valueSize = size === "lg" ? "text-2xl" : size === "md" ? "text-xl" : "text-lg";
  const padSize = size === "lg" ? "p-4" : "p-3";

  const deltaColor = !delta
    ? ""
    : delta.direction === "flat"
    ? "text-neutral-500"
    : delta.direction === "up"
    ? deltaGoodWhenUp
      ? "text-green-400"
      : "text-neutral-400"
    : deltaGoodWhenUp
    ? "text-red-400"
    : "text-neutral-400";

  const deltaArrow = delta?.direction === "up" ? "▲" : delta?.direction === "down" ? "▼" : "—";

  return (
    <div className={`bg-app-card border ${toneRing[tone]} rounded-lg ${padSize}`}>
      <div className="flex items-center gap-2 text-xs text-neutral-400">
        {icon}
        <span className="uppercase tracking-wide">{label}</span>
      </div>
      <div className={`${valueSize} font-bold mt-1.5 text-neutral-100`}>{value}</div>
      {sub && <div className="text-xs text-neutral-500 mt-1">{sub}</div>}
      {delta && (
        <div className={`text-xs mt-1 font-medium ${deltaColor}`}>
          {deltaArrow} {delta.label}
        </div>
      )}
    </div>
  );
}