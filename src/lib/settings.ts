"use client";

export type LlmProvider = "none" | "anthropic" | "openai";

export interface AltnexSettings {
  workspaceId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  streetManagerKey: string;
  streetManagerSecret: string;
  streetManagerBaseUrl: string;
  llmProvider: LlmProvider;
  llmApiKey: string;
  llmModel: string;
}

const KEY = "altnex.settings.v1";

export const DEFAULT_SETTINGS: AltnexSettings = {
  workspaceId: "main",
  supabaseUrl: "",
  supabaseAnonKey: "",
  streetManagerKey: "",
  streetManagerSecret: "",
  streetManagerBaseUrl: "",
  llmProvider: "none",
  llmApiKey: "",
  llmModel: "",
};

export function loadSettings(): AltnexSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AltnexSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export function clearSettings() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY);
}

export function getWorkspaceId(): string {
  const id = (loadSettings().workspaceId || "main").trim();
  return id || "main";
}

export function getSupabaseConfig(): { url: string; anonKey: string; workspaceId: string } | null {
  const s = loadSettings();
  const url = (s.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const anonKey = (s.supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  const workspaceId = getWorkspaceId();
  if (!url || !anonKey) return null;
  return { url, anonKey, workspaceId };
}

export interface SetupLinkInputs {
  workspaceId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  baseUrl?: string;
}

export function buildSetupLink(opts: SetupLinkInputs): string {
  const base = opts.baseUrl ?? (typeof window !== "undefined" ? window.location.origin : "");
  const params = new URLSearchParams();
  if (opts.workspaceId.trim()) params.set("ws", opts.workspaceId.trim());
  if (opts.supabaseUrl.trim()) params.set("url", opts.supabaseUrl.trim());
  if (opts.supabaseAnonKey.trim()) params.set("key", opts.supabaseAnonKey.trim());
  return `${base.replace(/\/$/, "")}/settings#${params.toString()}`;
}

export interface ParsedSetup {
  workspaceId?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export function parseSetupParams(search: string): ParsedSetup {
  if (!search) return {};
  const trimmed = search.startsWith("?") || search.startsWith("#") ? search.slice(1) : search;
  const params = new URLSearchParams(trimmed);
  const out: ParsedSetup = {};
  const ws = params.get("ws");
  const url = params.get("url");
  const key = params.get("key");
  if (ws) out.workspaceId = ws;
  if (url) out.supabaseUrl = url;
  if (key) out.supabaseAnonKey = key;
  return out;
}