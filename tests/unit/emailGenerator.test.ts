import { describe, it, expect } from "vitest";
import { generateClientEmail } from "@/lib/emailGenerator";
import { SprintMetrics } from "@/types";

const metrics: SprintMetrics = {
  completed_thp: 450, target_thp: 700, percent_complete: 64.3,
  sprint_days: 14, days_elapsed: 8, days_remaining: 6,
  pace_required: 41.7, pace_actual: 56.3, on_track: true,
};

describe("generateClientEmail", () => {
  it("includes sprint metrics in body", () => {
    const email = generateClientEmail(metrics, "Sprint 1", [["High St", 40]], [["B2", 40]]);
    expect(email.subject).toContain("450/700");
    expect(email.body).toContain("High St");
    expect(email.body).toContain("B2");
  });

  it("shows On Track when on_track=true", () => {
    expect(generateClientEmail(metrics, "Sprint 1", [], []).body).toContain("On Track");
  });

  it("shows At Risk when on_track=false", () => {
    expect(generateClientEmail({ ...metrics, on_track: false }, "Sprint 1", [], []).body).toContain("At Risk");
  });

  it("shows '(none)' when no streets/polygons", () => {
    expect(generateClientEmail(metrics, "Sprint 1", [], []).body).toContain("(none)");
  });

  it("uses singular 'premise' for count of 1", () => {
    const email = generateClientEmail(metrics, "Sprint 1", [["Mill Road", 1]], [["B2", 1]]);
    expect(email.body).toContain("Mill Road — 1 premise\n");
    expect(email.body).not.toContain("1 premises");
  });
});