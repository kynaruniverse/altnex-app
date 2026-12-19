import { PhotoAuditResult, PhotoChecklist } from "@/types";

export const PHOTO_CHECKLIST_LABELS: Record<keyof PhotoChecklist, string> = {
  depth_rod: "Depth rod visible",
  duct_sealed: "Duct sealed",
  asset_labels: "Asset labels visible",
  surface_reinstatement: "Surface reinstatement complete",
};

export const EMPTY_PHOTO_CHECKLIST: PhotoChecklist = {
  depth_rod: false,
  duct_sealed: false,
  asset_labels: false,
  surface_reinstatement: false,
};

export function computePhotoVerdict(r: PhotoAuditResult): "PASS" | "FAIL" {
  if (!r.gps_pass) return "FAIL";
  const c = r.checklist;
  if (!c.depth_rod || !c.duct_sealed || !c.asset_labels || !c.surface_reinstatement) return "FAIL";
  return "PASS";
}

export function computePhotoReason(r: PhotoAuditResult): string | null {
  if (!r.gps_pass) return r.gps_reason;
  const missing = (Object.keys(PHOTO_CHECKLIST_LABELS) as Array<keyof PhotoChecklist>)
    .filter((k) => !r.checklist[k])
    .map((k) => PHOTO_CHECKLIST_LABELS[k]);
  if (missing.length === 0) return null;
  return `Missing evidence: ${missing.join(", ")}`;
}