import { describe, it, expect } from "vitest";
import {
  evaluatePermit, evaluateBlockage, generateAlerts,
  parsePermitsCSV, normalizePermitFromApi,
  SAMPLE_PERMITS_CSV,
} from "@/lib/streetManager";
import { Permit, A55Blockage } from "@/types";
import { parseDateOnly } from "@/lib/workingDays";

const mkPermit = (o: Partial<Permit> = {}): Permit => ({
  permit_reference: "TEST-001",
  usrn: "8401426",
  highway_authority: "Test HA",
  street_name: "Test Street",
  road_category: 2,
  traffic_management_type: "Multi-Way Signals",
  proposed_start_date: "2026-12-10",
  proposed_end_date: "2026-12-20",
  work_status: "In Progress",
  ...o,
});

const mkBlockage = (o: Partial<A55Blockage> = {}): A55Blockage => ({
  blockage_ref: "A55-TEST-001",
  eastings: 545200,
  northings: 258300,
  status: "REPORTED",
  ...o,
});

describe("evaluatePermit: risk tiers", () => {
  it("CRITICAL when overrun (past end date)", () => {
    const r = evaluatePermit(mkPermit({ proposed_end_date: "2026-12-10" }), parseDateOnly("2026-12-15"));
    expect(r.risk_level).toBe("CRITICAL");
    expect(r.days_remaining).toBe(-5);
    expect(r.days_of_exposure).toBe(5);
    expect(r.current_exposure).toBe(50000);
  });

  it("HIGH when <=3 days remaining", () => {
    const r = evaluatePermit(mkPermit({ proposed_end_date: "2026-12-17" }), parseDateOnly("2026-12-15"));
    expect(r.risk_level).toBe("HIGH");
    expect(r.days_remaining).toBe(2);
  });

  it("HIGH with 'Expires TODAY' on end date (0 days remaining)", () => {
    const r = evaluatePermit(mkPermit({ proposed_end_date: "2026-12-18" }), parseDateOnly("2026-12-18"));
    expect(r.risk_level).toBe("HIGH");
    expect(r.days_remaining).toBe(0);
    expect(r.recommendation).toContain("Expires TODAY");
  });

  it("MEDIUM when <=7 days remaining", () => {
    const r = evaluatePermit(mkPermit({ proposed_end_date: "2026-12-21" }), parseDateOnly("2026-12-15"));
    expect(r.risk_level).toBe("MEDIUM");
    expect(r.days_remaining).toBe(6);
  });

  it("LOW when >7 days remaining", () => {
    const r = evaluatePermit(mkPermit({ proposed_end_date: "2026-12-30" }), parseDateOnly("2026-12-15"));
    expect(r.risk_level).toBe("LOW");
    expect(r.days_remaining).toBe(15);
  });
});

describe("evaluatePermit: road category rates", () => {
  it("£10,000/day for cat 2 (traffic sensitive)", () => {
    const r = evaluatePermit(
      mkPermit({ road_category: 2, proposed_end_date: "2026-12-10" }),
      parseDateOnly("2026-12-15")
    );
    expect(r.daily_charge).toBe(10000);
    expect(r.current_exposure).toBe(50000);
  });

  it("£2,500/day for cat 3 (non-traffic sensitive)", () => {
    const r = evaluatePermit(
      mkPermit({ road_category: 3, proposed_end_date: "2026-12-10" }),
      parseDateOnly("2026-12-15")
    );
    expect(r.daily_charge).toBe(2500);
    expect(r.current_exposure).toBe(12500);
  });
});

describe("evaluatePermit: status phases", () => {
  it("SCHEDULED for 'Proposed' status", () => {
    const r = evaluatePermit(mkPermit({ work_status: "Proposed" }), parseDateOnly("2026-12-01"));
    expect(r.risk_level).toBe("SCHEDULED");
  });

  it("IGNORE for cancelled permits", () => {
    const r = evaluatePermit(mkPermit({ work_status: "Cancelled" }), parseDateOnly("2026-12-15"));
    expect(r.risk_level).toBe("IGNORE");
  });

  it("CLOSED for completed permits without false live exposure", () => {
    const r = evaluatePermit(
      mkPermit({ work_status: "Works Closed", proposed_end_date: "2026-12-10" }),
      parseDateOnly("2026-12-15")
    );
    expect(r.risk_level).toBe("CLOSED");
    expect(r.current_exposure).toBe(0);
    expect(r.days_of_exposure).toBe(0);
  });
});

describe("evaluateBlockage: A55b deadline tracking", () => {
  it("NOT_DUE when plenty of working days remain", () => {
    const b = mkBlockage({ status: "REPAIRED", repair_completed_date: "2026-12-17" });
    const r = evaluateBlockage(b, [], [], parseDateOnly("2026-12-18"));
    expect(r.a55b_status).toBe("NOT_DUE");
    expect(r.a55b_deadline).toBe("2026-12-24");
  });

  it("DUE_SOON when 2 working days remain", () => {
    const b = mkBlockage({ status: "REPAIRED", repair_completed_date: "2026-12-14" });
    const r = evaluateBlockage(b, [], [], parseDateOnly("2026-12-17"));
    expect(r.a55b_status).toBe("DUE_SOON");
    expect(r.working_days_to_deadline).toBe(2);
    expect(r.a55b_deadline).toBe("2026-12-21");
  });

  it("OVERDUE when past 5-day window", () => {
    const b = mkBlockage({ status: "REPAIRED", repair_completed_date: "2026-12-14" });
    const r = evaluateBlockage(b, [], [], parseDateOnly("2026-12-22"));
    expect(r.a55b_status).toBe("OVERDUE");
    expect(r.working_days_to_deadline).toBe(-1);
  });

  it("SUBMITTED when status is A55B_SUBMITTED", () => {
    const b = mkBlockage({ status: "A55B_SUBMITTED", repair_completed_date: "2026-12-01" });
    const r = evaluateBlockage(b, [], [], parseDateOnly("2026-12-15"));
    expect(r.a55b_status).toBe("SUBMITTED");
  });

  it("N/A for REPORTED / IN_PROGRESS", () => {
    expect(evaluateBlockage(mkBlockage({ status: "REPORTED" }), [], [], parseDateOnly("2026-12-18")).a55b_status).toBe("N/A");
    expect(evaluateBlockage(mkBlockage({ status: "IN_PROGRESS" }), [], [], parseDateOnly("2026-12-18")).a55b_status).toBe("N/A");
  });
});

describe("evaluateBlockage: permit linkage", () => {
  it("links via a55_blockage_ref", () => {
    const b = mkBlockage({ blockage_ref: "A55-XYZ", status: "IN_PROGRESS" });
    const p = mkPermit({ permit_reference: "P-1", a55_blockage_ref: "A55-XYZ" });
    const risks = [evaluatePermit(p, parseDateOnly("2026-12-18"))];
    const r = evaluateBlockage(b, [p], risks, parseDateOnly("2026-12-18"));
    expect(r.related_permit_refs).toContain("P-1");
  });

  it("links via proximity (<50m)", () => {
    const b = mkBlockage({ eastings: 545200, northings: 258300 });
    const p = mkPermit({ eastings: 545220, northings: 258310 });
    const risks = [evaluatePermit(p, parseDateOnly("2026-12-18"))];
    const r = evaluateBlockage(b, [p], risks, parseDateOnly("2026-12-18"));
    expect(r.related_permit_refs).toContain("TEST-001");
  });

  it("does not link beyond 50m", () => {
    const b = mkBlockage({ eastings: 545200, northings: 258300 });
    const p = mkPermit({ eastings: 545400, northings: 258500 });
    const risks = [evaluatePermit(p, parseDateOnly("2026-12-18"))];
    const r = evaluateBlockage(b, [p], risks, parseDateOnly("2026-12-18"));
    expect(r.related_permit_refs).toHaveLength(0);
  });
});

describe("generateAlerts", () => {
  it("emits S74_OVERRUN CRITICAL for overrun permit", () => {
    const risks = [evaluatePermit(mkPermit({ proposed_end_date: "2026-12-10" }), parseDateOnly("2026-12-15"))];
    const alerts = generateAlerts(risks, []);
    expect(alerts.some((a) => a.category === "S74_OVERRUN" && a.severity === "CRITICAL")).toBe(true);
  });

  it("sorts overrun alerts by exposure descending", () => {
    const r1 = evaluatePermit(mkPermit({ permit_reference: "SMALL", proposed_end_date: "2026-12-17" }), parseDateOnly("2026-12-18")); // 1 day = £10k
    const r2 = evaluatePermit(mkPermit({ permit_reference: "BIG", proposed_end_date: "2026-12-15" }), parseDateOnly("2026-12-18"));   // 3 days = £30k
    const alerts = generateAlerts([r1, r2], []);
    expect(alerts[0].related_ref).toBe("BIG");
    expect(alerts[1].related_ref).toBe("SMALL");
  });

  it("emits A55B_OVERDUE for overdue blockage", () => {
    const b = mkBlockage({ status: "REPAIRED", repair_completed_date: "2026-12-01" });
    const br = [evaluateBlockage(b, [], [], parseDateOnly("2026-12-15"))];
    const alerts = generateAlerts([], br);
    expect(alerts.some((a) => a.category === "A55B_OVERDUE")).toBe(true);
  });

  it("returns empty array when nothing is at risk", () => {
    const risks = [evaluatePermit(mkPermit({ proposed_end_date: "2026-12-30" }), parseDateOnly("2026-12-15"))];
    expect(generateAlerts(risks, [])).toHaveLength(0);
  });
});

describe("parsePermitsCSV", () => {
  it("parses sample CSV", () => {
    const result = parsePermitsCSV(SAMPLE_PERMITS_CSV);
    expect(result).toHaveLength(4);
    expect(result[0].permit_reference).toBe("TSR-2026-001");
    expect(result[0].road_category).toBe(2);
    expect(result[0].eastings).toBe(545200);
  });

  it("blank road_category defaults to 3, not 0", () => {
    const csv = "Permit Reference Number,Road Category,Proposed End Date\nTSR-BLANK,,2026-12-18";
    const result = parsePermitsCSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].road_category).toBe(3);
  });

  it("explicit Cat 0 stays Cat 0 (not defaulted)", () => {
    const csv = "Permit Reference Number,Road Category,Proposed End Date\nTSR-CAT0,0,2026-12-18";
    const result = parsePermitsCSV(csv);
    expect(result[0].road_category).toBe(0);
  });

  it("parses 'DD Mon YYYY' dates", () => {
    const csv = "Permit Reference Number,Proposed Start Date,Proposed End Date\nTSR-1,1 Dec 2026,15 Dec 2026";
    const result = parsePermitsCSV(csv);
    expect(result[0].proposed_start_date).toBe("2026-12-01");
    expect(result[0].proposed_end_date).toBe("2026-12-15");
  });

  it("parses 'Mon DD, YYYY' dates", () => {
    const csv = "Permit Reference Number,Proposed Start Date,Proposed End Date\nTSR-1,\"Dec 1, 2026\",\"Dec 15, 2026\"";
    const result = parsePermitsCSV(csv);
    expect(result[0].proposed_start_date).toBe("2026-12-01");
    expect(result[0].proposed_end_date).toBe("2026-12-15");
  });
it("handles embedded newlines inside quoted fields", () => {
  const csv = [
    "Permit Reference Number,Road/Street,Permit conditions,Work Status",
    '"TSR-NL-1","MAIN STREET","NCT01a\nNCT01b\nNCT11a","Works completed"',
    '"TSR-NL-2","SECOND ST","NCT01a\nNCT02a","Works cancelled"',
  ].join("\n");
  const result = parsePermitsCSV(csv);
  expect(result).toHaveLength(2);
  expect(result[0].permit_reference).toBe("TSR-NL-1");
  expect(result[0].street_name).toBe("MAIN STREET");
  expect(result[1].permit_reference).toBe("TSR-NL-2");
});

  it("handles escaped quotes inside quoted fields", () => {
    const csv = [
      "Permit Reference Number,Road/Street,Permit conditions,Work Status",
      '"TSR-Q","MAIN STREET","He said ""hello"" twice","Works completed"',
    ].join("\n");
    const result = parsePermitsCSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].permit_reference).toBe("TSR-Q");
  });  
});

describe("normalizePermitFromApi", () => {
  it("maps a fully populated API payload", () => {
    const raw = {
      permit_reference: "TSR-2026-999",
      usrn: "8401426",
      highway_authority: "Cambridgeshire CC",
      street_name: "High Street",
      road_category: 2,
      traffic_management_type: "Multi-Way Signals",
      proposed_start_date: "2026-12-10T00:00:00Z",
      proposed_end_date: "2026-12-18T00:00:00Z",
      work_status: "In Progress",
      a55_blockage_ref: "A55-CB1-8401",
      eastings: 545200,
      northings: 258300,
    };
    const p = normalizePermitFromApi(raw);
    expect(p.permit_reference).toBe("TSR-2026-999");
    expect(p.road_category).toBe(2);
    expect(p.proposed_start_date).toBe("2026-12-10");
    expect(p.proposed_end_date).toBe("2026-12-18");
    expect(p.a55_blockage_ref).toBe("A55-CB1-8401");
    expect(p.eastings).toBe(545200);
    expect(p.northings).toBe(258300);
  });

  it("coerces unknown road_category to 3 (safe default)", () => {
    const p = normalizePermitFromApi({ permit_reference: "X", road_category: 9 });
    expect(p.road_category).toBe(3);
    const q = normalizePermitFromApi({ permit_reference: "X", road_category: "garbage" });
    expect(q.road_category).toBe(3);
  });

  it("trims whitespace and null-coalesces missing strings", () => {
    const p = normalizePermitFromApi({ permit_reference: "  TSR-1  ", street_name: undefined });
    expect(p.permit_reference).toBe("TSR-1");
    expect(p.street_name).toBe("");
    expect(p.usrn).toBe("");
  });

  it("drops invalid eastings/northings (0 or non-numeric)", () => {
    const p = normalizePermitFromApi({ permit_reference: "X", eastings: 0, northings: "abc" });
    expect(p.eastings).toBeUndefined();
    expect(p.northings).toBeUndefined();
  });

  it("slices ISO datetime strings to date-only", () => {
    const p = normalizePermitFromApi({
      permit_reference: "X",
      proposed_start_date: "2026-12-10T15:30:00Z",
      proposed_end_date: "2026-12-18T00:00:00+00:00",
    });
    expect(p.proposed_start_date).toBe("2026-12-10");
    expect(p.proposed_end_date).toBe("2026-12-18");
  });
});