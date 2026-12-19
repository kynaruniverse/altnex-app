import { describe, it, expect } from "vitest";
import { buildWebhookPayload } from "@/lib/webhook";

describe("buildWebhookPayload", () => {
  it("Discord URL → content key", () => {
    const r = buildWebhookPayload("https://discord.com/api/webhooks/123/abc", "hello");
    expect(r.payload).toEqual({ content: "hello" });
    expect(r.url).toBe("https://discord.com/api/webhooks/123/abc");
  });

  it("legacy discordapp.com URL also detected", () => {
    const r = buildWebhookPayload("https://discordapp.com/api/webhooks/1/x", "hi");
    expect(r.payload).toEqual({ content: "hi" });
  });

  it("Discord truncates payloads over 2000 characters", () => {
    const r = buildWebhookPayload("https://discord.com/api/webhooks/1/a", "x".repeat(2500));
    const content = r.payload.content as string;
    expect(content.length).toBe(2000);
    expect(content.endsWith("...")).toBe(true);
  });

  it("Discord leaves 2000-char payloads untouched", () => {
    const r = buildWebhookPayload("https://discord.com/api/webhooks/1/a", "x".repeat(2000));
    expect((r.payload.content as string).length).toBe(2000);
    expect((r.payload.content as string).endsWith("...")).toBe(false);
  });

  it("Slack URL → text key", () => {
    const r = buildWebhookPayload("https://hooks.slack.com/services/T/B/C", "hello");
    expect(r.payload).toEqual({ text: "hello" });
  });

  it("generic URL → text key", () => {
    const r = buildWebhookPayload("https://example.com/hook", "hello");
    expect(r.payload).toEqual({ text: "hello" });
  });

  it("detection is case-insensitive", () => {
    const r = buildWebhookPayload("https://DISCORD.COM/api/webhooks/1/x", "hi");
    expect(r.payload).toEqual({ content: "hi" });
  });
});