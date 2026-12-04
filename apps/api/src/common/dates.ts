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
