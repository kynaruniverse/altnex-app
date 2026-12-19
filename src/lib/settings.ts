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