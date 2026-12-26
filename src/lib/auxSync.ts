"use client";

import {
  fetchSnapshots,
  pushSnapshot,
  type CloudSnapshotRow,
  type SyncModule,
} from "./supabaseSync";
import { getWorkspaceId } from "./settings";

export type AuxModule =
  | "workpackages"
  | "dailyprogress"
  | "tasks"
  | "workspace"
  | "mapdata";

const AUX_MODULES: AuxModule[] = [
  "workpackages",
  "dailyprogress",
  "tasks",
  "workspace",
  "mapdata",
];

function ws(): string {
  try {
    return getWorkspaceId();
  } catch {
    return "main";
  }
}

export function auxLocalKey(module: AuxModule): string {
  const id = ws();
  if (module === "workpackages") return `altnex.${id}.workpackages.v1`;
  if (module === "dailyprogress") return `altnex.${id}.dailyprogress.v1`;
  if (module === "tasks") return `altnex.${id}.tasks.v1`;
  if (module === "workspace") return `altnex.${id}.workspace.v1`;
  return `altnex.${id}.map.v1`;
}

function metaKey(): string {
  return `altnex.${ws()}.aux_meta.v1`;
}

interface AuxMeta {
  [k: string]: string;
}

function readMeta(): AuxMeta {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(metaKey());
    return raw ? (JSON.parse(raw) as AuxMeta) : {};
  } catch {
    return {};
  }
}

function writeMeta(meta: AuxMeta) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(metaKey(), JSON.stringify(meta));
  } catch {}
}

export function markAuxLocalUpdate(module: AuxModule) {
  if (typeof window === "undefined") return;
  try {
    const m = readMeta();
    m[module] = new Date().toISOString();
    writeMeta(m);
  } catch {}
}

export async function pushAuxSnapshot(
  module: AuxModule,
  data: unknown
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (module === "mapdata") {
    try {
      if (JSON.stringify(data).length > 500_000) return false;
    } catch {
      return false;
    }
  }
  return pushSnapshot(module as SyncModule, data);
}

export interface AuxSyncResult {
  ok: boolean;
  pulled: number;
  pushed: number;
  message: string;
}

export async function syncAuxFromSupabase(
  providedRows?: CloudSnapshotRow[] | null
): Promise<AuxSyncResult> {
  if (typeof window === "undefined") {
    return { ok: false, pulled: 0, pushed: 0, message: "Browser only" };
  }
  try {
    const rows = providedRows !== undefined ? providedRows : await fetchSnapshots();
    if (rows === null) {
      return { ok: false, pulled: 0, pushed: 0, message: "Cloud not configured" };
    }

    const auxRows = rows.filter((r) =>
      AUX_MODULES.includes(r.module as AuxModule)
    );
    const meta = readMeta();
    let pulled = 0;
    let pushed = 0;
    const seen = new Set<AuxModule>();
    const touched = new Set<AuxModule>();

    for (const row of auxRows) {
      const module = row.module as AuxModule;
      seen.add(module);
      const localKey = auxLocalKey(module);
      const localRaw = localStorage.getItem(localKey);
      const cloudTime = new Date(row.updated_at).getTime();
      const metaTime = meta[module] ? new Date(meta[module]).getTime() : 0;
    
      if (!localRaw || cloudTime > metaTime + 1000) {
        try {
          localStorage.setItem(localKey, JSON.stringify(row.data));
          meta[module] = row.updated_at;
          pulled++;
          touched.add(module);
        } catch {}
      } else if (metaTime > cloudTime + 1000) {
        try {
          const localData = JSON.parse(localRaw);
          await pushAuxSnapshot(module, localData);
          meta[module] = new Date().toISOString();
          pushed++;
          touched.add(module);
        } catch {}
      }
    }

    for (const m of AUX_MODULES) {
      if (seen.has(m)) continue;
      const localRaw = localStorage.getItem(auxLocalKey(m));
      if (!localRaw) continue;
      try {
        await pushAuxSnapshot(m, JSON.parse(localRaw));
        meta[m] = new Date().toISOString();
        pushed++;
        touched.add(m);
      } catch {}
    }

    writeMeta(meta);
    if (touched.size > 0) {
      for (const m of touched) {
        try {
          window.dispatchEvent(new StorageEvent("storage", { key: auxLocalKey(m) }));
        } catch {
          window.dispatchEvent(new Event("storage"));
        }
      }
    }

    return {
      ok: true,
      pulled,
      pushed,
      message: `Aux sync: ${pulled} pulled, ${pushed} pushed`,
    };
  } catch (e) {
    return { ok: false, pulled: 0, pushed: 0, message: (e as Error).message };
  }
}