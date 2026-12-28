import type { StoreSchema } from "./store";
import type { CloudHistoryRow, SyncModule } from "./supabaseSync";
import { pushSnapshot } from "./supabaseSync";
import { markAuxLocalUpdate, pushAuxSnapshot, auxLocalKey } from "./auxSync";
import { getWorkspaceId } from "./settings";
import { loadWorkspaceConfig, WorkspaceConfig } from "./workspace";
import { loadTasks, TaskItem } from "./tasks";
import {
  loadWorkPackages,
  loadDailyProgress,
  WorkPackage,
  DailyProgress,
} from "./workPackages";
import { loadMapData, MapData } from "./mapData";

export interface BackupPayload {
  version: number;
  exported_at: string;
  workspace_id: string;
  note: string;
  snapshots: StoreSchema;
  history: CloudHistoryRow[];
  aux?: {
    tasks?: TaskItem[];
    workpackages?: WorkPackage[];
    dailyprogress?: DailyProgress[];
    workspace?: WorkspaceConfig;
    map?: MapData;
  };
}

export type BackupValidation =
  | { ok: true; payload: BackupPayload }
  | { ok: false; message: string };

const CORE_MODULES = ["thp", "otdr", "permits"] as const;

const AUX_MODULES = [
  "tasks",
  "workpackages",
  "dailyprogress",
  "workspace",
  "map",
] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: unknown): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function validateBackupPayload(
  input: unknown,
  expectedWorkspaceId: string
): BackupValidation {
  if (!isObject(input)) {
    return { ok: false, message: "The selected file is not a valid ALTNEX backup." };
  }

  if (input.version !== 3) {
    return {
      ok: false,
      message: "Unsupported backup version. ALTNEX currently supports version 3 backups.",
    };
  }

  if (
    typeof input.workspace_id !== "string" ||
    !input.workspace_id.trim()
  ) {
    return { ok: false, message: "The backup does not contain a workspace ID." };
  }

  if (input.workspace_id !== expectedWorkspaceId) {
    return {
      ok: false,
      message: `Workspace mismatch. This backup belongs to "${input.workspace_id}", but the current workspace is "${expectedWorkspaceId}". No data has been changed.`,
    };
  }

  if (!isValidDate(input.exported_at)) {
    return { ok: false, message: "The backup export date is missing or invalid." };
  }

  if (!isObject(input.snapshots)) {
    return { ok: false, message: "The backup snapshots section is missing or invalid." };
  }

  for (const module of CORE_MODULES) {
    const value = input.snapshots[module];
    if (value !== null && !isObject(value)) {
      return {
        ok: false,
        message: `The ${module.toUpperCase()} snapshot is malformed.`,
      };
    }
  }

  if (!Array.isArray(input.history)) {
    return { ok: false, message: "The backup history section is invalid." };
  }

  for (const row of input.history) {
    if (
      !isObject(row) ||
      typeof row.module !== "string" ||
      !isValidDate(row.captured_at) ||
      !("data" in row)
    ) {
      return { ok: false, message: "The backup contains an invalid history record." };
    }

    const allowedModules: SyncModule[] = [
      "thp",
      "otdr",
      "permits",
      "workpackages",
      "dailyprogress",
      "tasks",
      "workspace",
      "mapdata",
    ];

    if (!allowedModules.includes(row.module as SyncModule)) {
      return { ok: false, message: "The backup contains an unknown history module." };
    }
  }

  if (!isObject(input.aux)) {
    return { ok: false, message: "The backup auxiliary data section is missing or invalid." };
  }

  for (const module of AUX_MODULES) {
    const value = input.aux[module];

    if (module === "workspace") {
      if (!isObject(value)) {
        return { ok: false, message: "The workspace configuration is missing or invalid." };
      }
    } else if (module === "map") {
      if (
        !isObject(value) ||
        !Array.isArray(value.layers) ||
        !Array.isArray(value.points) ||
        !Array.isArray(value.lines) ||
        !Array.isArray(value.polygons)
      ) {
        return { ok: false, message: "The map data is missing or invalid." };
      }
    } else if (!Array.isArray(value)) {
      return {
        ok: false,
        message: `The ${module} data is missing or invalid.`,
      };
    }
  }

  return { ok: true, payload: input as unknown as BackupPayload };
}

export function buildBackup(
  store: StoreSchema,
  history: CloudHistoryRow[]
): BackupPayload {
  let workspaceId = "";

  try {
    workspaceId = getWorkspaceId();
  } catch {}

  let aux: BackupPayload["aux"] = undefined;

  if (typeof window !== "undefined") {
    aux = {
      tasks: loadTasks(),
      workpackages: loadWorkPackages(),
      dailyprogress: loadDailyProgress(),
      workspace: loadWorkspaceConfig(),
      map: loadMapData(),
    };
  }

  return {
    version: 3,
    exported_at: new Date().toISOString(),
    workspace_id: workspaceId,
    note: "Secrets (Supabase anon key, Street Manager keys, LLM keys) are not included. Re-enter them from Settings after restoring.",
    snapshots: store,
    history,
    aux,
  };
}

export interface BackupRestoreResult {
  ok: boolean;
  message: string;
  cloudOk: boolean;
}

export async function restoreBackup(
  payload: BackupPayload
): Promise<BackupRestoreResult> {
  if (typeof window === "undefined") {
    return { ok: false, message: "Restore is only available in a browser.", cloudOk: false };
  }

  const workspaceId = getWorkspaceId();

  if (payload.workspace_id !== workspaceId) {
    return {
      ok: false,
      message: "Workspace mismatch. No data has been changed.",
      cloudOk: false,
    };
  }

  if (!payload.aux) {
    return {
      ok: false,
      message: "The backup auxiliary data is missing. No data has been changed.",
      cloudOk: false,
    };
  }

  const entries: Array<[string, string]> = [
    [`altnex.${workspaceId}.thp.v1`, JSON.stringify(payload.snapshots.thp) ?? "null"],
    [`altnex.${workspaceId}.otdr.v1`, JSON.stringify(payload.snapshots.otdr) ?? "null"],
    [`altnex.${workspaceId}.permits.v1`, JSON.stringify(payload.snapshots.permits) ?? "null"],
    [auxLocalKey("tasks"), JSON.stringify(payload.aux.tasks) ?? "null"],
    [auxLocalKey("workpackages"), JSON.stringify(payload.aux.workpackages) ?? "null"],
    [auxLocalKey("dailyprogress"), JSON.stringify(payload.aux.dailyprogress) ?? "null"],
    [auxLocalKey("workspace"), JSON.stringify(payload.aux.workspace) ?? "null"],
    [auxLocalKey("mapdata"), JSON.stringify(payload.aux.map) ?? "null"],
  ];

  const previous = new Map<string, string | null>();

  try {
    for (const [key] of entries) {
      previous.set(key, localStorage.getItem(key));
    }

    for (const [key, value] of entries) {
      localStorage.setItem(key, value);
    }
  } catch (error) {
    for (const [key, oldValue] of previous.entries()) {
      try {
        if (oldValue === null) localStorage.removeItem(key);
        else localStorage.setItem(key, oldValue);
      } catch {}
    }

    return {
      ok: false,
      message: `Local restore failed and previous data was reinstated: ${(error as Error).message}`,
      cloudOk: false,
    };
  }

  for (const module of AUX_MODULES) {
    markAuxLocalUpdate(module === "map" ? "mapdata" : module);
  }

  window.dispatchEvent(new Event("storage"));

  const cloudResults = await Promise.all([
    pushSnapshot("thp", payload.snapshots.thp),
    pushSnapshot("otdr", payload.snapshots.otdr),
    pushSnapshot("permits", payload.snapshots.permits),
    pushAuxSnapshot("tasks", payload.aux.tasks),
    pushAuxSnapshot("workpackages", payload.aux.workpackages),
    pushAuxSnapshot("dailyprogress", payload.aux.dailyprogress),
    pushAuxSnapshot("workspace", payload.aux.workspace),
    pushAuxSnapshot("mapdata", payload.aux.map),
  ]);

  const cloudOk = cloudResults.every(Boolean);

  return {
    ok: true,
    cloudOk,
    message: cloudOk
      ? "Local data restored and all eight data groups synchronised to the cloud. Existing cloud history was left unchanged."
      : "Local data restored successfully. One or more cloud updates did not complete; check Cloud Sync in Settings. Existing cloud history was left unchanged.",
  };
}

export function downloadBackup(
  store: StoreSchema,
  history: CloudHistoryRow[]
) {
  const payload = buildBackup(store, history);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `altnex-backup-${new Date().toISOString().split("T")[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}