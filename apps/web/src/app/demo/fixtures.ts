import { emptyDigest, type SourceDigest, type TimePoint } from '@wrapanything/core';

/**
 * Fictional sample data for /demo (no network, no real people). One developer, one
 * film lover, so visitors see how different sources tell different stories.
 */

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function days(year: number, seed: number, density: number): TimePoint[] {
  const rand = rng(seed);
  const out: TimePoint[] = [];
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 86_400_000) {
    const d = new Date(t);
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const season = 0.6 + 0.4 * Math.sin((d.getUTCMonth() / 12) * Math.PI * 2);
    const active = rand() < density * season * (weekend ? 0.55 : 1);
    out.push({ label: d.toISOString().slice(0, 10), value: active ? 1 + Math.floor(rand() * 9) : 0 });
  }
  return out;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function demoDigest(kind: 'dev' | 'cine', locale: 'es' | 'en', year: number): SourceDigest {
  const es = locale === 'es';
  const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const months = Array.from({ length: 12 }, (_, m) => monthFmt.format(new Date(Date.UTC(2020, m, 1))).replace('.', ''));
  const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayFmt.format(new Date(Date.UTC(2023, 0, 2 + i))).replace('.', ''));

  if (kind === 'dev') {
    const daily = days(year, 42, 0.62);
    const byMonth = months.map((label, m) => ({ label, value: sum(daily.filter((d) => Number(d.label.slice(5, 7)) === m + 1).map((d) => d.value)) }));
    const byWeekday = weekdays.map((label, i) => ({ label, value: sum(daily.filter((d) => (new Date(d.label).getUTCDay() + 6) % 7 === i).map((d) => d.value)) }));
    const total = sum(daily.map((d) => d.value));
    return emptyDigest({
      url: 'https://example.dev/lupixel',
      kind: 'github',
      adapter: 'demo',
      site: 'GitHub',
      year,
      confidence: 'exact',
      subject: { name: 'Lu Pixel', handle: 'lupixel', description: es ? 'Hago cosas con píxeles y café.' : 'I make things with pixels and coffee.' },
      stats: [
        { key: 'contributions', label: es ? 'Contribuciones' : 'Contributions', value: total },
        { key: 'commits', label: 'Commits', value: Math.round(total * 0.72), unit: 'commits' },
        { key: 'longest_streak', label: es ? 'Racha más larga' : 'Longest streak', value: 23, unit: es ? 'días' : 'days' },
        { key: 'pull_requests', label: 'Pull requests', value: 86, unit: 'PRs' },
        { key: 'reviews', label: es ? 'Revisiones de código' : 'Code reviews', value: 131 },
      ],
      rankings: [
        { key: 'languages', label: es ? 'Tus lenguajes' : 'Your languages', unit: 'commits', items: [['TypeScript', 540], ['Rust', 210], ['Go', 160], ['CSS', 120], ['Python', 70], ['Shell', 30]].map(([label, value]) => ({ label: String(label), value: Number(value) })) },
        {
          key: 'repos',
          label: es ? 'Dónde más commiteaste' : 'Where you committed the most',
          unit: 'commits',
          items: [['lupixel/pixel-garden', 'TypeScript', 312], ['lupixel/tiny-synth', 'Rust', 188], ['lupixel/dotfiles', 'Shell', 97], ['cafe-org/menu-api', 'Go', 81], ['lupixel/blog', 'CSS', 44]].map(([label, sub, value]) => ({ label: String(label), sub: String(sub), value: Number(value) })),
        },
      ],
      timelines: [
        { key: 'contributions_by_month', label: es ? 'Por mes' : 'Per month', granularity: 'month', points: byMonth },
        { key: 'contributions_by_weekday', label: es ? 'Por día de la semana' : 'Per weekday', granularity: 'weekday', points: byWeekday },
        { key: 'contributions_daily', label: es ? 'Por día' : 'Per day', granularity: 'day', points: daily },
      ],
      highlights: [{ key: 'repo_pixel_garden', title: 'pixel-garden', body: es ? 'Un jardín que crece con cada commit · ★ 1.204 · TypeScript' : 'A garden that grows with every commit · ★ 1,204 · TypeScript', date: `${year}-03-14` }],
      persona: es
        ? { emoji: '🛡️', title: 'Guardiana del código', body: 'Revisaste 131 PRs y abriste 86. Nada entra al main sin tu visto bueno.' }
        : { emoji: '🛡️', title: 'Keeper of the code', body: 'You reviewed 131 PRs and opened 86. Nothing hits main without your blessing.' },
      facts: es ? ['Tu día más intenso fue un martes de octubre: 9 contribuciones.', 'El 18% de tu código cayó en fin de semana.'] : ['Your busiest day was an October Tuesday: 9 contributions.', '18% of your code landed on weekends.'],
    });
  }

  const ratings = [0, 1, 0, 3, 5, 11, 14, 19, 9, 6];
  return emptyDigest({
    url: 'https://example.film/lupixel',
    kind: 'letterboxd',
    adapter: 'demo',
    site: 'Letterboxd',
    year,
    confidence: 'partial',
    subject: { name: 'Lu Pixel', handle: 'lupixel' },
    stats: [
      { key: 'films', label: es ? 'Películas vistas' : 'Films watched', value: 68, unit: es ? 'películas' : 'films' },
      { key: 'avg_rating', label: es ? 'Tu nota promedio' : 'Your average rating', value: 3.6, unit: '★' },
      { key: 'loved', label: es ? 'Películas que amaste' : 'Films you loved', value: 34, unit: es ? 'películas' : 'films' },
      { key: 'meh', label: es ? 'Las que no te convencieron' : 'The ones that let you down', value: 9, unit: es ? 'películas' : 'films' },
      { key: 'rewatches', label: es ? 'Películas que repetiste' : 'Films you rewatched', value: 7 },
    ],
    rankings: [
      {
        key: 'top_films',
        label: es ? 'Tus mejor puntuadas' : 'Your top rated',
        unit: '★',
        items: [['La ballena de cristal', '1987', 5], ['Medianoche en el puerto', '2026', 5], ['Siete veranos', '2019', 4.5], ['El último faro', '1962', 4.5], ['Pixel & Pepper', '2025', 4.5]].map(([label, sub, value]) => ({ label: String(label), sub: String(sub), value: Number(value) })),
      },
      { key: 'decades', label: es ? 'Décadas que más viste' : 'Decades you watched most', unit: es ? 'películas' : 'films', items: [['2020s', 31], ['2010s', 14], ['1980s', 9], ['1990s', 7], ['1960s', 5], ['1970s', 2]].map(([label, value]) => ({ label: String(label), value: Number(value) })) },
    ],
    timelines: [
      { key: 'ratings', label: es ? 'Cómo repartiste las estrellas' : 'How you handed out stars', granularity: 'bucket', points: ratings.map((value, i) => ({ label: `${(i + 1) / 2}★`, value })) },
      { key: 'films_by_weekday', label: es ? 'Por día de la semana' : 'Per weekday', granularity: 'weekday', points: weekdays.map((label, i) => ({ label, value: [6, 4, 7, 5, 14, 18, 14][i] })) },
      { key: 'films_by_month', label: es ? 'Por mes' : 'Per month', granularity: 'month', points: months.map((label, i) => ({ label, value: [4, 5, 3, 6, 7, 4, 9, 8, 5, 6, 7, 4][i] })) },
    ],
    highlights: [{ key: 'film_medianoche', title: es ? 'Medianoche en el puerto' : 'Midnight at the Harbor', body: '2026 · 5★ · 🔁', date: `${year}-08-21` }],
    quotes: [{ key: 'review_ballena', text: es ? 'La vi tres veces y las tres veces lloré en la misma escena. No me arrepiento de nada.' : 'I watched it three times and cried at the same scene every time. No regrets.', source: es ? 'La ballena de cristal' : 'The Glass Whale' }],
    persona: es
      ? { emoji: '🍿', title: 'Corazón de pochoclo', body: 'Tu promedio es 3,6★ y amaste la mitad de lo que viste. Te enamoras fácil y sin vergüenza.' }
      : { emoji: '🍿', title: 'Popcorn heart', body: 'A 3.6★ average and you loved half of what you watched. You fall in love easily, and proudly.' },
    facts: [],
  });
}
