// Date helpers shared by all portal pages. Dates are 'YYYY-MM-DD' strings in Pakistan time.
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;
export function weekdayOf(isoDate: string) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}
export function niceDate(isoDate: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}
export const hm = (t: string) => t.slice(0, 5);
export function addDays(isoDate: string, n: number) {
  const d = new Date(`${isoDate}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
// The most recent date on or before `today` that falls on one of `days` (e.g. a class's timetable days)
export function lastClassDay(today: string, days: string[]) {
  for (let i = 0; i < 14; i++) { const d = addDays(today, -i); if (days.includes(weekdayOf(d))) return d; }
  return today;
}
