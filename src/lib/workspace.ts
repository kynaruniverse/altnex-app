"use client";

import { getWorkspaceId } from "./settings";
import { markAuxLocalUpdate, pushAuxSnapshot } from "./auxSync";

export interface OtdrThresholds {
  splice_max_db: number;
  connector_max_db: number;
  splitter_max_db: number;
  cable_loss_max_db_km: number;
  budget_max_db: number;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  crew: string;
}

export interface StageDates {
  plan?: string;
  design?: string;
  build?: string;
  test?: string;
  activate?: string;
}

export interface WorkspaceConfig {
  projectName: string;
  areaName: string;
  projectTargetThp: number;
  sectorTargetThp: number;
  otdrThresholds: OtdrThresholds;
  teams: TeamMember[];
  stages: StageDates;
  last_updated: string;
}

export const DEFAULT_OTDR_THRESHOLDS: OtdrThresholds = {
  splice_max_db: 0.30,
  connector_max_db: 0.50,
  splitter_max_db: 11.0,
  cable_loss_max_db_km: 0.25,
  budget_max_db: 23.0,
};

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  projectName: "Eltisley Project",
  areaName: "Eltisley",
  projectTargetThp: 700,
  sectorTargetThp: 191,
  otdrThresholds: { ...DEFAULT_OTDR_THRESHOLDS },
  teams: [],
  stages: {},
  last_updated: "",
};

function cfgKey(): string {
  let ws = "main";
  try {
    ws = getWorkspaceId();
  } catch {}
  return `altnex.${ws}.workspace.v1`;
}

export function loadWorkspaceConfig(): WorkspaceConfig {
  if (typeof window === "undefined") return DEFAULT_WORKSPACE_CONFIG;
  try {
    const raw = localStorage.getItem(cfgKey());
    if (!raw) return DEFAULT_WORKSPACE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WorkspaceConfig>;
    return {
      ...DEFAULT_WORKSPACE_CONFIG,
      ...parsed,
      otdrThresholds: {
        ...DEFAULT_OTDR_THRESHOLDS,
        ...(parsed.otdrThresholds ?? {}),
      },
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      stages: parsed.stages ?? {},
    };
  } catch {
    return DEFAULT_WORKSPACE_CONFIG;
  }
}

export function saveWorkspaceConfig(cfg: WorkspaceConfig) {
  if (typeof window === "undefined") return;
  try {
    const next = { ...cfg, last_updated: new Date().toISOString() };
    localStorage.setItem(cfgKey(), JSON.stringify(next));
    markAuxLocalUpdate("workspace");
    void pushAuxSnapshot("workspace", next);
    window.dispatchEvent(new Event("storage"));
  } catch {}
}

export function resetWorkspaceConfig(): WorkspaceConfig {
  if (typeof window !== "undefined") {
    try {
      saveWorkspaceConfig(DEFAULT_WORKSPACE_CONFIG);
    } catch {}
  }
  return DEFAULT_WORKSPACE_CONFIG;
}