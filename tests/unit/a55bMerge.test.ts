import { describe, it, expect } from "vitest";
import {
  mergeA55bItemUpdate,
  setA55bBlockageType,
  emptyA55Report,
  evaluateA55bVerdict,
} from "@/lib/streetManager";
import type { A55Report } from "@/types";

function sample(): A55Report {
  const r = emptyA55Report();
  r.id = "a55-1";
  r.reference = "A55-TEST-01";
  return setA55bBlockageType(r, "duct");
}

describe("mergeA55bItemUpdate", () => {
  it("updates only the target item", () => {
    const reports = [sample()];
    const res = mergeA55bItemUpdate(reports, "a55-1", "duct_closed_chamber", {
      status: "Pass",
    });
    expect(res.found).toBe(true);
    const report = res.updated[0];
    const target = report.a55b_evidence?.items.find((i) => i.id === "duct_closed_chamber");
    const other = report.a55b_evidence?.items.find((i) => i.id === "duct_x_spray");
    expect(target?.status).toBe("Pass");
    expect(other?.status).toBe("Not started");
  });

  it("attaches photo metadata without altering status", () => {
    const reports = [sample()];
    const res = mergeA55bItemUpdate(reports, "a55-1", "duct_x_spray", {
      evidence_ref: "spray_x.jpg",
      evidence_timestamp: "2026-12-26T10:00:00.000Z",
      latitude: 52.1234,
      longitude: -0.1234,
    });
    const target = res.updated[0].a55b_evidence?.items.find((i) => i.id === "duct_x_spray");
    expect(target?.evidence_ref).toBe("spray_x.jpg");
    expect(target?.latitude).toBe(52.1234);
    expect(target?.status).toBe("Not started");
  });

  it("clears photo metadata while preserving status", () => {
    const reports = [sample()];
    // First set a photo + status
    let res = mergeA55bItemUpdate(reports, "a55-1", "duct_x_spray", {
      status: "Pass",
      evidence_ref: "spray_x.jpg",
      evidence_timestamp: "2026-12-26T10:00:00.000Z",
      latitude: 52.1234,
      longitude: -0.1234,
    });
    // Now clear the photo
    res = mergeA55bItemUpdate(res.updated, "a55-1", "duct_x_spray", {
      evidence_ref: undefined,
      evidence_timestamp: undefined,
      latitude: undefined,
      longitude: undefined,
    });
    const target = res.updated[0].a55b_evidence?.items.find((i) => i.id === "duct_x_spray");
    expect(target?.evidence_ref).toBeUndefined();
    expect(target?.latitude).toBeUndefined();
    expect(target?.status).toBe("Pass");
  });

  it("returns found=false when report id unknown", () => {
    const res = mergeA55bItemUpdate([sample()], "a55-unknown", "duct_x_spray", {
      status: "Pass",
    });
    expect(res.found).toBe(false);
  });

  it("returns found=false when item id unknown", () => {
    const res = mergeA55bItemUpdate([sample()], "a55-1", "unknown_item", {
      status: "Pass",
    });
    expect(res.found).toBe(false);
  });

  it("does not touch other reports", () => {
    const r1 = sample();
    r1.id = "a55-1";
    const r2 = sample();
    r2.id = "a55-2";
    r2.reference = "A55-TEST-02";
    const res = mergeA55bItemUpdate([r1, r2], "a55-1", "duct_x_spray", {
      status: "Pass",
    });
    expect(res.updated.length).toBe(2);
    expect(res.updated.find((r) => r.id === "a55-2")?.a55b_evidence?.items.find((i) => i.id === "duct_x_spray")?.status).toBe("Not started");
  });

  it("full pass updates verdict to PASS when all mandatory are Pass", () => {
    let reports = [sample()];
    const mandatoryIds = [
      "duct_closed_chamber",
      "duct_open_chamber_rod",
      "duct_x_spray",
      "duct_a55_sheet",
      "duct_rodded_both_ends",
      "duct_one_a55_per_section",
    ];
    for (const id of mandatoryIds) {
      reports = mergeA55bItemUpdate(reports, "a55-1", id, { status: "Pass" }).updated;
    }
    expect(evaluateA55bVerdict(reports[0])).toBe("PASS");
  });
});