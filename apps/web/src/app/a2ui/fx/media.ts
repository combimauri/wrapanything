/** Remote images go through our proxy so they can be drawn into exported PNGs. */
export function proxied(url: string | undefined | null): string {
  if (!url || !/^https?:\/\//i.test(url)) return '';
  return `/api/img?u=${encodeURIComponent(url)}`;
}

/** Formats numbers the way people say them: 1.234 / 12,5 / 1,2 M. */
export function formatNumber(value: number, locale: string, compact = false): string {
  const fmt = new Intl.NumberFormat(locale, {
    notation: compact && Math.abs(value) >= 100_000 ? 'compact' : 'standard',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 1,
  });
  return fmt.format(value);
}
