"use client";

const KEY = "altnex._intros.v1";

function loadDismissed(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveDismissed(map: Record<string, boolean>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {}
}

export function isPageIntroDismissed(pageKey: string): boolean {
  const map = loadDismissed();
  return map[pageKey] === true;
}

export function dismissPageIntro(pageKey: string): void {
  const map = loadDismissed();
  map[pageKey] = true;
  saveDismissed(map);
}