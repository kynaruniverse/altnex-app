import { describe, it, expect } from "vitest";
import { summariseWpAlerts, WorkPackage, AlertRef } from "@/lib/workPackages";

function wp(permits: string[], blockages: string[]): WorkPackage {
  return {
    id: "wp-1",
    reference: "WP-TEST",
    title: "Test WP",
    project: "P",
    area: "A",
    type: "Civils",
    contractor: "",
    crew: "",
    status: "In progress",
    planned_thp: 10,
    start_date: "",
    target_date: "",
    linked_permit_refs: permits,
    linked_blockage_refs: blockages,
    notes: "",
    created_at: "",
  };
}

function alert(severity: string, ref: string): AlertRef {
  return { severity, related_ref: ref };
}

describe("summariseWpAlerts", () => {
  it("returns zero when no linked refs", () => {
    const s = summariseWpAlerts(wp([], []), [alert("CRITICAL", "TSR-1")]);
    expect(s.count).toBe(0);
    expect(s.worst_severity).toBeNull();
  });

  it("counts permit alerts matching WP permit ref", () => {
    const s = summariseWpAlerts(
      wp(["TSR-1"], []),
      [alert("CRITICAL", "TSR-1"), alert("HIGH", "TSR-2")]
    );
    expect(s.count).toBe(1);
    expect(s.permits).toBe(1);
    expect(s.blockages).toBe(0);
    expect(s.worst_severity).toBe("CRITICAL");
  });

  it("counts blockage alerts matching WP blockage ref", () => {
    const s = summariseWpAlerts(
      wp([], ["A55-CB1-8401"]),
      [alert("HIGH", "A55-CB1-8401")]
    );
    expect(s.count).toBe(1);
    expect(s.blockages).toBe(1);
    expect(s.worst_severity).toBe("HIGH");
  });

  it("counts both permit and blockage alerts on same WP", () => {
    const s = summariseWpAlerts(
      wp(["TSR-1"], ["A55-1"]),
      [alert("CRITICAL", "TSR-1"), alert("MEDIUM", "A55-1")]
    );
    expect(s.count).toBe(2);
    expect(s.permits).toBe(1);
    expect(s.blockages).toBe(1);
    expect(s.worst_severity).toBe("CRITICAL");
  });

  it("counts multiple alerts on same ref (e.g. A55B_OVERDUE plus BLOCKAGE_CONFLICT)", () => {
    const s = summariseWpAlerts(
      wp([], ["A55-1"]),
      [alert("CRITICAL", "A55-1"), alert("CRITICAL", "A55-1")]
    );
    expect(s.count).toBe(2);
    expect(s.blockages).toBe(2);
  });

  it("worst severity ranks CRITICAL > HIGH > MEDIUM", () => {
    const s = summariseWpAlerts(
      wp(["TSR-1", "TSR-2", "TSR-3"], []),
      [alert("MEDIUM", "TSR-1"), alert("HIGH", "TSR-2"), alert("CRITICAL", "TSR-3")]
    );
    expect(s.count).toBe(3);
    expect(s.worst_severity).toBe("CRITICAL");
  });

  it("is case-insensitive on ref matching", () => {
    const s = summariseWpAlerts(
      wp(["tsr-1"], []),
      [alert("HIGH", "TSR-1")]
    );
    expect(s.count).toBe(1);
  });

  it("ignores alerts with empty related_ref", () => {
    const s = summariseWpAlerts(
      wp(["TSR-1"], []),
      [alert("CRITICAL", ""), alert("CRITICAL", "TSR-1")]
    );
    expect(s.count).toBe(1);
  });

  it("ignores alerts for unrelated refs", () => {
    const s = summariseWpAlerts(
      wp(["TSR-1"], []),
      [alert("CRITICAL", "TSR-999"), alert("HIGH", "A55-999")]
    );
    expect(s.count).toBe(0);
    expect(s.worst_severity).toBeNull();
  });
});