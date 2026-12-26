import { describe, it, expect } from "vitest";
import { paginate } from "@/lib/pagination";

describe("paginate", () => {
  const items = Array.from({ length: 100 }, (_, i) => i);

  it("empty array returns empty items, page 1, totalPages 1", () => {
    const p = paginate([], 1, 25);
    expect(p.items).toEqual([]);
    expect(p.page).toBe(1);
    expect(p.totalPages).toBe(1);
    expect(p.totalItems).toBe(0);
    expect(p.startIndex).toBe(0);
    expect(p.endIndex).toBe(0);
  });

  it("4 items with pageSize 25 returns all on page 1", () => {
    const p = paginate([1, 2, 3, 4], 1, 25);
    expect(p.items).toEqual([1, 2, 3, 4]);
    expect(p.totalPages).toBe(1);
    expect(p.startIndex).toBe(0);
    expect(p.endIndex).toBe(4);
  });

  it("100 items page 2 size 25 returns items 26-50", () => {
    const p = paginate(items, 2, 25);
    expect(p.items[0]).toBe(25);
    expect(p.items[p.items.length - 1]).toBe(49);
    expect(p.startIndex).toBe(25);
    expect(p.endIndex).toBe(50);
    expect(p.totalPages).toBe(4);
  });

  it("clamps page beyond totalPages", () => {
    const p = paginate(items, 99, 25);
    expect(p.page).toBe(4);
    expect(p.items[0]).toBe(75);
    expect(p.items[p.items.length - 1]).toBe(99);
  });

  it("pageSize 0 or negative defaults to 1 per page", () => {
    const p = paginate([1, 2, 3], 1, 0);
    expect(p.pageSize).toBe(1);
    expect(p.totalPages).toBe(3);
    expect(p.items).toEqual([1]);
  });
});