import { describe, it, expect } from "vitest";
import {
  emptyA55Report,
  cloneA55Report,
  validateA55Report,
  summariseA55Reports,
  SAMPLE_A55_REPORTS,
} from "@/lib/streetManager";
import type { A55Report } from "@/types";

describe("A55 report helpers", () => {
  it("emptyA55Report defaults are valid", () => {
    const r = emptyA55Report();
    expect(r.status).toBe("Draft");
    expect(r.work_required.blockage).toBe(true);
    expect(r.rodded_both_ways).toBe(false);
    expect(r.lengths.l1.soft_m).toBe(0);
    expect(r.id.startsWith("a55-")).toBe(true);
  });

  it("cloneA55Report deep copies work_required and lengths", () => {
    const r = emptyA55Report();
    r.work_required.desilt = true;
    r.lengths.l1.footway_m = 42;
    const c = cloneA55Report(r);
    c.work_required.desilt = false;
    c.lengths.l1.footway_m = 99;
    expect(r.work_required.desilt).toBe(true);
    expect(r.lengths.l1.footway_m).toBe(42);
  });

  it("validateA55Report flags missing mandatory fields", () => {
    const r = emptyA55Report();
    const res = validateA55Report(r);
    expect(res.ok).toBe(false);
    expect(res.missing).toEqual(
      expect.arrayContaining(["Reference", "Engineer", "Rodded from both ways", "Blockage ref or O/S grid ref"])
    );
  });

  it("validateA55Report passes when mandatory fields present", () => {
    const r = emptyA55Report();
    r.reference = "A55-CB1-9001";
    r.engineer = "Test Engineer";
    r.blockage_ref = "A55-CB1-9001";
    r.rodded_both_ways = true;
    const res = validateA55Report(r);
    expect(res.ok).toBe(true);
    expect(res.missing.length).toBe(0);
  });

  it("validateA55Report requires at least one work_required type", () => {
    const r = emptyA55Report();
    r.work_required.blockage = false;
    r.reference = "A55-X";
    r.engineer = "E";
    r.blockage_ref = "A55-X";
    r.rodded_both_ways = true;
    const res = validateA55Report(r);
    expect(res.ok).toBe(false);
    expect(res.missing).toContain("At least one work required");
  });

  it("summariseA55Reports counts statuses", () => {
    const list: A55Report[] = [
      { ...emptyA55Report(), status: "Draft" },
      { ...emptyA55Report(), status: "Draft" },
      { ...emptyA55Report(), status: "Submitted" },
      { ...emptyA55Report(), status: "Resolved" },
    ];
    const s = summariseA55Reports(list);
    expect(s).toEqual({ total: 4, draft: 2, submitted: 1, resolved: 1 });
  });

  it("SAMPLE_A55_REPORTS includes a Submitted report linked to A55-CB1-8401", () => {
    const found = SAMPLE_A55_REPORTS.find(
      (r) => r.status === "Submitted" && r.blockage_ref === "A55-CB1-8401"
    );
    expect(found).toBeTruthy();
  });
});