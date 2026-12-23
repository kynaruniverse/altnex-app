import { describe, it, expect } from "vitest";
import { answerQuery } from "@/lib/copilot";
import type { StoreSchema } from "@/lib/store";

const storeWithExtras: StoreSchema = {
  thp: {
    completed_thp: 150,
    target_thp: 191,
    percent_complete: 78.5,
    sprint_days: 14,
    days_elapsed: 8,
    days_remaining: 6,
    pace_required: 6.8,
    pace_actual: 18.8,
    on_track: true,
    sprint_start: "2026-12-15",
    streets: [{ name: "High Street", polygon: "B2", count: 30 }],
    polygons: [{ name: "B2", count: 30 }],
    email_extras: {
      due_by_cop: [{ label: "Mill Road", count: 12 }],
      civils_activities: ["New track work completed"],
      civils_notes: "Chamber built at Mill Road",
    },
    last_updated: new Date().toISOString(),
  },
  otdr: null,
  permits: null,
};

describe("copilot client email uses stored extras", () => {
  it("includes due by COP and civils sections when extras are in snapshot", () => {
    const res = answerQuery("draft a client update", storeWithExtras);
    expect(res.title).toContain("Client");
    expect(res.body).toContain("THP DUE BY COP THIS WEEK");
    expect(res.body).toContain("Mill Road · 12 premises");
    expect(res.body).toContain("CIVILS ACTIVITIES COMPLETED THIS WEEK");
    expect(res.body).toContain("New track work completed");
    expect(res.body).toContain("Chamber built at Mill Road");
  });

  it("omits extras sections when snapshot has no email_extras", () => {
    const store: StoreSchema = {
      ...storeWithExtras,
      thp: { ...storeWithExtras.thp!, email_extras: undefined },
    };
    const res = answerQuery("draft a client update", store);
    expect(res.body).not.toContain("THP DUE BY COP THIS WEEK");
    expect(res.body).not.toContain("CIVILS ACTIVITIES COMPLETED THIS WEEK");
  });
});