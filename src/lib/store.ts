import type { A55Report } from "@/types";
import type { A55bItemUpdate } from "./streetManager";
import { mergeA55bItemUpdate } from "./streetManager";
import { pushSnapshot, fetchSnapshots, pushSnapshotHistory } from "./supabaseSync";
import { syncAuxFromSupabase } from "./auxSync";
import { getWorkspaceId } from "./settings";

const HISTORY_LAST_KEY = "altnex._history_last_v1";
const HISTORY_COOLDOWN_MS = 5 * 60 * 1000;
let historyTimer: ReturnType<typeof setTimeout> | null = null;
let pendingHistory: { module: "thp" | "otdr" | "permits"; data: unknown } | null = null;

const MIGRATION_FLAG = "altnex._migrated_v2";
const LEGACY = {
  thp: "altnex.thp.v1",
  otdr: "altnex.otdr.v1",
  permits: "altnex.permits.v1",
} as const;

function key(module: "thp" | "otdr" | "permits"): string {
  return `altnex.${getWorkspaceId()}.${module}.v1`;
}

function migrateLegacyOnce() {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(MIGRATION_FLAG) === "1") return;
  const ws = getWorkspaceId();
  for (const m of ["thp", "otdr", "permits"] as const) {
    const legacyValue = localStorage.getItem(LEGACY[m]);
    const newKey = `altnex.${ws}.${m}.v1`;
    if (legacyValue && !localStorage.getItem(newKey)) {
      localStorage.setItem(newKey, legacyValue);
    }
    localStorage.removeItem(LEGACY[m]);
  }
  localStorage.setItem(MIGRATION_FLAG, "1");
}

if (typeof window !== "undefined") {
  migrateLegacyOnce();
}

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
  total_spend_gbp?: number;
  premises?: Array<{ id: string; lat: number; lon: number; street: string; polygon: string }>;
  email_extras?: {
    due_by_cop?: Array<{ label: string; count: number }>;
    civils_activities?: string[];
    civils_notes?: string;
  };
  last_updated: string;
}

export interface OtdrSnapshot {
  files_audited: number;
  files_passed: number;
  files_failed: number;
  failures: Array<{ file: string; event_number: number; reason: string }>;
  total_length_m?: number;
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
      s74_count?: number;
      s74_final_gbp?: number;
      s74_draft_gbp?: number;
      fpn_count?: number;
      fpn_open_count?: number;
      nc_count?: number;
      a55_reports?: A55Report[];
      last_updated: string;
    }

export interface StoreSchema {
  thp: ThpSnapshot | null;
  otdr: OtdrSnapshot | null;
  permits: PermitsSnapshot | null;
}

function historyFingerprint(module: "thp" | "otdr" | "permits", data: unknown): string {
  const d = data as Record<string, unknown> | null;
  if (!d) return "";
  if (module === "thp") return `${d.completed_thp ?? ""}|${d.target_thp ?? ""}`;
  if (module === "permits") return `${d.total_permits ?? ""}|${d.critical ?? ""}|${d.high ?? ""}|${d.total_exposure ?? ""}`;
  if (module === "otdr") return `${d.files_audited ?? ""}|${d.files_passed ?? ""}|${d.files_failed ?? ""}`;
  return "";
}

export function recordSnapshotHistory(module: "thp" | "otdr" | "permits", data: unknown) {
  if (typeof window === "undefined") return;
  pendingHistory = { module, data };
  if (historyTimer) clearTimeout(historyTimer);
  historyTimer = setTimeout(() => {
    if (!pendingHistory) return;
    const { module: m, data: d } = pendingHistory;
    pendingHistory = null;
    try {
      const raw = localStorage.getItem(HISTORY_LAST_KEY);
      const state: Record<string, { fingerprint: string; ts: number }> = raw ? JSON.parse(raw) : {};
      const fp = historyFingerprint(m, d);
      const last = state[m];
      const now = Date.now();
      const changed = !last || last.fingerprint !== fp;
      const cooled = !last || now - last.ts > HISTORY_COOLDOWN_MS;
      if (!changed && !cooled) return;
      state[m] = { fingerprint: fp, ts: now };
      localStorage.setItem(HISTORY_LAST_KEY, JSON.stringify(state));
      void pushSnapshotHistory(m, d);
    } catch {}
  }, 1000);
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveThpSnapshot(s: ThpSnapshot, opts?: { cloud?: boolean }) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key("thp"), JSON.stringify(s));
    if (opts?.cloud !== false) void pushSnapshot("thp", s);
    recordSnapshotHistory("thp", s);
  } catch {}
}

export function saveOtdrSnapshot(s: OtdrSnapshot) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key("otdr"), JSON.stringify(s));
    void pushSnapshot("otdr", s);
    recordSnapshotHistory("otdr", s);
  } catch {}
}

export function savePermitsSnapshot(s: PermitsSnapshot) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key("permits"), JSON.stringify(s));
    void pushSnapshot("permits", s);
    recordSnapshotHistory("permits", s);
  } catch {}
}

export function loadStore(): StoreSchema {
  if (typeof window === "undefined") return { thp: null, otdr: null, permits: null };
  return {
    thp: safeParse<ThpSnapshot>(localStorage.getItem(key("thp"))),
    otdr: safeParse<OtdrSnapshot>(localStorage.getItem(key("otdr"))),
    permits: safeParse<PermitsSnapshot>(localStorage.getItem(key("permits"))),
  };
}

export function clearAllSnapshots() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(key("thp"));
  localStorage.removeItem(key("otdr"));
  localStorage.removeItem(key("permits"));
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

export async function syncStoreFromSupabase(): Promise<{ ok: boolean; message: string }> {
  if (typeof window === "undefined") return { ok: false, message: "Browser only" };
  try {
    const rows = await fetchSnapshots();
    if (rows === null) return { ok: false, message: "Cloud not configured or unreachable" };

    let pulled = 0;
    let pushed = 0;

    const CORE_MODULES: Array<"thp" | "otdr" | "permits"> = ["thp", "otdr", "permits"];
    for (const row of rows) {
      if (!CORE_MODULES.includes(row.module as "thp" | "otdr" | "permits")) continue;
      const coreModule = row.module as "thp" | "otdr" | "permits";
      const localKey = key(coreModule);
      const local = safeParse<any>(localStorage.getItem(localKey));
      const cloudTime = new Date(row.updated_at).getTime();
      const localTime = local?.last_updated ? new Date(local.last_updated).getTime() : 0;
    
      if (!local || cloudTime > localTime) {
        const cloudData = { ...(row.data as Record<string, unknown>), last_updated: row.updated_at };
        localStorage.setItem(localKey, JSON.stringify(cloudData));
        pulled++;
      } else if (local && localTime > cloudTime + 1000) {
        await pushSnapshot(coreModule, local);
        pushed++;
      }
    }

    const modules: Array<"thp" | "otdr" | "permits"> = ["thp", "otdr", "permits"];
    for (const m of modules) {
      if (rows.some((r) => r.module === m)) continue;
      const local = safeParse<any>(localStorage.getItem(key(m)));
      if (local) {
        await pushSnapshot(m, local);
        pushed++;
      }
    }

    const aux = await syncAuxFromSupabase(rows);
    const auxMsg =
      aux.pulled || aux.pushed
        ? ` · aux ${aux.pulled} pulled, ${aux.pushed} pushed`
        : "";
    return { ok: true, message: `Cloud sync: ${pulled} pulled, ${pushed} pushed${auxMsg}` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export function updateA55bItem(
  reportId: string,
  itemId: string,
  updates: A55bItemUpdate
): { ok: boolean; message: string } {
  if (typeof window === "undefined") return { ok: false, message: "Browser only" };
  const permits = loadStore().permits;
  if (!permits) return { ok: false, message: "No permits snapshot" };
  if (!permits.a55_reports || permits.a55_reports.length === 0) {
    return { ok: false, message: "No A55 reports" };
  }

  const merged = mergeA55bItemUpdate(permits.a55_reports, reportId, itemId, updates);
  if (!merged.found) return { ok: false, message: "Report or item not found" };

  savePermitsSnapshot({
    ...permits,
    a55_reports: merged.updated,
    last_updated: new Date().toISOString(),
  });
  return { ok: true, message: "Updated" };
}