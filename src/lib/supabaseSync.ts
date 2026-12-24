"use client";

import { getSupabaseConfig } from "./settings";

export type SyncModule =
  | "thp"
  | "otdr"
  | "permits"
  | "workpackages"
  | "dailyprogress"
  | "tasks"
  | "workspace"
  | "mapdata";

export interface CloudSnapshotRow {
  module: SyncModule;
  data: unknown;
  updated_at: string;
}

function baseHeaders(cfg: { anonKey: string; workspaceId: string }): Record<string, string> {
  return {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${cfg.anonKey}`,
    "X-Workspace-Id": cfg.workspaceId,
  };
}

export async function pushSnapshot(module: SyncModule, data: unknown): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/altnex_snapshots?on_conflict=workspace_id,module`,
      {
        method: "POST",
        headers: {
          ...baseHeaders(cfg),
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify([
          {
            workspace_id: cfg.workspaceId,
            module,
            data,
            updated_at: new Date().toISOString(),
          },
        ]),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchSnapshots(): Promise<CloudSnapshotRow[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/altnex_snapshots?workspace_id=eq.${encodeURIComponent(cfg.workspaceId)}&select=module,data,updated_at`,
      { headers: baseHeaders(cfg) }
    );
    if (!res.ok) return null;
    return (await res.json()) as CloudSnapshotRow[];
  } catch {
    return null;
  }
}

export async function testSupabaseConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, message: "Enter Supabase URL and anon key first." };
  try {
    const res = await fetch(`${cfg.url}/rest/v1/altnex_snapshots?select=module&limit=1`, {
      headers: baseHeaders(cfg),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, message: `HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true, message: "Connected to Supabase ✓" };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}


export interface CloudHistoryRow {
  module: SyncModule;
  data: unknown;
  captured_at: string;
}

export async function pushSnapshotHistory(module: SyncModule, data: unknown): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/altnex_snapshot_history`, {
      method: "POST",
      headers: {
        ...baseHeaders(cfg),
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify([
        {
          workspace_id: cfg.workspaceId,
          module,
          data,
        },
      ]),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchSnapshotHistory(
  days: number = 30,
  limit: number = 1000
): Promise<CloudHistoryRow[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const since = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
    const params = new URLSearchParams();
    params.set("workspace_id", `eq.${cfg.workspaceId}`);
    params.set("captured_at", `gte.${since}`);
    params.set("select", "module,data,captured_at");
    params.set("order", "captured_at.desc");
    params.set("limit", String(limit));
    const res = await fetch(`${cfg.url}/rest/v1/altnex_snapshot_history?${params.toString()}`, {
      headers: baseHeaders(cfg),
    });
    if (!res.ok) return null;
    return (await res.json()) as CloudHistoryRow[];
  } catch {
    return null;
  }
}