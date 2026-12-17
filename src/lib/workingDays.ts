/** UK working-day helpers. Excludes weekends; does NOT account for bank holidays — add a list if needed. */

export function addWorkingDays(date: Date, days: number): Date {
  const d = new Date(date);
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
  if (start.getTime() === end.getTime()) return 0;
  const forward = end > start;
  const [a, b] = forward ? [start, end] : [end, start];
  let count = 0;
  const d = new Date(a);
  while (d < b) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return forward ? count : -count;
}

export function calendarDaysBetween(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.floor(ms / 86400000);
}