import type { Locale, TimePoint } from '@wrapanything/core';

/**
 * Which year a Wrapped is about: the current one, except in January and February,
 * when people are still looking back at the year that just ended.
 */
export function wrappedYear(now = new Date()): number {
  return now.getUTCMonth() <= 1 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
}

export function inYear(date: Date | string | undefined | null, year: number): boolean {
  if (!date) return false;
  const d = typeof date === 'string' ? new Date(date) : date;
  return !Number.isNaN(d.getTime()) && d.getUTCFullYear() === year;
}

export function monthLabels(locale: Locale): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(Date.UTC(2020, m, 1))).replace('.', ''));
}

/** Buckets dates of `year` by month. */
export function byMonth(dates: (Date | string)[], year: number, locale: Locale): TimePoint[] {
  const counts = new Array<number>(12).fill(0);
  for (const raw of dates) {
    const d = typeof raw === 'string' ? new Date(raw) : raw;
    if (inYear(d, year)) counts[d.getUTCMonth()]++;
  }
  const labels = monthLabels(locale);
  return counts.map((value, i) => ({ label: labels[i], value }));
}

export function weekdayName(index: number, locale: Locale): string {
  // 2023-01-01 was a Sunday (index 0).
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2023, 0, 1 + index)),
  );
}

export function formatDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date));
}

/** Counts per weekday, Monday first (the way most of the world reads a week). */
export function byWeekday(dates: (Date | string)[], year: number, locale: Locale): TimePoint[] {
  const counts = new Array<number>(7).fill(0);
  for (const raw of dates) {
    const d = typeof raw === 'string' ? new Date(raw) : raw;
    if (inYear(d, year)) counts[(d.getUTCDay() + 6) % 7]++;
  }
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  // 2023-01-02 was a Monday.
  return counts.map((value, i) => ({ label: fmt.format(new Date(Date.UTC(2023, 0, 2 + i))).replace('.', ''), value }));
}

/** One point per day of `year` (label = ISO date), for the heatmap. */
export function byDay(dates: (Date | string)[], year: number): TimePoint[] {
  const counts = new Map<string, number>();
  for (const raw of dates) {
    const d = typeof raw === 'string' ? new Date(raw) : raw;
    if (inYear(d, year)) {
      const key = d.toISOString().slice(0, 10);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const points: TimePoint[] = [];
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 86_400_000) {
    const label = new Date(t).toISOString().slice(0, 10);
    points.push({ label, value: counts.get(label) ?? 0 });
  }
  return points;
}

/** Index of the largest value (ties → first). */
export function peakIndex(points: TimePoint[]): number {
  return points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
}
