import { describe, it, expect } from "vitest";
import {
  addWorkingDays,
  workingDaysBetween,
  calendarDaysBetween,
  parseDateOnly,
  todayDateOnly,
} from "@/lib/workingDays";

describe("parseDateOnly", () => {
  it("parses YYYY-MM-DD as local date", () => {
    const d = parseDateOnly("2026-12-18");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(18);
  });
});

describe("todayDateOnly", () => {
  it("strips time component", () => {
    const t = todayDateOnly(new Date(2026, 11, 18, 15, 45, 30));
    expect(t.getFullYear()).toBe(2026);
    expect(t.getMonth()).toBe(11);
    expect(t.getDate()).toBe(18);
    expect(t.getHours()).toBe(0);
  });
});

describe("addWorkingDays", () => {
  it("skips weekend when adding 1 day from Friday", () => {
    const fri = parseDateOnly("2026-12-18");
    const result = addWorkingDays(fri, 1);
    expect(result.getDate()).toBe(21);
  });

  it("handles negative days", () => {
    const mon = parseDateOnly("2026-12-21");
    const result = addWorkingDays(mon, -1);
    expect(result.getDate()).toBe(18);
  });

  it("5 working days from Monday = next Monday", () => {
    const mon = parseDateOnly("2026-12-14");
    const result = addWorkingDays(mon, 5);
    expect(result.getDate()).toBe(21);
  });

  it("0 days returns same date", () => {
    const d = parseDateOnly("2026-12-18");
    expect(addWorkingDays(d, 0).getDate()).toBe(18);
  });
});

describe("workingDaysBetween", () => {
  it("counts forward across weekend (Thu -> Mon = 2)", () => {
    expect(workingDaysBetween(parseDateOnly("2026-12-17"), parseDateOnly("2026-12-21"))).toBe(2);
  });

  it("returns negative when deadline is past", () => {
    expect(workingDaysBetween(parseDateOnly("2026-12-22"), parseDateOnly("2026-12-21"))).toBe(-1);
  });

  it("returns 0 for same date", () => {
    expect(workingDaysBetween(parseDateOnly("2026-12-18"), parseDateOnly("2026-12-18"))).toBe(0);
  });
});

describe("calendarDaysBetween", () => {
  it("counts calendar days", () => {
    expect(calendarDaysBetween(parseDateOnly("2026-12-15"), parseDateOnly("2026-12-18"))).toBe(3);
  });

  it("returns negative when end before start", () => {
    expect(calendarDaysBetween(parseDateOnly("2026-12-18"), parseDateOnly("2026-12-16"))).toBe(-2);
  });

  it("counts across weekend (Fri -> Mon = 3 calendar days)", () => {
    expect(calendarDaysBetween(parseDateOnly("2026-12-18"), parseDateOnly("2026-12-21"))).toBe(3);
  });
});