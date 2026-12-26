"use client";

import { getWorkspaceId } from "./settings";
import { markAuxLocalUpdate, pushAuxSnapshot } from "./auxSync";

export type TaskStatus = "Planned" | "On track" | "In progress" | "At risk" | "Complete";

export interface TaskItem {
  id: string;
  title: string;
  project: string;
  area: string;
  owner: string;
  due_date: string;
  status: TaskStatus;
  work_package?: string;
  created_at: string;
}

function tasksKey(): string {
  let ws = "main";
  try {
    ws = getWorkspaceId();
  } catch {}
  return `altnex.${ws}.tasks.v1`;
}

export function loadTasks(): TaskItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(tasksKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TaskItem[]) : [];
  } catch {
    return [];
  }
}

export function saveTasks(tasks: TaskItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(tasksKey(), JSON.stringify(tasks));
    markAuxLocalUpdate("tasks");
    void pushAuxSnapshot("tasks", tasks);
    window.dispatchEvent(new Event("storage"));
  } catch {}
}

export function newTaskId(): string {
  return `T-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const SAMPLE_TASKS: TaskItem[] = [
  {
    id: "T-sample-1",
    title: "Civils duct clearance Eltisley North",
    project: "Eltisley Project",
    area: "Eltisley",
    owner: "S. Little",
    due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    status: "On track",
    work_package: "WP-CIV-01",
    created_at: new Date().toISOString(),
  },
  {
    id: "T-sample-2",
    title: "Splice FAT-01 to FDN-02",
    project: "Eltisley Project",
    area: "Eltisley",
    owner: "M. Jones",
    due_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    status: "In progress",
    work_package: "WP-CAB-02",
    created_at: new Date().toISOString(),
  },
  {
    id: "T-sample-3",
    title: "OTDR test pass and AfP pack",
    project: "Eltisley Project",
    area: "Eltisley",
    owner: "A. Patel",
    due_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    status: "Planned",
    work_package: "WP-TST-03",
    created_at: new Date().toISOString(),
  },
];