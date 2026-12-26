import { describe, it, expect } from "vitest";
import {
  A55B_CIRCET_DUCT_ITEMS,
  A55B_CIRCET_POLE_ITEMS,
  emptyA55Report,
  setA55bBlockageType,
  evaluateA55bVerdict,
  computeA55bDeadline,
  SAMPLE_A55_REPORTS,
} from "@/lib/streetManager";
import type { A55Report, A55Blockage } from "@/types";

describe("A55b Circet items", () => {
  it("duct items exist with mandatory flag set on key items", () => {
    expect(A55B_CIRCET_DUCT_ITEMS.length).toBe(7);
    expect(A55B_CIRCET_DUCT_ITEMS.find((c) => c.id === "duct_closed_chamber")?.mandatory).toBe(true);
    expect(A55B_CIRCET_DUCT_ITEMS.find((c) => c.id === "duct_double_blockage")?.mandatory).toBe(false);
    expect(A55B_CIRCET_DUCT_ITEMS.find((c) => c.id === "duct_rodded_both_ends")?.mandatory).toBe(true);
  });

  it("pole items exist with mandatory flag set on key items", () => {
    expect(A55B_CIRCET_POLE_ITEMS.length).toBe(7);
    expect(A55B_CIRCET_POLE_ITEMS.find((c) => c.id === "pole_full_dp")?.mandatory).toBe(true);
    expect(A55B_CIRCET_POLE_ITEMS.find((c) => c.id === "pole_dig_with_rod")?.mandatory).toBe(false);
    expect(A55B_CIRCET_POLE_ITEMS.find((c) => c.id === "pole_rodded_both_ends")?.mandatory).toBe(true);
  });
});

describe("setA55bBlockageType", () => {
  it("pre-populates duct items when choosing duct", () => {
    const r = emptyA55Report();
    const updated = setA55bBlockageType(r, "duct");
    expect(updated.blockage_type).toBe("duct");
    expect(updated.a55b_evidence?.items.length).toBe(A55B_CIRCET_DUCT_ITEMS.length);
    expect(updated.a55b_evidence?.items.every((i) => i.status === "Not started")).toBe(true);
  });

  it("pre-populates pole items when choosing pole", () => {
    const r = emptyA55Report();
    const updated = setA55bBlockageType(r, "pole");
    expect(updated.blockage_type).toBe("pole");
    expect(updated.a55b_evidence?.items.length).toBe(A55B_CIRCET_POLE_ITEMS.length);
  });

  it("preserves existing item states when changing type", () => {
    const r = emptyA55Report();
    r.a55b_evidence = {
      items: [{ id: "duct_closed_chamber", status: "Pass", evidence_ref: "chamber_closed_01.jpg" }],
    };
    const updated = setA55bBlockageType(r, "duct");
    expect(updated.a55b_evidence?.items.find((i) => i.id === "duct_closed_chamber")?.status).toBe("Pass");
    expect(updated.a55b_evidence?.items.find((i) => i.id === "duct_closed_chamber")?.evidence_ref).toBe("chamber_closed_01.jpg");
  });
});

describe("evaluateA55bVerdict", () => {
  it("returns N/A when no blockage type", () => {
    const r = emptyA55Report();
    expect(evaluateA55bVerdict(r)).toBe("N/A");
  });

  it("returns PENDING when items are Not started", () => {
    const r = setA55bBlockageType(emptyA55Report(), "duct");
    expect(evaluateA55bVerdict(r)).toBe("PENDING");
  });

  it("returns PASS when all mandatory items are Pass (optional ignored)", () => {
    const r = setA55bBlockageType(emptyA55Report(), "duct");
    r.a55b_evidence!.items = r.a55b_evidence!.items.map((i) => {
      const c = A55B_CIRCET_DUCT_ITEMS.find((x) => x.id === i.id);
      return { ...i, status: c?.mandatory ? "Pass" : "Not started" };
    });
    expect(evaluateA55bVerdict(r)).toBe("PASS");
  });

  it("returns FAIL when any item has Fail status", () => {
    const r = setA55bBlockageType(emptyA55Report(), "duct");
    r.a55b_evidence!.items = r.a55b_evidence!.items.map((i) => ({
      ...i,
      status: i.id === "duct_x_spray" ? "Fail" : "Pass",
    }));
    expect(evaluateA55bVerdict(r)).toBe("FAIL");
  });

  it("returns PENDING when one mandatory item is In progress", () => {
    const r = setA55bBlockageType(emptyA55Report(), "pole");
    r.a55b_evidence!.items = r.a55b_evidence!.items.map((i) => {
      const c = A55B_CIRCET_POLE_ITEMS.find((x) => x.id === i.id);
      if (c?.mandatory && i.id !== "pole_open_chamber_rod") return { ...i, status: "Pass" };
      return i;
    });
    expect(evaluateA55bVerdict(r)).toBe("PENDING");
  });
});

describe("computeA55bDeadline", () => {
  const sampleBlockages: A55Blockage[] = [
    {
      blockage_ref: "A55-TEST-1",
      eastings: 545000,
      northings: 258000,
      status: "REPAIRED",
      repair_completed_date: "2026-12-14",
    },
  ];

  it("returns N/A when report has no blockage_ref", () => {
    const r = emptyA55Report();
    const res = computeA55bDeadline(r, sampleBlockages, new Date("2026-12-16T12:00:00Z"));
    expect(res.status).toBe("N/A");
  });

  it("returns N/A when blockage has no repair date", () => {
    const r = emptyA55Report();
    r.blockage_ref = "A55-TEST-NONE";
    const res = computeA55bDeadline(r, sampleBlockages, new Date("2026-12-16T12:00:00Z"));
    expect(res.status).toBe("N/A");
  });

  it("computes NOT_DUE when deadline is far", () => {
    const r = emptyA55Report();
    r.blockage_ref = "A55-TEST-1";
    const res = computeA55bDeadline(r, sampleBlockages, new Date("2026-12-15T12:00:00Z"));
    expect(res.status).toBe("NOT_DUE");
    expect(res.deadline).toBe("2026-12-21");
    expect(res.working_days_to_deadline).toBeGreaterThan(2);
  });

  it("computes DUE_SOON when within 2 working days", () => {
    const r = emptyA55Report();
    r.blockage_ref = "A55-TEST-1";
    const res = computeA55bDeadline(r, sampleBlockages, new Date("2026-12-19T12:00:00Z"));
    expect(res.status).toBe("DUE_SOON");
  });

  it("computes OVERDUE when past deadline", () => {
    const r = emptyA55Report();
    r.blockage_ref = "A55-TEST-1";
    const res = computeA55bDeadline(r, sampleBlockages, new Date("2026-12-26T12:00:00Z"));
    expect(res.status).toBe("OVERDUE");
    expect(res.working_days_to_deadline).toBeLessThan(0);
  });
});

describe("SAMPLE_A55_REPORTS", () => {
  it("includes a Submitted report with PASS evidence", () => {
    const r = SAMPLE_A55_REPORTS.find((x) => x.status === "Submitted" && x.blockage_ref === "A55-CB1-8401");
    expect(r).toBeTruthy();
    expect(r!.blockage_type).toBe("duct");
    expect(evaluateA55bVerdict(r!)).toBe("PASS");
  });

  it("includes a Draft report with PENDING evidence", () => {
    const r = SAMPLE_A55_REPORTS.find((x) => x.status === "Draft" && x.blockage_ref === "A55-CB1-8402");
    expect(r).toBeTruthy();
    expect(evaluateA55bVerdict(r!)).toBe("PENDING");
  });
});