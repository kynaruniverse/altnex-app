import { describe, it, expect } from "vitest";
import {
  computePhotoVerdict,
  computePhotoReason,
  PHOTO_CHECKLIST_LABELS,
  EMPTY_PHOTO_CHECKLIST,
} from "@/lib/photoChecklist";
import { PhotoAuditResult } from "@/types";

const fullChecklist = {
  depth_rod: true,
  duct_sealed: true,
  asset_labels: true,
  surface_reinstatement: true,
};

const passing: PhotoAuditResult = {
  has_gps: true,
  gps_pass: true,
  gps_reason: null,
  checklist: fullChecklist,
  verdict: "PASS",
  reason: null,
};

describe("computePhotoVerdict", () => {
  it("PASS when GPS passes and all 4 checklist items ticked", () => {
    expect(computePhotoVerdict(passing)).toBe("PASS");
  });

  it("FAIL when GPS fails even if checklist all ticked", () => {
    expect(computePhotoVerdict({ ...passing, gps_pass: false, gps_reason: "x" })).toBe("FAIL");
  });

  it("FAIL when any single checklist item is false", () => {
    for (const k of Object.keys(fullChecklist) as Array<keyof typeof fullChecklist>) {
      const r: PhotoAuditResult = {
        ...passing,
        checklist: { ...fullChecklist, [k]: false },
      };
      expect(computePhotoVerdict(r)).toBe("FAIL");
    }
  });
});

describe("computePhotoReason", () => {
  it("null when PASS", () => {
    expect(computePhotoReason(passing)).toBeNull();
  });

  it("returns gps_reason verbatim when GPS fails", () => {
    const r: PhotoAuditResult = { ...passing, gps_pass: false, gps_reason: "No GPS data in EXIF" };
    expect(computePhotoReason(r)).toBe("No GPS data in EXIF");
  });

  it("lists each missing checklist item by label", () => {
    const r: PhotoAuditResult = {
      ...passing,
      checklist: { ...fullChecklist, duct_sealed: false, asset_labels: false },
    };
    const reason = computePhotoReason(r);
    expect(reason).toContain("Duct sealed");
    expect(reason).toContain("Asset labels visible");
    expect(reason).not.toContain("Depth rod");
  });
});

describe("EMPTY_PHOTO_CHECKLIST", () => {
  it("starts with all 4 items false", () => {
    expect(Object.values(EMPTY_PHOTO_CHECKLIST).every((v) => v === false)).toBe(true);
  });
});

describe("PHOTO_CHECKLIST_LABELS", () => {
  it("covers the same 4 keys as the checklist object", () => {
    expect(Object.keys(PHOTO_CHECKLIST_LABELS).sort()).toEqual(
      Object.keys(EMPTY_PHOTO_CHECKLIST).sort()
    );
  });
});