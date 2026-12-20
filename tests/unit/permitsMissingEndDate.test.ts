import { describe, it, expect } from "vitest";
import { parsePermitsCSV, permitsMissingEndDate } from "@/lib/streetManager";

const HEAD = "Permit Reference Number,Road Category,Proposed End Date,Work Status";

describe("permitsMissingEndDate", () => {
  it("flags permits whose end date could not be read", () => {
    const permits = parsePermitsCSV(`${HEAD}\nP1,2,not a date,In Progress`);
    expect(permitsMissingEndDate(permits)).toHaveLength(1);
  });

  it("does not flag permits with a readable end date", () => {
    const permits = parsePermitsCSV(`${HEAD}\nP1,2,2026-12-18,In Progress`);
    expect(permitsMissingEndDate(permits)).toHaveLength(0);
  });

  it("does not flag cancelled permits", () => {
    const permits = parsePermitsCSV(`${HEAD}\nP1,2,,Cancelled`);
    expect(permitsMissingEndDate(permits)).toHaveLength(0);
  });
});