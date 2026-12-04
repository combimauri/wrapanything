import { Injectable } from '@nestjs/common';
import {
  emptyDigest,
  toKey,
  type Locale,
  type RankingItem,
  type SourceDigest,
  type SourceKind,
  type Subject,
} from '@wrapanything/core';
import { XMLParser } from 'fast-xml-parser';
import { byDay, byMonth, byWeekday, formatDay, inYear, peakIndex, weekdayName } from '../../common/dates';
import { keywords, quotableSentences, wordCount } from '../../common/text';
import { safeFetch } from '../../common/safe-fetch';
import { AdapterNotApplicableError, type AdapterContext, type SourceAdapter } from './adapter';

/**
 * RSS / Atom based sources. Feeds are the most reliable public, structured,
 * login-free data most sites still publish:
 *  - Letterboxd:  letterboxd.com/<user>/rss/          (diary: film, rating, watched date)
 *  - Goodreads:   goodreads.com/review/list_rss/<id>  (read shelf: book, author, rating, date)
 *  - YouTube:     youtube.com/feeds/videos.xml?channel_id=…  (latest 15 videos, views)
 *  - any blog, podcast or site that advertises a feed.
 * Feeds only carry the latest N items, so the digest is marked `partial`.
 */

interface FeedItem {
  title: string;
  link?: string;
  date?: string;
  description?: string;
  categories: string[];
  raw: Record<string, unknown>;
}

interface ParsedFeed {
  title?: string;
  description?: string;
  image?: string;
  items: FeedItem[];
}

const L = {
  es: {
    films: 'Películas vistas',
    films_unit: 'películas',
    avg_rating: 'Tu nota promedio',
    rewatches: 'Películas que repetiste',
    loved: 'Películas que amaste (4★ o más)',
    meh: 'Películas que no te convencieron (2½★ o menos)',
    top_films: 'Tus mejor puntuadas',
    decades: 'Décadas que más viste',
    ratings: 'Cómo repartiste las estrellas',
    books: 'Libros leídos',
    books_unit: 'libros',
    pages: 'Páginas leídas',
    pages_unit: 'páginas',
    top_books: 'Tus libros favoritos',
    authors: 'Autores que más leíste',
    videos: 'Videos publicados',
    videos_unit: 'videos',
    views: 'Vistas de esos videos',
    views_unit: 'vistas',
    avg_views: 'Vistas por video',
    best_views: 'Vistas de tu video más visto',
    top_videos: 'Tus videos más vistos',
    posts: 'Publicaciones del año',
    posts_unit: 'publicaciones',
    words: 'Palabras en tus publicaciones',
    words_unit: 'palabras',
    avg_words: 'Palabras por publicación',
    topics: 'Tus temas',
    keywords: 'Palabras que más usaste',
    latest: 'Lo último que publicaste',
    per_month: 'Por mes',
    per_weekday: 'Por día de la semana',
    per_day: 'Por día',
    first: (title: string, date: string) => `Lo primero del año fue «${title}» (${date}).`,
    peak: (month: string, n: number) => `${month} fue tu mes más activo, con ${n}.`,
    note: 'El feed solo trae lo más reciente, así que los números pueden quedarse cortos.',
  },
  en: {
    films: 'Films watched',
    films_unit: 'films',
    avg_rating: 'Your average rating',
    rewatches: 'Films you rewatched',
    loved: 'Films you loved (4★ or more)',
    meh: 'Films that let you down (2½★ or less)',
    top_films: 'Your top rated',
    decades: 'Decades you watched most',
    ratings: 'How you handed out stars',
    books: 'Books read',
    books_unit: 'books',
    pages: 'Pages read',
    pages_unit: 'pages',
    top_books: 'Your favorite books',
    authors: 'Authors you read most',
    videos: 'Videos published',
    videos_unit: 'videos',
    views: 'Views on those videos',
    views_unit: 'views',
    avg_views: 'Views per video',
    best_views: 'Views on your top video',
    top_videos: 'Your most viewed videos',
    posts: 'Posts this year',
    posts_unit: 'posts',
    words: 'Words in your posts',
    words_unit: 'words',
    avg_words: 'Words per post',
    topics: 'Your topics',
    keywords: 'Words you used most',
    latest: 'Your latest posts',
    per_month: 'Per month',
    per_weekday: 'Per weekday',
    per_day: 'Per day',
    first: (title: string, date: string) => `Your first one of the year was “${title}” (${date}).`,
    peak: (month: string, n: number) => `${month} was your busiest month, with ${n}.`,
    note: 'Feeds only carry the most recent items, so numbers may fall short.',
  },
} satisfies Record<Locale, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  isArray: (name) => ['item', 'entry', 'category'].includes(name),
});

@Injectable()
export class FeedAdapter implements SourceAdapter {
  readonly id = 'feed';

  matches(url: URL): boolean {
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    if (host === 'letterboxd.com') return parts.length >= 1;
    if (host === 'goodreads.com') return /^\/(user\/show|review\/list(_rss)?)\/\d+/.test(url.pathname);
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      return /^\/(@[\w.-]+|channel\/UC[\w-]{22}|c\/|user\/)/.test(url.pathname) || url.pathname === '/feeds/videos.xml';
    }
    return /\.(rss|atom|xml)$|\/(feed|rss)\/?$/i.test(url.pathname);
  }

  async digest(ctx: AdapterContext): Promise<SourceDigest> {
    const host = ctx.url.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'letterboxd.com') {
      const user = ctx.url.pathname.split('/').filter(Boolean)[0];
      return this.fromFeedUrl(`https://letterboxd.com/${user}/rss/`, ctx, 'letterboxd');
    }
    if (host === 'goodreads.com') {
      const id = /\/(\d+)/.exec(ctx.url.pathname)?.[1];
      if (!id) throw new AdapterNotApplicableError();
      return this.fromFeedUrl(`https://www.goodreads.com/review/list_rss/${id}?shelf=read&per_page=100`, ctx, 'goodreads');
    }
    if (host.endsWith('youtube.com')) {
      return this.fromFeedUrl(await youtubeFeedUrl(ctx.url), ctx, 'youtube');
    }
    return this.fromFeedUrl(ctx.url.toString(), ctx, 'feed');
  }

  /** Also used by the generic adapter when a page advertises a feed. */
  async fromFeedUrl(feedUrl: string, ctx: AdapterContext, kind: SourceKind, pageSubject?: Subject): Promise<SourceDigest> {
    const res = await safeFetch(feedUrl, { accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml' });
    const feed = parseFeed(res.text);
    if (!feed || feed.items.length === 0) throw new AdapterNotApplicableError('Empty or invalid feed');

    const subject: Subject = pageSubject ?? {
      name: cleanFeedTitle(feed.title ?? ctx.url.hostname, kind),
      avatarUrl: feed.image,
      description: feed.description,
    };
    const base = emptyDigest({
      url: ctx.url.toString(),
      kind,
      adapter: kind === 'feed' ? 'rss' : kind,
      site: SITE_NAMES[kind] ?? ctx.url.hostname.replace(/^www\./, ''),
      subject,
      year: ctx.year,
      confidence: 'partial',
    });

    switch (kind) {
      case 'letterboxd':
        return letterboxd(base, feed, ctx.locale);
      case 'goodreads':
        return goodreads(base, feed, ctx.locale);
      case 'youtube':
        return youtube(base, feed, ctx.locale);
      default:
        return genericFeed(base, feed, ctx.locale);
    }
  }
}

const SITE_NAMES: Partial<Record<SourceKind, string>> = {
  letterboxd: 'Letterboxd',
  goodreads: 'Goodreads',
  youtube: 'YouTube',
};

// --------------------------------------------------------------------- parsing

export function parseFeed(xml: string): ParsedFeed | null {
  let doc: Record<string, any>;
  try {
    doc = parser.parse(xml);
  } catch {
    return null;
  }
  const channel = doc['rss']?.channel ?? doc['rdf:RDF']?.channel;
  if (channel) {
    const items = (channel.item ?? doc['rdf:RDF']?.item ?? []) as Record<string, any>[];
    return {
      title: text(channel.title),
      description: text(channel.description),
      image: text(channel.image?.url) ?? channel['itunes:image']?.['@_href'],
      items: items.map((it) => ({
        title: text(it.title) ?? '',
        link: text(it.link),
        date: text(it.pubDate) ?? text(it['dc:date']),
        description: text(it.description),
        categories: (it.category ?? []).map(text).filter(Boolean) as string[],
        raw: it,
      })),
    };
  }
  const atom = doc['feed'];
  if (atom) {
    const entries = (atom.entry ?? []) as Record<string, any>[];
    return {
      title: text(atom.title),
      description: text(atom.subtitle),
      image: text(atom.icon) ?? text(atom.logo),
      items: entries.map((e) => ({
        title: text(e.title) ?? '',
        link: [e.link].flat().find((l: any) => !l?.['@_rel'] || l['@_rel'] === 'alternate')?.['@_href'],
        date: text(e.published) ?? text(e.updated),
        description: text(e.summary) ?? text(e.content) ?? text(e['media:group']?.['media:description']),
        categories: (e.category ?? []).map((c: any) => c?.['@_term'] ?? text(c)).filter(Boolean),
        raw: e,
      })),
    };
  }
  return null;
}

function text(node: unknown): string | undefined {
  if (node == null) return undefined;
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim() || undefined;
  if (typeof node === 'object' && '#text' in (node as object)) return text((node as Record<string, unknown>)['#text']);
  return undefined;
}

function stripHtml(html = ''): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function firstImage(html = ''): string | undefined {
  return /<img[^>]+src="([^"]+)"/i.exec(html)?.[1];
}

function cleanFeedTitle(title: string, kind: SourceKind): string {
  if (kind === 'letterboxd') return title.replace(/^Letterboxd - /i, '');
  if (kind === 'goodreads') return title.replace(/'s bookshelf.*$/i, '');
  return title;
}

async function youtubeFeedUrl(url: URL): Promise<string> {
  if (url.pathname === '/feeds/videos.xml') return url.toString();
  const direct = /^\/channel\/(UC[\w-]{22})/.exec(url.pathname)?.[1];
  if (direct) return `https://www.youtube.com/feeds/videos.xml?channel_id=${direct}`;
  const page = await safeFetch(url.toString(), { maxBytes: 3_000_000 });
  const id =
    /<link rel="alternate" type="application\/rss\+xml"[^>]+channel_id=(UC[\w-]{22})/.exec(page.text)?.[1] ??
    /"(?:channelId|externalId)":"(UC[\w-]{22})"/.exec(page.text)?.[1];
  if (!id) throw new AdapterNotApplicableError('YouTube channel id not found');
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
}

function topCounts(values: string[], n = 6): RankingItem[] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, value]) => ({ label, value }));
}

function peakFact(points: { label: string; value: number }[], locale: Locale): string | undefined {
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a), points[0]);
  return peak && peak.value > 1 ? L[locale].peak(peak.label.charAt(0).toUpperCase() + peak.label.slice(1), peak.value) : undefined;
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
const pick = <T>(es: T, en: T, locale: Locale) => (locale === 'es' ? es : en);

// --------------------------------------------------------------------- per source

function letterboxd(d: SourceDigest, feed: ParsedFeed, locale: Locale): SourceDigest {
  const t = L[locale];
  const films = feed.items
    .map((it) => ({
      title: text(it.raw['letterboxd:filmTitle']) ?? it.title,
      year: Number(text(it.raw['letterboxd:filmYear'])) || undefined,
      rating: Number(text(it.raw['letterboxd:memberRating'])) || undefined,
      watched: text(it.raw['letterboxd:watchedDate']),
      rewatch: text(it.raw['letterboxd:rewatch']) === 'Yes',
      poster: firstImage(it.description),
      review: stripHtml(it.description).replace(/^Watched on [^.]+\.\s*/i, ''),
      link: it.link,
    }))
    .filter((f) => inYear(f.watched, d.year));
  if (films.length === 0) throw new AdapterNotApplicableError('No films watched this year in the feed');

  const ratings = films.map((f) => f.rating).filter((r): r is number => !!r);
  const months = byMonth(films.map((f) => f.watched!), d.year, locale);
  const first = [...films].sort((a, b) => a.watched!.localeCompare(b.watched!))[0];
  const loved = ratings.filter((r) => r >= 4).length;
  const meh = ratings.filter((r) => r <= 2.5).length;
  const average = avg(ratings);
  const years = films.map((f) => f.year).filter((y): y is number => !!y);
  const medianYear = years.sort((a, b) => a - b)[Math.floor(years.length / 2)] ?? d.year;
  const rewatches = films.filter((f) => f.rewatch).length;

  const persona =
    rewatches >= 5
      ? pick({ emoji: '🔁', title: 'Fiel a sus clásicos', body: `Repetiste ${rewatches} películas. Para qué arriesgar si ya sabes lo que te gusta.` },
             { emoji: '🔁', title: 'Comfort rewatcher', body: `You rewatched ${rewatches} films. Why gamble when you know what you love?` }, locale)
      : medianYear < 1995
        ? pick({ emoji: '📼', title: 'Arqueólogo/a del VHS', body: `La mitad de lo que viste es anterior a ${medianYear + 1}. Lo nuevo puede esperar.` },
               { emoji: '📼', title: 'VHS archaeologist', body: `Half of what you watched predates ${medianYear + 1}. New releases can wait.` }, locale)
        : average >= 3.8
          ? pick({ emoji: '🍿', title: 'Corazón de pochoclo', body: `Tu promedio es ${average}★. Te enamoras fácil y no te da vergüenza.` },
                 { emoji: '🍿', title: 'Popcorn heart', body: `Your average is ${average}★. You fall in love easily, and proudly.` }, locale)
          : average > 0 && average <= 2.8
            ? pick({ emoji: '🧐', title: 'Crítico/a implacable', body: `Promedio de ${average}★. Ganarse tus estrellas cuesta caro.` },
                   { emoji: '🧐', title: 'Ruthless critic', body: `A ${average}★ average. Your stars are hard-earned.` }, locale)
            : pick({ emoji: '🎬', title: 'Cinéfilo/a de butaca', body: `${films.length} películas y un ojo justo: ni todo te gusta, ni todo te aburre.` },
                   { emoji: '🎬', title: 'Front-row cinephile', body: `${films.length} films and a fair eye: not everything wows you, not everything bores you.` }, locale);

  const reviewQuotes = films
    .filter((f) => f.review.length >= 40 && f.review.length <= 200)
    .slice(0, 3)
    .map((f) => ({ key: toKey(`review_${f.title}`), text: f.review, source: f.title }));

  return {
    ...d,
    stats: [
      { key: 'films', label: t.films, value: films.length, unit: t.films_unit },
      { key: 'avg_rating', label: t.avg_rating, value: average, unit: '★' },
      { key: 'loved', label: t.loved, value: loved, unit: t.films_unit },
      { key: 'meh', label: t.meh, value: meh, unit: t.films_unit },
      { key: 'rewatches', label: t.rewatches, value: rewatches },
    ].filter((s) => s.value > 0),
    rankings: [
      {
        key: 'top_films',
        label: t.top_films,
        unit: '★',
        items: [...films]
          .filter((f) => f.rating)
          .sort((a, b) => b.rating! - a.rating!)
          .slice(0, 5)
          .map((f) => ({ label: f.title, sub: f.year ? String(f.year) : undefined, value: f.rating, imageUrl: f.poster, url: f.link })),
      },
      { key: 'decades', label: t.decades, unit: t.films_unit, items: topCounts(years.map((y) => `${Math.floor(y / 10) * 10}s`)) },
    ].filter((r) => r.items.length > 1),
    timelines: [
      { key: 'films_by_month', label: t.per_month, unit: t.films_unit, granularity: 'month', points: months },
      { key: 'films_by_weekday', label: t.per_weekday, unit: t.films_unit, granularity: 'weekday', points: byWeekday(films.map((f) => f.watched!), d.year, locale) },
      {
        key: 'ratings',
        label: t.ratings,
        unit: t.films_unit,
        granularity: 'bucket',
        points: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((r) => ({ label: `${r}★`, value: ratings.filter((x) => x === r).length })),
      },
    ],
    highlights: films.slice(0, 3).map((f) => ({
      key: toKey(`film_${f.title}`),
      title: f.title,
      body: [f.year, f.rating ? `${f.rating}★` : '', f.rewatch ? '🔁' : ''].filter(Boolean).join(' · '),
      date: f.watched,
      imageUrl: f.poster,
      url: f.link,
    })),
    quotes: reviewQuotes,
    persona,
    facts: [first && t.first(first.title, formatDay(first.watched!, locale)), peakFact(months, locale), t.note].filter(Boolean) as string[],
  };
}

function goodreads(d: SourceDigest, feed: ParsedFeed, locale: Locale): SourceDigest {
  const t = L[locale];
  const books = feed.items
    .map((it) => ({
      title: it.title,
      author: text(it.raw['author_name']),
      rating: Number(text(it.raw['user_rating'])) || undefined,
      read: text(it.raw['user_read_at']) ?? text(it.raw['user_date_added']),
      pages: Number(text((it.raw['book'] as Record<string, unknown> | undefined)?.['num_pages'])) || 0,
      cover: text(it.raw['book_large_image_url']) ?? text(it.raw['book_image_url']),
      link: it.link,
    }))
    .filter((b) => inYear(b.read, d.year));
  if (books.length === 0) throw new AdapterNotApplicableError('No books read this year in the feed');

  const months = byMonth(books.map((b) => new Date(b.read!)), d.year, locale);
  const pages = books.reduce((a, b) => a + b.pages, 0);
  return {
    ...d,
    stats: [
      { key: 'books', label: t.books, value: books.length, unit: t.books_unit },
      { key: 'pages', label: t.pages, value: pages, unit: t.pages_unit },
      { key: 'avg_rating', label: t.avg_rating, value: avg(books.map((b) => b.rating).filter((r): r is number => !!r)), unit: '★' },
    ].filter((s) => s.value > 0),
    rankings: [
      {
        key: 'top_books',
        label: t.top_books,
        unit: '★',
        items: [...books]
          .filter((b) => b.rating)
          .sort((a, b) => b.rating! - a.rating!)
          .slice(0, 5)
          .map((b) => ({ label: b.title, sub: b.author, value: b.rating, imageUrl: b.cover, url: b.link })),
      },
      { key: 'authors', label: t.authors, unit: t.books_unit, items: topCounts(books.map((b) => b.author ?? '')) },
    ].filter((r) => r.items.length > 1),
    timelines: [{ key: 'books_by_month', label: t.per_month, unit: t.books_unit, granularity: 'month', points: months }],
    highlights: [...books]
      .sort((a, b) => b.pages - a.pages)
      .slice(0, 2)
      .map((b) => ({ key: toKey(`book_${b.title}`), title: b.title, body: [b.author, b.pages ? `${b.pages} p.` : ''].filter(Boolean).join(' · '), imageUrl: b.cover, url: b.link })),
    persona:
      pages >= 8000
        ? pick({ emoji: '🐛', title: 'Ratón de biblioteca', body: `${pages} páginas. Tu marcapáginas pidió vacaciones.` }, { emoji: '🐛', title: 'Bookworm', body: `${pages} pages. Your bookmark asked for a vacation.` }, locale)
        : pick({ emoji: '📚', title: 'Lector/a con criterio', body: 'Pocos pero buenos: cada libro se ganó su lugar.' }, { emoji: '📚', title: 'Discerning reader', body: 'Few but good: every book earned its spot.' }, locale),
    facts: [peakFact(months, locale), t.note].filter(Boolean) as string[],
  };
}

function youtube(d: SourceDigest, feed: ParsedFeed, locale: Locale): SourceDigest {
  const t = L[locale];
  const videos = feed.items
    .map((it) => {
      const group = (it.raw['media:group'] ?? {}) as Record<string, any>;
      return {
        title: it.title,
        date: it.date,
        link: it.link,
        views: Number(group['media:community']?.['media:statistics']?.['@_views']) || 0,
        likes: Number(group['media:community']?.['media:starRating']?.['@_count']) || 0,
        thumb: group['media:thumbnail']?.['@_url'] as string | undefined,
        description: text(group['media:description']) ?? '',
      };
    })
    .filter((v) => inYear(v.date, d.year));
  if (videos.length === 0) throw new AdapterNotApplicableError('No videos this year in the feed');

  const top = [...videos].sort((a, b) => b.views - a.views);
  const totalViews = videos.reduce((a, v) => a + v.views, 0);
  const avgViews = Math.round(totalViews / videos.length);
  const weekdays = byWeekday(videos.map((v) => v.date!), d.year, locale);
  const spread = top[0] && avgViews ? top[0].views / avgViews : 1;
  return {
    ...d,
    stats: [
      { key: 'videos', label: t.videos, value: videos.length, unit: t.videos_unit },
      { key: 'views', label: t.views, value: totalViews, unit: t.views_unit },
      { key: 'avg_views', label: t.avg_views, value: avgViews, unit: t.views_unit },
      { key: 'best_views', label: t.best_views, value: top[0]?.views ?? 0, unit: t.views_unit },
    ].filter((s) => s.value > 0),
    rankings: [
      { key: 'top_videos', label: t.top_videos, unit: t.views_unit, items: top.slice(0, 5).map((v) => ({ label: v.title, value: v.views, imageUrl: v.thumb, url: v.link })) },
      { key: 'keywords', label: t.keywords, items: keywords(videos.map((v) => `${v.title} ${v.title}`).join(' '), 8) },
    ].filter((r) => r.items.length > 1),
    timelines: [
      { key: 'videos_by_month', label: t.per_month, unit: t.videos_unit, granularity: 'month', points: byMonth(videos.map((v) => v.date!), d.year, locale) },
      { key: 'videos_by_weekday', label: t.per_weekday, unit: t.videos_unit, granularity: 'weekday', points: weekdays },
    ],
    highlights: top.slice(0, 2).map((v) => ({ key: toKey(`video_${v.title}`), title: v.title, body: `${v.views.toLocaleString(locale)} ${t.views_unit}`, date: v.date?.slice(0, 10), imageUrl: v.thumb, url: v.link })),
    quotes: videos.flatMap((v) => quotableSentences(v.description, 1, v.title)).slice(0, 2),
    persona:
      spread >= 3
        ? pick({ emoji: '🚀', title: 'Cazador/a de virales', body: `Tu mejor video multiplicó por ${Math.round(spread)} tu promedio. Uno de esos rompe el algoritmo.` },
               { emoji: '🚀', title: 'Viral hunter', body: `Your top video did ${Math.round(spread)}× your average. One of those breaks the algorithm.` }, locale)
        : pick({ emoji: '🎥', title: 'Máquina de estrenos', body: `${videos.length} videos recientes con vistas parejas: tu público sabe cuándo volver.` },
               { emoji: '🎥', title: 'Premiere machine', body: `${videos.length} recent videos with steady views: your audience knows when to come back.` }, locale),
    facts: [t.note],
  };
}

function genericFeed(d: SourceDigest, feed: ParsedFeed, locale: Locale): SourceDigest {
  const t = L[locale];
  const items = feed.items.filter((it) => inYear(it.date, d.year));
  if (items.length === 0) throw new AdapterNotApplicableError('No items this year in the feed');
  const months = byMonth(items.map((it) => it.date!), d.year, locale);
  const weekdays = byWeekday(items.map((it) => it.date!), d.year, locale);
  const first = [...items].sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime())[0];
  const bodies = items.map((it) => stripHtml(it.description));
  const words = bodies.reduce((a, b) => a + wordCount(b), 0);
  const dayName = weekdayName((peakIndex(weekdays) + 1) % 7, locale);
  const weekend = weekdays[5].value + weekdays[6].value;

  return {
    ...d,
    stats: [
      { key: 'posts', label: t.posts, value: items.length, unit: t.posts_unit },
      { key: 'words', label: t.words, value: words, unit: t.words_unit },
      { key: 'avg_words', label: t.avg_words, value: Math.round(words / items.length), unit: t.words_unit },
    ].filter((s) => s.value > 0),
    rankings: [
      { key: 'topics', label: t.topics, items: topCounts(items.flatMap((it) => it.categories), 8) },
      { key: 'keywords', label: t.keywords, items: keywords(items.map((it) => `${it.title} ${it.title} ${stripHtml(it.description)}`).join(' '), 8) },
      { key: 'latest', label: t.latest, items: items.slice(0, 5).map((it) => ({ label: it.title, sub: it.date ? new Date(it.date).toISOString().slice(0, 10) : undefined, url: it.link })) },
    ].filter((r) => r.items.length > 1),
    timelines: [
      { key: 'posts_by_month', label: t.per_month, unit: t.posts_unit, granularity: 'month', points: months },
      { key: 'posts_by_weekday', label: t.per_weekday, unit: t.posts_unit, granularity: 'weekday', points: weekdays },
      { key: 'posts_daily', label: t.per_day, unit: t.posts_unit, granularity: 'day', points: byDay(items.map((it) => it.date!), d.year) },
    ],
    highlights: items.slice(0, 3).map((it) => ({
      key: toKey(`post_${it.title}`),
      title: it.title,
      body: stripHtml(it.description).slice(0, 160),
      date: it.date ? new Date(it.date).toISOString().slice(0, 10) : undefined,
      imageUrl: firstImage(it.description),
      url: it.link,
    })),
    quotes: items.flatMap((it, i) => quotableSentences(bodies[i], 1, it.title)).slice(0, 3),
    persona:
      items.length >= 100
        ? pick({ emoji: '🗞️', title: 'Imprenta humana', body: `${items.length} publicaciones. Hay diarios que publican menos.` }, { emoji: '🗞️', title: 'Human printing press', body: `${items.length} posts. Some newspapers publish less.` }, locale)
        : weekend > items.length * 0.35
          ? pick({ emoji: '☕', title: 'Escritor/a de domingo', body: 'Tus mejores ideas llegan con el café del fin de semana.' }, { emoji: '☕', title: 'Sunday writer', body: 'Your best ideas arrive with the weekend coffee.' }, locale)
          : pick({ emoji: '✍️', title: `Pluma del ${dayName}`, body: `Tu día favorito para publicar es el ${dayName}. Puntual como reloj.` },
                 { emoji: '✍️', title: `${dayName} writer`, body: `Your favorite day to publish is ${dayName}. Like clockwork.` }, locale),
    facts: [first && t.first(first.title, formatDay(new Date(first.date!).toISOString(), locale)), peakFact(months, locale), t.note].filter(Boolean) as string[],
    text: items.slice(0, 12).map((it) => `• ${it.title}: ${stripHtml(it.description).slice(0, 120)}`).join('\n'),
  };
}
