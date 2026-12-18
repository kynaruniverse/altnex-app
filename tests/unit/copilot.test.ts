import { describe, it, expect } from "vitest";
import { answerQuery } from "@/lib/copilot";
import { StoreSchema } from "@/lib/store";

const emptyStore: StoreSchema = { thp: null, otdr: null, permits: null };

const populated: StoreSchema = {
  thp: {
    completed_thp: 450, target_thp: 700, percent_complete: 64.3,
    sprint_days: 14, days_elapsed: 8, days_remaining: 6,
    pace_required: 41.7, pace_actual: 56.3, on_track: true,
    sprint_start: "2026-12-10",
    streets: [
      { name: "High Street", polygon: "B2", count: 40 },
      { name: "Mill Road", polygon: "B2", count: 1 },
    ],
    polygons: [{ name: "B2", count: 41 }],
    last_updated: "2026-12-17T10:00:00Z",
  },
  otdr: {
    files_audited: 10, files_passed: 9, files_failed: 1,
    failures: [{ file: "bad.sor", event_number: 3, reason: "Splice loss 0.15 dB > 0.10 dB" }],
    last_updated: "2026-12-17T10:00:00Z",
  },
  permits: {
    total_permits: 4, critical: 1, high: 1, medium: 1, low: 1,
    total_exposure: 50000, daily_burn: 10000,
    alerts: [{
      severity: "CRITICAL", category: "S74_OVERRUN",
      title: "Section 74 overrun: TSR-2026-001",
      message: "Overrun 5 days, £50,000",
      related_ref: "TSR-2026-001",
    }],
    blockages_overdue_a55b: 0, blockages_due_soon_a55b: 0, total_blockages: 2,
    last_updated: "2026-12-17T10:00:00Z",
  },
};

describe("answerQuery — intent routing", () => {
  it("/thp routes to THP response", () => {
    expect(answerQuery("/thp", populated).title).toContain("THP");
  });

  it("'What's our THP?' returns metrics and correct singular/plural", () => {
    const r = answerQuery("What's our THP progress?", populated);
    expect(r.title).toContain("THP");
    expect(r.body).toContain("450");
    expect(r.body).not.toContain("1 premises");
    expect(r.body).toContain("1 premise");
  });

  it("'What's our biggest risk?' routes to risk response", () => {
    expect(answerQuery("What is our biggest risk?", populated).title.toLowerCase()).toContain("risk");
  });

  it("'Draft a client update' routes to email response with copyText", () => {
    const r = answerQuery("Draft a client update", populated);
    expect(r.title).toContain("Email");
    expect(r.copyText).toBeDefined();
  });

  it("'/help' routes to help response", () => {
    expect(answerQuery("/help", populated).title).toContain("What I can do");
  });

  it("exposure query extracts total", () => {
    const r = answerQuery("What's our total exposure?", populated);
    expect(r.title).toContain("Exposure");
    expect(r.body).toContain("50,000");
  });

  it("falls back to help on unknown text", () => {
    expect(answerQuery("nonsense gibberish xyz", populated).title).toContain("What I can do");
  });
});

describe("answerQuery — missing data handling", () => {
  it("THP query with empty store reports no data", () => {
    expect(answerQuery("What's our THP?", emptyStore).title.toLowerCase()).toContain("no data");
  });

  it("Permits query with empty store reports no data", () => {
    expect(answerQuery("Which permits are expiring?", emptyStore).title.toLowerCase()).toContain("no data");
  });

  it("OTDR query with empty store reports no data", () => {
    expect(answerQuery("How many OTDR failures?", emptyStore).title.toLowerCase()).toContain("no data");
  });
});