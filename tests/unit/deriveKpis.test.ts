import { describe, it, expect } from "vitest";
import {
  deltaPercent,
  findBaseline,
  rolloutProgressSeries,
  activityFeed,
} from "@/lib/deriveKpis";
import type { CloudHistoryRow } from "@/lib/supabaseSync";

function row(module: "thp" | "otdr" | "permits", data: unknown, hoursAgo: number): CloudHistoryRow {
  const t = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
  return { module, data, captured_at: t };
}

describe("deltaPercent", () => {
  it("computes positive delta", () => {
    const d = deltaPercent(110, 100);
    expect(d).not.toBeNull();
    expect(d!.value).toBe(10);
    expect(d!.direction).toBe("up");
    expect(d!.label).toBe("+10.0%");
  });

  it("computes negative delta", () => {
    const d = deltaPercent(90, 100);
    expect(d!.value).toBe(-10);
    expect(d!.direction).toBe("down");
    expect(d!.label).toBe("-10.0%");
  });

  it("returns flat when no change", () => {
    const d = deltaPercent(100, 100);
    expect(d!.direction).toBe("flat");
    expect(d!.label).toBe("no change");
  });

  it("returns null for missing values", () => {
    expect(deltaPercent(null, 100)).toBeNull();
    expect(deltaPercent(100, null)).toBeNull();
    expect(deltaPercent(100, 0)).toBeNull();
  });
});

describe("findBaseline", () => {
  it("returns null when fewer than 2 points", () => {
    const h = [row("thp", { completed_thp: 50 }, 2)];
    expect(findBaseline(h, "thp")).toBeNull();
  });

  it("returns oldest point when 2+ and old enough", () => {
    const h = [
      row("thp", { completed_thp: 50 }, 48),
      row("thp", { completed_thp: 80 }, 2),
    ];
    const b = findBaseline(h, "thp");
    expect(b).not.toBeNull();
    expect((b!.data as { completed_thp: number }).completed_thp).toBe(50);
  });

  it("returns null when all points are too fresh", () => {
    const h = [
      row("thp", { completed_thp: 50 }, 0.2),
      row("thp", { completed_thp: 80 }, 0.1),
    ];
    expect(findBaseline(h, "thp", 1)).toBeNull();
  });
});

describe("rolloutProgressSeries", () => {
  it("extracts THP points sorted ascending", () => {
    const h = [
      row("thp", { completed_thp: 80 }, 2),
      row("thp", { completed_thp: 50 }, 48),
      row("permits", { total_permits: 10 }, 1),
      row("thp", { completed_thp: 20 }, 96),
    ];
    const s = rolloutProgressSeries(h);
    expect(s.map((p) => p.v)).toEqual([20, 50, 80]);
  });

  it("ignores malformed rows", () => {
    const h = [
      row("thp", null, 1),
      row("thp", { target_thp: 700 }, 2),
    ];
    expect(rolloutProgressSeries(h)).toEqual([]);
  });
});

describe("activityFeed", () => {
  it("builds summaries per module", () => {
    const h = [
      row("thp", { completed_thp: 100, target_thp: 700, percent_complete: 14.3 }, 1),
      row("permits", { total_permits: 4, critical: 1, total_exposure: 20000 }, 2),
      row("otdr", { files_audited: 3, files_failed: 1 }, 3),
    ];
    const f = activityFeed(h);
    expect(f).toHaveLength(3);
    expect(f[0].module).toBe("thp");
    expect(f[0].summary).toContain("100/700");
    expect(f[1].severity).toBe("danger");
    expect(f[2].severity).toBe("warn");
  });

  it("respects limit and is sorted newest first", () => {
    const h = Array.from({ length: 20 }, (_, i) =>
      row("thp", { completed_thp: i, target_thp: 700, percent_complete: i / 7 }, i)
    );
    const f = activityFeed(h, 5);
    expect(f).toHaveLength(5);
    expect(f[0].summary).toContain("0/700");
  });
});