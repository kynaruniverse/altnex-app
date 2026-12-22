import type { StoreSchema } from "./store";
import type { CloudHistoryRow } from "./supabaseSync";
import { getWorkspaceId } from "./settings";
import { loadWorkspaceConfig, WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from "./workspace";
import { loadTasks, TaskItem } from "./tasks";

export interface BackupPayload {
  version: number;
  exported_at: string;
  workspace_id: string;
  note: string;
  snapshots: StoreSchema;
  history: CloudHistoryRow[];
  workspace_config?: WorkspaceConfig;
  tasks?: TaskItem[];
}

export function buildBackup(store: StoreSchema, history: CloudHistoryRow[]): BackupPayload {
  let workspaceId = "";
  try {
    workspaceId = getWorkspaceId();
  } catch {}
  let workspaceConfig = DEFAULT_WORKSPACE_CONFIG;
  let tasks: TaskItem[] = [];
  if (typeof window !== "undefined") {
    workspaceConfig = loadWorkspaceConfig();
    tasks = loadTasks();
  }
  return {
    version: 2,
    exported_at: new Date().toISOString(),
    workspace_id: workspaceId,
    note: "Secrets (Supabase anon key, Street Manager keys, LLM keys) are not included. Re-enter them from Settings after restoring.",
    snapshots: store,
    history,
    workspace_config: workspaceConfig,
    tasks,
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