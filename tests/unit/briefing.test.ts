import { describe, it, expect } from "vitest";
import { generateBriefing } from "@/lib/briefing";
import { StoreSchema } from "@/lib/store";

const emptyStore: StoreSchema = { thp: null, otdr: null, permits: null };

describe("generateBriefing", () => {
  it("works with empty store", () => {
    const b = generateBriefing(emptyStore);
    expect(b.greeting).toContain("Morning Brief");
    expect(b.sections.length).toBeGreaterThan(0);
    expect(b.copyText.length).toBeGreaterThan(50);
  });

  it("headlines Section 74 overrun when critical", () => {
    const store: StoreSchema = {
      thp: null, otdr: null,
      permits: {
        total_permits: 1, critical: 1, high: 0, medium: 0, low: 0,
        total_exposure: 50000, daily_burn: 10000,
        alerts: [{ severity: "CRITICAL", category: "S74_OVERRUN", title: "Section 74 overrun: TSR-1", message: "m", related_ref: "TSR-1" }],
        blockages_overdue_a55b: 0, blockages_due_soon_a55b: 0, total_blockages: 0,
        last_updated: new Date().toISOString(),
      },
    };
    const b = generateBriefing(store);
    expect(b.headline).toContain("Section 74");
    expect(b.copyText).toContain("TSR-1");
  });

  it("headlines A55b overdue when blockages overdue", () => {
    const store: StoreSchema = {
      thp: null, otdr: null,
      permits: {
        total_permits: 0, critical: 0, high: 0, medium: 0, low: 0,
        total_exposure: 0, daily_burn: 0, alerts: [],
        blockages_overdue_a55b: 2, blockages_due_soon_a55b: 0, total_blockages: 2,
        last_updated: new Date().toISOString(),
      },
    };
    expect(generateBriefing(store).headline).toContain("A55b");
  });

  it("flags evidence failures in OTDR section", () => {
    const store: StoreSchema = {
      thp: null,
      otdr: {
        files_audited: 5, files_passed: 4, files_failed: 1,
        failures: [{ file: "x.sor", event_number: 1, reason: "fail" }],
        last_updated: new Date().toISOString(),
      },
      permits: null,
    };
    const b = generateBriefing(store);
    expect(b.copyText).toContain("OTDR");
    expect(b.copyText.toLowerCase()).toContain("failure");
  });
});