"use client";

import { getWorkspaceId } from "./settings";
import { markAuxLocalUpdate, pushAuxSnapshot } from "./auxSync";

export type WorkPackageStatus = "Planned" | "In progress" | "Blocked" | "Complete";
export type WorkPackageType = "Civils" | "Cabling" | "Splicing" | "Testing" | "Other";

export interface AlertRef {
  severity: string;
  related_ref: string;
  category?: string;
}

export interface WpAlertSummary {
  count: number;
  worst_severity: "CRITICAL" | "HIGH" | "MEDIUM" | null;
  permits: number;
  blockages: number;
}

export function summariseWpAlerts(wp: WorkPackage, alerts: AlertRef[]): WpAlertSummary {
  const permitSet = new Set(
    wp.linked_permit_refs.map((r) => r.trim().toUpperCase()).filter(Boolean)
  );
  const blockageSet = new Set(
    wp.linked_blockage_refs.map((r) => r.trim().toUpperCase()).filter(Boolean)
  );
  let permits = 0;
  let blockages = 0;
  let worst: "CRITICAL" | "HIGH" | "MEDIUM" | null = null;
  for (const a of alerts) {
    const ref = (a.related_ref || "").trim().toUpperCase();
    if (!ref) continue;
    let matched = false;
    if (permitSet.has(ref)) { permits++; matched = true; }
    if (blockageSet.has(ref)) { blockages++; matched = true; }
    if (matched) {
      const s = a.severity.toUpperCase();
      if (s === "CRITICAL") worst = "CRITICAL";
      else if (s === "HIGH" && worst !== "CRITICAL") worst = "HIGH";
      else if (s === "MEDIUM" && !worst) worst = "MEDIUM";
    }
  }
  return { count: permits + blockages, worst_severity: worst, permits, blockages };
}

export interface WorkPackage {
  id: string;
  reference: string;
  title: string;
  project: string;
  area: string;
  type: WorkPackageType;
  contractor: string;
  crew: string;
  status: WorkPackageStatus;
  planned_thp: number;
  start_date: string;
  target_date: string;
  linked_permit_refs: string[];
  linked_blockage_refs: string[];
  notes: string;
  created_at: string;
}

export interface FieldChecklist {
  work_complete: boolean;
  photo_evidence: boolean;
  area_safe: boolean;
  labels_visible: boolean;
}

export interface FieldEvidence {
  id: string;
  kind: "photo" | "sor";
  file_name: string;
  latitude?: number;
  longitude?: number;
  nearest_premise?: string;
  nearest_distance_m?: number;
  timestamp?: string;
  checklist?: FieldChecklist;
}

export interface DailyProgress {
  id: string;
  date: string;
  work_package_id: string;
  crew: string;
  premises_completed: number;
  civils_notes: string;
  evidence?: FieldEvidence[];
  created_at: string;
}

function wpKey(): string {
  let ws = "main";
  try {
    ws = getWorkspaceId();
  } catch {}
  return `altnex.${ws}.workpackages.v1`;
}

function dpKey(): string {
  let ws = "main";
  try {
    ws = getWorkspaceId();
  } catch {}
  return `altnex.${ws}.dailyprogress.v1`;
}

export function localDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function isWithin24h(dateStr: string): boolean {
  const now = new Date();
  const today = localDateStr(now);
  const yesterday = localDateStr(new Date(now.getTime() - 24 * 3600 * 1000));
  return dateStr === today || dateStr === yesterday;
}

export function loadWorkPackages(): WorkPackage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(wpKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WorkPackage[]) : [];
  } catch {
    return [];
  }
}

export function saveWorkPackages(wps: WorkPackage[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(wpKey(), JSON.stringify(wps));
    markAuxLocalUpdate("workpackages");
    void pushAuxSnapshot("workpackages", wps);
    window.dispatchEvent(new Event("storage"));
  } catch {}
}

export function loadDailyProgress(): DailyProgress[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(dpKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyProgress[]) : [];
  } catch {
    return [];
  }
}

export function saveDailyProgress(dp: DailyProgress[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(dpKey(), JSON.stringify(dp));
    markAuxLocalUpdate("dailyprogress");
    void pushAuxSnapshot("dailyprogress", dp);
    window.dispatchEvent(new Event("storage"));
  } catch {}
}

export function newWorkPackageId(): string {
  return `WP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function newDailyProgressId(): string {
  return `DP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function newEvidenceId(): string {
  return `EV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function crewNamesFromWorkPackages(wps: WorkPackage[]): string[] {
  const set = new Set<string>();
  for (const w of wps) {
    const c = (w.crew || "").trim();
    if (c) set.add(c);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function openWorkPackagesForCrew(wps: WorkPackage[], crew: string): WorkPackage[] {
  const open = wps.filter((w) => w.status !== "Complete");
  const c = crew.trim().toLowerCase();
  if (!c) return open;
  return open.filter((w) => {
    const wc = (w.crew || "").trim().toLowerCase();
    return !wc || wc === c;
  });
}

export function evidenceSummary(evidence?: FieldEvidence[]): { photos: number; sor: number } {
  const list = evidence ?? [];
  return {
    photos: list.filter((e) => e.kind === "photo").length,
    sor: list.filter((e) => e.kind === "sor").length,
  };
}

export interface Progress24hSummary {
  premises: number;
  entries: number;
  activeWps: number;
  blockedWps: number;
  totalOpenWps: number;
  plannedOpenThp: number;
}

export function summariseProgress24h(dp: DailyProgress[], wps: WorkPackage[]): Progress24hSummary {
  const recent = dp.filter((d) => isWithin24h(d.date));
  const premises = recent.reduce((s, d) => s + (d.premises_completed || 0), 0);
  const open = wps.filter((w) => w.status !== "Complete");
  const activeWps = wps.filter((w) => w.status === "In progress").length;
  const blockedWps = wps.filter((w) => w.status === "Blocked").length;
  const plannedOpenThp = open.reduce((s, w) => s + (w.planned_thp || 0), 0);
  return {
    premises,
    entries: recent.length,
    activeWps,
    blockedWps,
    totalOpenWps: open.length,
    plannedOpenThp,
  };
}

export const SAMPLE_WORK_PACKAGES: WorkPackage[] = [
  {
    id: "wp-sample-1",
    reference: "WP-CIV-01",
    title: "Civils duct clearance Eltisley North",
    project: "Eltisley Project",
    area: "Eltisley",
    type: "Civils",
    contractor: "JWNS Civils",
    crew: "Crew A",
    status: "In progress",
    planned_thp: 24,
    start_date: new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10),
    target_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    linked_permit_refs: ["TSR-2026-001"],
    linked_blockage_refs: ["A55-CB1-8401"],
    notes: "Duct clear and rod; waiting on chamber build",
    created_at: new Date().toISOString(),
  },
  {
    id: "wp-sample-2",
    reference: "WP-CAB-02",
    title: "Splice FAT-01 to FDN-02",
    project: "Eltisley Project",
    area: "Eltisley",
    type: "Splicing",
    contractor: "Cabling Team",
    crew: "Crew B",
    status: "In progress",
    planned_thp: 18,
    start_date: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10),
    target_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    linked_permit_refs: [],
    linked_blockage_refs: [],
    notes: "",
    created_at: new Date().toISOString(),
  },
  {
    id: "wp-sample-3",
    reference: "WP-BLK-03",
    title: "Blockage repair A55-CB1-8402",
    project: "Eltisley Project",
    area: "Eltisley",
    type: "Civils",
    contractor: "JWNS Civils",
    crew: "Crew A",
    status: "Blocked",
    planned_thp: 6,
    start_date: new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10),
    target_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    linked_permit_refs: ["TSR-2026-002"],
    linked_blockage_refs: ["A55-CB1-8402"],
    notes: "Waiting DNO clearance on Mill Road",
    created_at: new Date().toISOString(),
  },
  {
    id: "wp-sample-4",
    reference: "WP-TST-04",
    title: "OTDR test pass and AfP pack",
    project: "Eltisley Project",
    area: "Eltisley",
    type: "Testing",
    contractor: "In-house QA",
    crew: "Crew C",
    status: "Planned",
    planned_thp: 18,
    start_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    target_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    linked_permit_refs: [],
    linked_blockage_refs: [],
    notes: "",
    created_at: new Date().toISOString(),
  },
];

export const SAMPLE_DAILY_PROGRESS: DailyProgress[] = [
  {
    id: "dp-sample-1",
    date: localDateStr(new Date(Date.now() - 24 * 3600 * 1000)),
    work_package_id: "wp-sample-1",
    crew: "Crew A",
    premises_completed: 6,
    civils_notes: "Duct cleared section 3, 120m rodded",
    created_at: new Date().toISOString(),
  },
  {
    id: "dp-sample-2",
    date: localDateStr(new Date()),
    work_package_id: "wp-sample-2",
    crew: "Crew B",
    premises_completed: 4,
    civils_notes: "Spliced FAT-01 to FDN-02, 24 fibres",
    created_at: new Date().toISOString(),
  },
];