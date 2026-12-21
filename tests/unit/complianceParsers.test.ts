import { describe, it, expect } from "vitest";
import {
  parseS74CSV, parseFpnCSV, parseNonComplianceCSV,
  SAMPLE_S74_CSV, SAMPLE_FPN_CSV, SAMPLE_NC_CSV,
} from "@/lib/streetManager";

describe("parseS74CSV", () => {
  it("parses sample S74 CSV", () => {
    const result = parseS74CSV(SAMPLE_S74_CSV);
    expect(result).toHaveLength(2);
    expect(result[0].s74_reference).toBe("S74-SAMPLE-001");
    expect(result[0].permit_reference).toBe("SAMPLE-PERMIT-1");
    expect(result[0].final_agreed_amount).toBe(1250);
    expect(result[0].traffic_sensitive).toBe(false);
    expect(result[1].traffic_sensitive).toBe(true);
    expect(result[1].status).toBe("Warning issued");
  });

  it("handles £ symbol and thousands commas in amounts", () => {
    const csv = [
      "Section 74 reference number,Permit reference number,Final agreed amount",
      'S74-1,P-1,"£1,250.00"',
    ].join("\n");
    const result = parseS74CSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].final_agreed_amount).toBe(1250);
  });

  it("handles Yes/No/Y/N/true/false for traffic_sensitive", () => {
    const csv = [
      "Section 74 reference number,Traffic sensitive",
      "S74-1,Yes",
      "S74-2,No",
      "S74-3,Y",
      "S74-4,N",
      "S74-5,true",
      "S74-6,false",
    ].join("\n");
    const result = parseS74CSV(csv);
    expect(result[0].traffic_sensitive).toBe(true);
    expect(result[1].traffic_sensitive).toBe(false);
    expect(result[2].traffic_sensitive).toBe(true);
    expect(result[3].traffic_sensitive).toBe(false);
    expect(result[4].traffic_sensitive).toBe(true);
    expect(result[5].traffic_sensitive).toBe(false);
  });

  it("skips rows without an S74 reference", () => {
    const csv = [
      "Section 74 reference number,Permit reference number,Status",
      ",P-1,Resolved",
      "S74-2,P-2,Resolved",
    ].join("\n");
    const result = parseS74CSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].s74_reference).toBe("S74-2");
  });
});

describe("parseFpnCSV", () => {
  it("parses sample FPN CSV", () => {
    const result = parseFpnCSV(SAMPLE_FPN_CSV);
    expect(result).toHaveLength(1);
    expect(result[0].fpn_number).toBe("FPN-SAMPLE-001");
    expect(result[0].fpn_status).toBe("Issued");
    expect(result[0].offence_code).toBe("FPN001");
    expect(result[0].offence_date).toBe("2026-11-10");
    expect(result[0].issuing_authority).toBe("ESSEX COUNTY COUNCIL");
  });

  it("skips rows without an FPN number", () => {
    const csv = [
      "FPN number,FPN status",
      ",Issued",
      "FPN-2,Paid",
    ].join("\n");
    const result = parseFpnCSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].fpn_number).toBe("FPN-2");
  });
});

describe("parseNonComplianceCSV", () => {
  it("parses sample NC CSV", () => {
    const result = parseNonComplianceCSV(SAMPLE_NC_CSV);
    expect(result).toHaveLength(1);
    expect(result[0].non_compliance_reference).toBe("NC-SAMPLE-001");
    expect(result[0].no_of_inspections).toBe(2);
    expect(result[0].non_compliance_status).toBe("Open");
    expect(result[0].highway_authority).toBe("ESSEX COUNTY COUNCIL");
  });

  it("skips rows without a reference", () => {
    const csv = [
      "Non-compliance reference number,Promoter",
      ",PROMOTER",
      "NC-2,PROMOTER",
    ].join("\n");
    const result = parseNonComplianceCSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].non_compliance_reference).toBe("NC-2");
  });
});