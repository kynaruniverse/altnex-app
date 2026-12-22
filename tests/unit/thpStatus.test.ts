import { describe, it, expect } from "vitest";
import { isRFS, isThpPremise, countPlanned, samplePremises } from "@/lib/geojsonParser";
import type { PremiseFeature } from "@/types";

function prem(status: string): PremiseFeature {
  return {
    premise_id: "P",
    postcode: "",
    street_name: "Test St",
    polygon_id: "A",
    status,
    completion_date: "",
  };
}

describe("THP status counting (Q18: AS BUILT + IN USE count, PLANNED is target)", () => {
  it("counts AS BUILT as THP", () => {
    expect(isRFS(prem("AS BUILT"))).toBe(true);
    expect(isThpPremise(prem("As Built"))).toBe(true);
    expect(isRFS(prem("as-built"))).toBe(true);
  });

  it("counts IN USE as THP", () => {
    expect(isRFS(prem("IN USE"))).toBe(true);
    expect(isRFS(prem("In Use"))).toBe(true);
  });

  it("counts Ready For Service and RFS as THP", () => {
    expect(isRFS(prem("Ready For Service"))).toBe(true);
    expect(isRFS(prem("RFS"))).toBe(true);
  });

  it("supports PREM_STATE numeric enums", () => {
    expect(isRFS(prem("334130"))).toBe(true); // AS BUILT
    expect(isRFS(prem("14601"))).toBe(true);  // IN USE
    expect(isRFS(prem("14621"))).toBe(false); // PLANNED
    expect(isRFS(prem("334150"))).toBe(false); // IN BUILD
  });

  it("does not count negative / planned statuses", () => {
    expect(isRFS(prem("Not Ready"))).toBe(false);
    expect(isRFS(prem("Pre-RFS"))).toBe(false);
    expect(isRFS(prem("Awaiting RFS"))).toBe(false);
    expect(isRFS(prem("Pending RFS"))).toBe(false);
    expect(isRFS(prem("Planned"))).toBe(false);
    expect(isRFS(prem("Ready for survey"))).toBe(false);
    expect(isRFS(prem(""))).toBe(false);
  });

  it("samplePremises counts 3 THP (AS BUILT, IN USE, Ready For Service)", () => {
    const s = samplePremises();
    expect(s).toHaveLength(3);
    expect(s.filter(isRFS)).toHaveLength(3);
    expect(countPlanned(s)).toBe(0);
  });
});