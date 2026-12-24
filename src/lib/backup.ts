import type { StoreSchema } from "./store";
import type { CloudHistoryRow } from "./supabaseSync";
import { getWorkspaceId } from "./settings";
import { loadWorkspaceConfig, WorkspaceConfig } from "./workspace";
import { loadTasks, TaskItem } from "./tasks";
import { loadWorkPackages, loadDailyProgress, WorkPackage, DailyProgress } from "./workPackages";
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

export function buildBackup(store: StoreSchema, history: CloudHistoryRow[]): BackupPayload {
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

export function downloadBackup(store: StoreSchema, history: CloudHistoryRow[]) {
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