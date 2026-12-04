export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export function pickLocale(input: string | null | undefined): Locale {
  const lang = (input ?? '').toLowerCase().slice(0, 2);
  return (LOCALES as readonly string[]).includes(lang) ? (lang as Locale) : 'es';
}

/** Copy used by the deterministic planner and the compiler (not by the model). */
export const CORE_STRINGS = {
  es: {
    coverTitle: (site: string, year: number) => `Tu ${year} en ${site}`,
    coverBody: 'Esto es lo que dejaste en internet este año. Sube el volumen y toca para avanzar.',
    factsTitle: 'Datos sueltos',
    defaultPersona: { title: 'Explorador/a de internet', emoji: '🧭', body: 'Dejaste huellas en todos lados y nosotros las seguimos.' },
    summaryTitle: (year: number) => `Tu ${year}, en una tarjeta`,
    confidence: {
      exact: 'Datos exactos de la fuente',
      partial: 'Datos parciales de la fuente',
      inferred: 'Datos inferidos de la página',
    },
  },
  en: {
    coverTitle: (site: string, year: number) => `Your ${year} on ${site}`,
    coverBody: 'This is what you left on the internet this year. Turn the volume up and tap to continue.',
    factsTitle: 'Odds and ends',
    defaultPersona: { title: 'Internet explorer (the person, not the browser)', emoji: '🧭', body: 'You left footprints everywhere, and we followed them.' },
    summaryTitle: (year: number) => `Your ${year}, in one card`,
    confidence: {
      exact: 'Exact data from the source',
      partial: 'Partial data from the source',
      inferred: 'Data inferred from the page',
    },
  },
} as const;
