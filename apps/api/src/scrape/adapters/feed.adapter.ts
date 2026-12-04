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
import { byMonth, formatDay, inYear } from '../../common/dates';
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
    top_films: 'Tus mejor puntuadas',
    decades: 'Décadas que más viste',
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
    top_videos: 'Tus videos más vistos',
    posts: 'Publicaciones del año',
    posts_unit: 'publicaciones',
    topics: 'Tus temas',
    per_month: 'Por mes',
    first: (title: string, date: string) => `Lo primero del año fue «${title}» (${date}).`,
    peak: (month: string, n: number) => `${month} fue tu mes más activo, con ${n}.`,
    note: 'El feed solo trae lo más reciente, así que los números pueden quedarse cortos.',
  },
  en: {
    films: 'Films watched',
    films_unit: 'films',
    avg_rating: 'Your average rating',
    rewatches: 'Films you rewatched',
    top_films: 'Your top rated',
    decades: 'Decades you watched most',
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
    top_videos: 'Your most viewed videos',
    posts: 'Posts this year',
    posts_unit: 'posts',
    topics: 'Your topics',
    per_month: 'Per month',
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

function topCounts(values: string[], n = 5): RankingItem[] {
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
      link: it.link,
    }))
    .filter((f) => inYear(f.watched, d.year));
  if (films.length === 0) throw new AdapterNotApplicableError('No films watched this year in the feed');

  const ratings = films.map((f) => f.rating).filter((r): r is number => !!r);
  const months = byMonth(films.map((f) => f.watched!), d.year, locale);
  const first = [...films].sort((a, b) => a.watched!.localeCompare(b.watched!))[0];
  return {
    ...d,
    stats: [
      { key: 'films', label: t.films, value: films.length, unit: t.films_unit },
      { key: 'avg_rating', label: t.avg_rating, value: avg(ratings), unit: '★' },
      { key: 'rewatches', label: t.rewatches, value: films.filter((f) => f.rewatch).length },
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
      { key: 'decades', label: t.decades, items: topCounts(films.filter((f) => f.year).map((f) => `${Math.floor(f.year! / 10) * 10}s`)) },
    ].filter((r) => r.items.length > 1),
    timelines: [{ key: 'films_by_month', label: t.per_month, unit: t.films_unit, points: months }],
    highlights: films.slice(0, 3).map((f) => ({
      key: toKey(`film_${f.title}`),
      title: f.title,
      body: [f.year, f.rating ? `${f.rating}★` : ''].filter(Boolean).join(' · '),
      date: f.watched,
      imageUrl: f.poster,
      url: f.link,
    })),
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
  return {
    ...d,
    stats: [
      { key: 'books', label: t.books, value: books.length, unit: t.books_unit },
      { key: 'pages', label: t.pages, value: books.reduce((a, b) => a + b.pages, 0), unit: t.pages_unit },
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
    timelines: [{ key: 'books_by_month', label: t.per_month, unit: t.books_unit, points: months }],
    highlights: [...books]
      .sort((a, b) => b.pages - a.pages)
      .slice(0, 2)
      .map((b) => ({ key: toKey(`book_${b.title}`), title: b.title, body: [b.author, b.pages ? `${b.pages} p.` : ''].filter(Boolean).join(' · '), imageUrl: b.cover, url: b.link })),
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
        thumb: group['media:thumbnail']?.['@_url'] as string | undefined,
      };
    })
    .filter((v) => inYear(v.date, d.year));
  if (videos.length === 0) throw new AdapterNotApplicableError('No videos this year in the feed');

  const top = [...videos].sort((a, b) => b.views - a.views);
  return {
    ...d,
    stats: [
      { key: 'videos', label: t.videos, value: videos.length, unit: t.videos_unit },
      { key: 'views', label: t.views, value: videos.reduce((a, v) => a + v.views, 0), unit: t.views_unit },
    ].filter((s) => s.value > 0),
    rankings: [
      { key: 'top_videos', label: t.top_videos, unit: t.views_unit, items: top.slice(0, 5).map((v) => ({ label: v.title, value: v.views, imageUrl: v.thumb, url: v.link })) },
    ].filter((r) => r.items.length > 1),
    timelines: [{ key: 'videos_by_month', label: t.per_month, unit: t.videos_unit, points: byMonth(videos.map((v) => v.date!), d.year, locale) }],
    highlights: top.slice(0, 2).map((v) => ({ key: toKey(`video_${v.title}`), title: v.title, date: v.date?.slice(0, 10), imageUrl: v.thumb, url: v.link })),
    facts: [t.note],
  };
}

function genericFeed(d: SourceDigest, feed: ParsedFeed, locale: Locale): SourceDigest {
  const t = L[locale];
  const items = feed.items.filter((it) => inYear(it.date, d.year));
  if (items.length === 0) throw new AdapterNotApplicableError('No items this year in the feed');
  const months = byMonth(items.map((it) => it.date!), d.year, locale);
  const first = [...items].sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime())[0];
  return {
    ...d,
    stats: [{ key: 'posts', label: t.posts, value: items.length, unit: t.posts_unit }],
    rankings: [{ key: 'topics', label: t.topics, items: topCounts(items.flatMap((it) => it.categories)) }].filter((r) => r.items.length > 1),
    timelines: [{ key: 'posts_by_month', label: t.per_month, unit: t.posts_unit, points: months }],
    highlights: items.slice(0, 3).map((it) => ({
      key: toKey(`post_${it.title}`),
      title: it.title,
      body: stripHtml(it.description).slice(0, 180),
      date: it.date ? new Date(it.date).toISOString().slice(0, 10) : undefined,
      imageUrl: firstImage(it.description),
      url: it.link,
    })),
    facts: [first && t.first(first.title, formatDay(new Date(first.date!).toISOString(), locale)), peakFact(months, locale), t.note].filter(Boolean) as string[],
    text: items.slice(0, 12).map((it) => `• ${it.title}: ${stripHtml(it.description).slice(0, 120)}`).join('\n'),
  };
}
