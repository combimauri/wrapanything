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
    coverBody: 'Esto es lo que dejaste en internet este año. Toca para avanzar.',
    statTitles: ['Ni más ni menos', 'Para que conste', 'Así se ve tu año'],
    statBody: '',
    rankingTitle: (label: string) => label,
    rankingBody: 'Tu podio del año.',
    timelineBody: 'Así se repartió tu año.',
    highlightTitle: 'Un momento del año',
    factsTitle: 'Datos sueltos',
    summaryTitle: (year: number) => `Tu ${year}, en una tarjeta`,
    confidence: {
      exact: 'Datos exactos de la fuente',
      partial: 'Datos parciales de la fuente',
      inferred: 'Datos inferidos de la página',
    },
  },
  en: {
    coverTitle: (site: string, year: number) => `Your ${year} on ${site}`,
    coverBody: 'This is what you left on the internet this year. Tap to continue.',
    statTitles: ['No more, no less', 'For the record', 'This is your year'],
    statBody: '',
    rankingTitle: (label: string) => label,
    rankingBody: 'Your podium of the year.',
    timelineBody: 'How your year was spread out.',
    highlightTitle: 'A moment of the year',
    factsTitle: 'Odds and ends',
    summaryTitle: (year: number) => `Your ${year}, in one card`,
    confidence: {
      exact: 'Exact data from the source',
      partial: 'Partial data from the source',
      inferred: 'Data inferred from the page',
    },
  },
} as const;
