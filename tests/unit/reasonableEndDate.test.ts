import { describe, it, expect } from "vitest";
import { parsePermitsCSV, evaluatePermit, permitsMissingEndDate, normalizePermitFromApi } from "@/lib/streetManager";
import { Permit } from "@/types";

const TODAY = new Date("2026-12-22T12:00:00Z");

describe("reasonable period end date (S74 trigger)", () => {
  it("parses Reasonable period end date column from permit CSV", () => {
    const csv = [
      "Permit Reference Number,USRN,Highway Authority,Street Name,Road Category,Traffic Management Type,Proposed Start Date,Proposed End Date,Reasonable Period End Date,Work Status",
      "TSR-1,8401426,Cambridgeshire,High Street,2,Signals,2026-12-10,2026-12-30,2026-12-20,In Progress",
    ].join("\n");
    const permits = parsePermitsCSV(csv);
    expect(permits).toHaveLength(1);
    expect(permits[0].proposed_end_date).toBe("2026-12-30");
    expect(permits[0].reasonable_period_end_date).toBe("2026-12-20");
  });

  it("uses reasonable_period_end_date over proposed_end_date for overrun", () => {
    const permit: Permit = {
      permit_reference: "TSR-1",
      usrn: "8401426",
      highway_authority: "Cambridgeshire",
      street_name: "High Street",
      road_category: 2,
      traffic_management_type: "Signals",
      proposed_start_date: "2026-12-10",
      proposed_end_date: "2026-12-30",
      reasonable_period_end_date: "2026-12-20",
      work_status: "In Progress",
    };
    const risk = evaluatePermit(permit, TODAY);
    expect(risk.risk_level).toBe("CRITICAL");
    expect(risk.days_remaining).toBe(-2);
    expect(risk.days_of_exposure).toBe(2);
    expect(risk.current_exposure).toBe(20000);
  });

  it("falls back to proposed_end_date when reasonable is absent", () => {
    const permit: Permit = {
      permit_reference: "TSR-2",
      usrn: "8401426",
      highway_authority: "Cambridgeshire",
      street_name: "High Street",
      road_category: 2,
      traffic_management_type: "Signals",
      proposed_start_date: "2026-12-10",
      proposed_end_date: "2026-12-20",
      work_status: "In Progress",
    };
    const risk = evaluatePermit(permit, TODAY);
    expect(risk.risk_level).toBe("CRITICAL");
    expect(risk.days_remaining).toBe(-2);
    expect(risk.current_exposure).toBe(20000);
  });

  it("permitsMissingEndDate ignores permits that only have a reasonable end date", () => {
    const base = {
      usrn: "8401426",
      highway_authority: "Cambridgeshire",
      road_category: 2 as const,
      traffic_management_type: "Signals",
      proposed_start_date: "2026-12-10",
      work_status: "In Progress",
    };
    const reasonableOnly: Permit = {
      ...base,
      permit_reference: "TSR-3",
      proposed_end_date: "",
      reasonable_period_end_date: "2026-12-20",
    };
    const missingBoth: Permit = {
      ...base,
      permit_reference: "TSR-4",
      proposed_end_date: "",
    };
    const missing = permitsMissingEndDate([reasonableOnly, missingBoth]);
    expect(missing.map((p) => p.permit_reference)).toEqual(["TSR-4"]);
  });

  it("normalizePermitFromApi passes through reasonable_period_end_date", () => {
    const permit = normalizePermitFromApi({
      permit_reference: "TSR-5",
      usrn: "8401426",
      highway_authority: "Cambridgeshire",
      street_name: "High Street",
      road_category: 2,
      traffic_management_type: "Signals",
      proposed_start_date: "2026-12-10",
      proposed_end_date: "2026-12-30",
      reasonable_period_end_date: "2026-12-20",
      work_status: "In Progress",
    });
    expect(permit.reasonable_period_end_date).toBe("2026-12-20");
  });
});