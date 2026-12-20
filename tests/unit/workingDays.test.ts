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

  it("skips UK bank holidays (Christmas)", () => {
    // 23 Dec 2026 (Wed) to 31 Dec 2026 (Thu)
    // Working days: Thu 24 (1), Fri 25 CHRISTMAS (skip), Mon 28 BOXING DAY (skip),
    // Tue 29 (2), Wed 30 (3), Thu 31 (4)
    expect(workingDaysBetween(parseDateOnly("2026-12-23"), parseDateOnly("2026-12-31"))).toBe(4);
  });
});

describe("addWorkingDays — bank holidays", () => {
  it("5 working days from 22 Dec 2026 lands on 31 Dec (skipping Christmas + Boxing Day)", () => {
    // Start 22 Dec 2026 (Tue). +1 = 23 (Wed), +2 = 24 (Thu), skip 25 (Fri Christmas),
    // skip 26-27 (weekend), skip 28 (Mon Boxing Day), +3 = 29 (Tue), +4 = 30 (Wed), +5 = 31 (Thu)
    const result = addWorkingDays(parseDateOnly("2026-12-22"), 5);
    expect(result.getDate()).toBe(31);
    expect(result.getMonth()).toBe(11); // December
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