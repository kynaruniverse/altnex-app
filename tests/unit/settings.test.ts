import { describe, it, expect } from "vitest";
import { buildSetupLink, parseSetupParams } from "@/lib/settings";

describe("buildSetupLink", () => {
  it("includes ws, url, key when all are set", () => {
    const link = buildSetupLink({
      workspaceId: "abc123",
      supabaseUrl: "https://example.supabase.co",
      supabaseAnonKey: "eyJ...",
      baseUrl: "https://altnex-app.vercel.app",
    });
    expect(link).toContain("ws=abc123");
    expect(link).toContain("url=https%3A%2F%2Fexample.supabase.co");
    expect(link).toContain("key=eyJ...");
    expect(link.startsWith("https://altnex-app.vercel.app/settings?")).toBe(true);
  });

  it("omits empty params", () => {
    const link = buildSetupLink({
      workspaceId: "abc123",
      supabaseUrl: "",
      supabaseAnonKey: "",
      baseUrl: "https://x.com",
    });
    expect(link).toContain("ws=abc123");
    expect(link).not.toContain("url=");
    expect(link).not.toContain("key=");
  });

  it("strips trailing slash from baseUrl", () => {
    const link = buildSetupLink({
      workspaceId: "abc",
      supabaseUrl: "",
      supabaseAnonKey: "",
      baseUrl: "https://x.com/",
    });
    expect(link.startsWith("https://x.com/settings?")).toBe(true);
    expect(link).not.toContain("x.com//settings");
  });
});

describe("parseSetupParams", () => {
  it("parses all three params", () => {
    const r = parseSetupParams("?ws=abc&url=https%3A%2F%2Fx.supabase.co&key=eyJ");
    expect(r.workspaceId).toBe("abc");
    expect(r.supabaseUrl).toBe("https://x.supabase.co");
    expect(r.supabaseAnonKey).toBe("eyJ");
  });

  it("handles search without leading ?", () => {
    const r = parseSetupParams("ws=abc&url=https://x.supabase.co");
    expect(r.workspaceId).toBe("abc");
    expect(r.supabaseUrl).toBe("https://x.supabase.co");
  });

  it("returns empty object when no params", () => {
    expect(parseSetupParams("")).toEqual({});
    expect(parseSetupParams("?")).toEqual({});
  });

  it("ignores unknown params", () => {
    const r = parseSetupParams("?ws=abc&foo=bar");
    expect(r.workspaceId).toBe("abc");
    expect(Object.keys(r)).toEqual(["workspaceId"]);
  });
});