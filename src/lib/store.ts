"use client";

const KEYS = {
  thp: "altnex.thp.v1",
  otdr: "altnex.otdr.v1",
  permits: "altnex.permits.v1",
} as const;

export interface ThpSnapshot {
  completed_thp: number;
  target_thp: number;
  percent_complete: number;
  sprint_days: number;
  days_elapsed: number;
  days_remaining: number;
  pace_required: number;
  pace_actual: number;
  on_track: boolean;
  sprint_start: string;
  streets: Array<{ name: string; polygon: string; count: number }>;
  polygons: Array<{ name: string; count: number }>;
  last_updated: string;
}

export interface OtdrSnapshot {
  files_audited: number;
  files_passed: number;
  files_failed: number;
  failures: Array<{ file: string; event_number: number; reason: string }>;
  last_updated: string;
}

export interface PermitsSnapshot {
  total_permits: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  total_exposure: number;
  daily_burn: number;
  alerts: Array<{
    severity: string;
    category: string;
    title: string;
    message: string;
    related_ref: string;
  }>;
  blockages_overdue_a55b: number;
  blockages_due_soon_a55b: number;
  total_blockages: number;
  last_updated: string;
}

export interface StoreSchema {
  thp: ThpSnapshot | null;
  otdr: OtdrSnapshot | null;
  permits: PermitsSnapshot | null;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveThpSnapshot(s: ThpSnapshot) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(KEYS.thp, JSON.stringify(s)); } catch {}
}

export function saveOtdrSnapshot(s: OtdrSnapshot) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(KEYS.otdr, JSON.stringify(s)); } catch {}
}

export function savePermitsSnapshot(s: PermitsSnapshot) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(KEYS.permits, JSON.stringify(s)); } catch {}
}

export function loadStore(): StoreSchema {
  if (typeof window === "undefined") return { thp: null, otdr: null, permits: null };
  return {
    thp: safeParse<ThpSnapshot>(localStorage.getItem(KEYS.thp)),
    otdr: safeParse<OtdrSnapshot>(localStorage.getItem(KEYS.otdr)),
    permits: safeParse<PermitsSnapshot>(localStorage.getItem(KEYS.permits)),
  };
}

export function clearAllSnapshots() {
  if (typeof window === "undefined") return;
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
}

export function staleness(iso: string): { hours: number; label: string; is_stale: boolean } {
  const ms = Date.now() - new Date(iso).getTime();
  const hours = ms / 3600000;
  const is_stale = hours > 24;
  let label: string;
  if (hours < 1) label = "just now";
  else if (hours < 24) label = `${Math.floor(hours)}h ago`;
  else label = `${Math.floor(hours / 24)}d ago`;
  return { hours, label, is_stale };
}