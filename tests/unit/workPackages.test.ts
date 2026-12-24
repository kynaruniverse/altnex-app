import { describe, it, expect } from "vitest";
import {
  isWithin24h,
  summariseProgress24h,
  localDateStr,
  WorkPackage,
  DailyProgress,
} from "@/lib/workPackages";

function wp(id: string, status: WorkPackage["status"], thp: number): WorkPackage {
  return {
    id,
    reference: `WP-${id}`,
    title: `Package ${id}`,
    project: "P",
    area: "A",
    type: "Civils",
    contractor: "",
    crew: "",
    status,
    planned_thp: thp,
    start_date: "",
    target_date: "",
    linked_permit_refs: [],
    linked_blockage_refs: [],
    notes: "",
    created_at: "",
  };
}

function dp(id: string, date: string, premises: number): DailyProgress {
  return {
    id,
    date,
    work_package_id: "1",
    crew: "",
    premises_completed: premises,
    civils_notes: "",
    created_at: "",
  };
}

describe("isWithin24h", () => {
  it("today counts", () => {
    expect(isWithin24h(localDateStr())).toBe(true);
  });
  it("yesterday counts", () => {
    const y = new Date(Date.now() - 24 * 3600 * 1000);
    expect(isWithin24h(localDateStr(y))).toBe(true);
  });
  it("two days ago does not count", () => {
    const d = new Date(Date.now() - 48 * 3600 * 1000);
    expect(isWithin24h(localDateStr(d))).toBe(false);
  });
});

describe("summariseProgress24h", () => {
  const today = localDateStr();
  const yesterday = localDateStr(new Date(Date.now() - 24 * 3600 * 1000));
  const old = localDateStr(new Date(Date.now() - 48 * 3600 * 1000));

  it("sums premises within 24h only", () => {
    const entries = [dp("1", today, 8), dp("2", yesterday, 6), dp("3", old, 20)];
    const summary = summariseProgress24h(entries, [wp("1", "In progress", 10)]);
    expect(summary.premises).toBe(14);
    expect(summary.entries).toBe(2);
  });

  it("counts active and blocked WPs", () => {
    const wps = [
      wp("1", "In progress", 10),
      wp("2", "In progress", 5),
      wp("3", "Blocked", 3),
      wp("4", "Complete", 20),
      wp("5", "Planned", 12),
    ];
    const summary = summariseProgress24h([], wps);
    expect(summary.activeWps).toBe(2);
    expect(summary.blockedWps).toBe(1);
    expect(summary.totalOpenWps).toBe(4);
    expect(summary.plannedOpenThp).toBe(30); // 10+5+3+12
  });

  it("ignores Complete WPs for planned THP", () => {
    const wps = [wp("1", "Complete", 100), wp("2", "Planned", 8)];
    const summary = summariseProgress24h([], wps);
    expect(summary.plannedOpenThp).toBe(8);
  });
});