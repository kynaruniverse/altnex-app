import type { SyncModule, CloudHistoryRow } from "./supabaseSync";

export interface Delta {
  value: number;
  pct: number;
  label: string;
  direction: "up" | "down" | "flat";
}

export interface RolloutPoint {
  t: string;
  v: number;
}

export interface FeedEvent {
  time: string;
  module: SyncModule;
  summary: string;
  severity: "info" | "warn" | "danger";
}

export function deltaPercent(current: number | null, prior: number | null): Delta | null {
  if (current === null || prior === null || prior === 0) return null;
  const value = current - prior;
  if (value === 0) return { value: 0, pct: 0, label: "no change", direction: "flat" };
  const pct = (value / prior) * 100;
  const sign = value > 0 ? "+" : "";
  const direction: Delta["direction"] = value > 0 ? "up" : "down";
  return { value, pct, label: `${sign}${pct.toFixed(1)}%`, direction };
}

export function findBaseline(
  history: CloudHistoryRow[],
  module: SyncModule,
  minAgeHours: number = 1
): CloudHistoryRow | null {
  const rows = history.filter((r) => r.module === module);
  if (rows.length < 2) return null;
  const sorted = [...rows].sort(
    (a, b) => new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime()
  );
  const oldest = sorted[0];
  const ageHours = (Date.now() - new Date(oldest.captured_at).getTime()) / 3600000;
  if (ageHours < minAgeHours) return null;
  return oldest;
}

export function rolloutProgressSeries(history: CloudHistoryRow[]): RolloutPoint[] {
  return history
    .filter((r) => r.module === "thp")
    .map((r) => {
      const d = r.data as { completed_thp?: unknown } | null;
      if (!d || typeof d.completed_thp !== "number") return null;
      return { t: r.captured_at, v: d.completed_thp };
    })
    .filter((p): p is RolloutPoint => p !== null)
    .sort((a, b) => new Date(a.t).getTime() - new Date(b.t).getTime());
}

export function activityFeed(history: CloudHistoryRow[], limit: number = 12): FeedEvent[] {
  return history
    .map((r) => toFeedEvent(r))
    .filter((e): e is FeedEvent => e !== null)
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, limit);
}

function toFeedEvent(row: CloudHistoryRow): FeedEvent | null {
  const d = row.data as Record<string, unknown> | null;
  if (!d) return null;
  if (row.module === "thp") {
    const completed = Number(d.completed_thp ?? 0);
    const target = Number(d.target_thp ?? 0);
    const pct = Number(d.percent_complete ?? 0);
    return {
      time: row.captured_at,
      module: "thp",
      summary: `THP snapshot · ${completed}/${target} (${pct.toFixed(0)}%)`,
      severity: "info",
    };
  }
  if (row.module === "permits") {
    const total = Number(d.total_permits ?? 0);
    const critical = Number(d.critical ?? 0);
    const exposure = Number(d.total_exposure ?? 0);
    return {
      time: row.captured_at,
      module: "permits",
      summary: `${total} permits · ${critical} critical · £${exposure.toLocaleString()} exposure`,
      severity: critical > 0 ? "danger" : "info",
    };
  }
  if (row.module === "otdr") {
    const audited = Number(d.files_audited ?? 0);
    const failed = Number(d.files_failed ?? 0);
    return {
      time: row.captured_at,
      module: "otdr",
      summary: `OTDR snapshot · ${audited} audited · ${failed} failed`,
      severity: failed > 0 ? "warn" : "info",
    };
  }
  return null;
}