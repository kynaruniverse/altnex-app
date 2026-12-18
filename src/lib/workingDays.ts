/** UK working-day helpers. Excludes weekends; does NOT account for bank holidays — add a list if needed. */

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
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) added++;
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
    const dow = new Date(cur).getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return forward ? count : -count;
}

export function calendarDaysBetween(start: Date, end: Date): number {
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((b - a) / 86400000);
}