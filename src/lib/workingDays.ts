/** UK working-day helpers. Excludes weekends and UK bank holidays. */

// England & Wales only (Scotland and NI differ). Covers 2026-2027: extend this list
// before 2028, or deadlines will silently revert to weekends-only.
const UK_BANK_HOLIDAYS = new Set<string>([
  // 2026
  "2026-01-01",
  "2026-04-03",
  "2026-04-06",
  "2026-05-04",
  "2026-05-25",
  "2026-08-31",
  "2026-12-25",
  "2026-12-28",
  // 2027
  "2027-01-01",
  "2027-03-26",
  "2027-03-29",
  "2027-05-03",
  "2027-05-31",
  "2027-08-30",
  "2027-12-27",
  "2027-12-28",
]);

function isoDateLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isWorkingDayLocal(d: Date): boolean {
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !UK_BANK_HOLIDAYS.has(isoDateLocal(d));
}

function isWorkingDayUTC(utcMs: number): boolean {
  const d = new Date(utcMs);
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  return !UK_BANK_HOLIDAYS.has(iso);
}

export function parseDateOnly(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayDateOnly(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function addWorkingDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let added = 0;
  const sign = days < 0 ? -1 : 1;
  const abs = Math.abs(days);
  while (added < abs) {
    d.setDate(d.getDate() + sign);
    if (isWorkingDayLocal(d)) added++;
  }
  return d;
}

export function workingDaysBetween(start: Date, end: Date): number {
  const s = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const e = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  if (s === e) return 0;
  const forward = e > s;
  let cur = forward ? s : e;
  const target = forward ? e : s;
  let count = 0;
  while (cur < target) {
    cur += 86400000;
    if (isWorkingDayUTC(cur)) count++;
  }
  return forward ? count : -count;
}

export function calendarDaysBetween(start: Date, end: Date): number {
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((b - a) / 86400000);
}