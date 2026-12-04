import { Injectable, Logger } from '@nestjs/common';
import { Readability } from '@mozilla/readability';
import { emptyDigest, toKey, type Highlight, type Locale, type PersonaHint, type SourceDigest, type Subject } from '@wrapanything/core';
import { keywords, quotableSentences, wordCount } from '../../common/text';
import { parseHTML } from 'linkedom';
import { byMonth, inYear } from '../../common/dates';
import { safeFetch } from '../../common/safe-fetch';
import { HeadlessService } from '../headless.service';
import { AdapterNotApplicableError, type AdapterContext, type SourceAdapter } from './adapter';
import { FeedAdapter } from './feed.adapter';

/**
 * Any page. Strategy, cheapest first:
 *  1. Fetch the HTML (no browser).
 *  2. If the page advertises an RSS/Atom feed with items from this year, use it: structured
 *     dates beat scraped text.
 *  3. Otherwise read metadata (Open Graph, JSON-LD), headings, dates, link lists and the
 *     main text (Readability). The model does the rest.
 *  4. If the HTML is an empty JS shell, render it with the headless browser (if enabled).
 */

const L = {
  es: {
    dated: 'Cosas fechadas este año', sections: 'Secciones', perMonth: 'Por mes', items: 'elementos', words: 'Palabras en la página',
    links: 'Enlaces', images: 'Imágenes', reading: 'Minutos de lectura', minutes: 'min', keywords: 'Palabras que más se repiten',
  },
  en: {
    dated: 'Dated items this year', sections: 'Sections', perMonth: 'Per month', items: 'items', words: 'Words on the page',
    links: 'Links', images: 'Images', reading: 'Minutes to read', minutes: 'min', keywords: 'Most repeated words',
  },
} satisfies Record<Locale, unknown>;

function genericPersona(page: PageRead, words: number, locale: Locale): PersonaHint {
  const es = locale === 'es';
  const type = page.ogType ?? '';
  if (page.isPerson || type === 'profile')
    return es
      ? { emoji: '🪪', title: 'Marca personal', body: 'Tu página habla de ti mejor que cualquier bio de 160 caracteres.' }
      : { emoji: '🪪', title: 'Personal brand', body: 'Your page speaks for you better than any 160-character bio.' };
  if (type === 'article' || words > 1500)
    return es
      ? { emoji: '📜', title: 'Narrador/a de largo aliento', body: `${words} palabras. Aquí no se viene a leer en diagonal.` }
      : { emoji: '📜', title: 'Long-form storyteller', body: `${words} words. Nobody skims here.` };
  if (page.imageCount > page.linkCount / 2 && page.imageCount > 8)
    return es
      ? { emoji: '🖼️', title: 'Galería abierta', body: `${page.imageCount} imágenes: esta página entra por los ojos.` }
      : { emoji: '🖼️', title: 'Open gallery', body: `${page.imageCount} images: this page is all about the eyes.` };
  if (page.linkCount > 80)
    return es
      ? { emoji: '🕸️', title: 'Tejedor/a de enlaces', body: `${page.linkCount} enlaces. Todos los caminos salen de aquí.` }
      : { emoji: '🕸️', title: 'Link weaver', body: `${page.linkCount} links. All roads start here.` };
  return es
    ? { emoji: '🧭', title: 'Rincón de internet', body: 'Un lugar con personalidad propia en medio del ruido.' }
    : { emoji: '🧭', title: 'Corner of the internet', body: 'A place with its own personality amid the noise.' };
}

const MAX_TEXT = 6000;

@Injectable()
export class GenericAdapter implements SourceAdapter {
  readonly id = 'generic';
  private readonly logger = new Logger(GenericAdapter.name);

  constructor(
    private readonly feeds: FeedAdapter,
    private readonly headless: HeadlessService,
  ) {}

  matches(): boolean {
    return true;
  }

  async digest(ctx: AdapterContext): Promise<SourceDigest> {
    const res = await safeFetch(ctx.url.toString());

    if (/xml|rss|atom/i.test(res.contentType) && /<(rss|feed|rdf:RDF)[\s>]/.test(res.text.slice(0, 2000))) {
      return this.feeds.fromFeedUrl(res.url, ctx, 'feed');
    }
    if (!/html/i.test(res.contentType)) throw new AdapterNotApplicableError(`Unsupported content type ${res.contentType}`);

    let html = res.text;
    let page = readPage(html, res.url);
    if (page.text.length < 200 && looksLikeJsShell(html)) {
      const rendered = await this.headless.render(res.url);
      if (rendered) {
        html = rendered;
        page = readPage(html, res.url);
      }
    }

    for (const feedUrl of page.feeds.slice(0, 2)) {
      try {
        const digest = await this.feeds.fromFeedUrl(feedUrl, ctx, 'feed', page.subject);
        return { ...digest, text: [page.text.slice(0, 1500), digest.text].filter(Boolean).join('\n\n') };
      } catch (err) {
        this.logger.debug(`Feed ${feedUrl} not usable: ${(err as Error).message}`);
      }
    }

    return this.fromPage(page, ctx);
  }

  private fromPage(page: PageRead, ctx: AdapterContext): SourceDigest {
    const t = L[ctx.locale];
    const datedThisYear = page.dates.filter((d) => inYear(d, ctx.year));
    const words = wordCount(page.text);
    const highlights: Highlight[] = page.cards.slice(0, 5).map((c) => ({ key: toKey(c.title), ...c }));

    return emptyDigest({
      url: ctx.url.toString(),
      kind: 'generic',
      adapter: this.id,
      site: page.siteName,
      year: ctx.year,
      confidence: 'inferred',
      subject: page.subject,
      stats: [
        { key: 'reading_minutes', label: t.reading, value: Math.max(1, Math.round(words / 230)), unit: t.minutes },
        { key: 'words', label: t.words, value: words },
        { key: 'links', label: t.links, value: page.linkCount },
        { key: 'images', label: t.images, value: page.imageCount },
        { key: 'dated_items', label: t.dated, value: datedThisYear.length, unit: t.items },
      ].filter((s) => s.value > 0),
      rankings: [
        { key: 'keywords', label: t.keywords, items: keywords(`${page.headings.join(' ')} ${page.headings.join(' ')} ${page.text}`, 8) },
        { key: 'sections', label: t.sections, items: page.headings.slice(0, 5).map((label) => ({ label })) },
      ].filter((r) => r.items.length >= 3),
      quotes: [
        ...(page.subject.description && page.subject.description.length >= 40
          ? [{ key: 'quote_description', text: page.subject.description, source: page.siteName }]
          : []),
        ...quotableSentences(page.text, 3, page.siteName),
      ].slice(0, 3),
      persona: genericPersona(page, words, ctx.locale),
      timelines:
        datedThisYear.length >= 3
          ? [{ key: 'items_by_month', label: t.perMonth, unit: t.items, granularity: 'month', points: byMonth(datedThisYear, ctx.year, ctx.locale) }]
          : [],
      highlights,
      facts: page.facts,
      text: page.text.slice(0, MAX_TEXT),
    });
  }
}

interface PageRead {
  siteName: string;
  subject: Subject;
  text: string;
  headings: string[];
  dates: string[];
  feeds: string[];
  cards: Omit<Highlight, 'key'>[];
  facts: string[];
  linkCount: number;
  imageCount: number;
  ogType?: string;
  isPerson: boolean;
}

export function readPage(html: string, baseUrl: string): PageRead {
  const { document } = parseHTML(html);
  const meta = (name: string) =>
    document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content')?.trim() || undefined;
  const abs = (href?: string | null) => {
    if (!href) return undefined;
    try {
      const u = new URL(href, baseUrl);
      return u.protocol.startsWith('http') ? u.toString() : undefined;
    } catch {
      return undefined;
    }
  };

  const jsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .flatMap((s) => {
      try {
        const data = JSON.parse(s.textContent ?? '');
        return [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])].flat();
      } catch {
        return [];
      }
    })
    .filter((x) => x && typeof x === 'object');
  const person = jsonLd.find((x) => ['Person', 'Organization', 'ProfilePage'].includes(String(x['@type'])));

  const host = new URL(baseUrl).hostname.replace(/^www\./, '');
  const title = meta('og:title') ?? document.querySelector('title')?.textContent?.trim() ?? host;
  const subject: Subject = {
    name: person?.name ?? person?.mainEntity?.name ?? title.split(/\s[|·–—-]\s/)[0].trim(),
    description: meta('og:description') ?? meta('description') ?? person?.description,
    avatarUrl: abs(meta('og:image') ?? person?.image?.url ?? person?.image),
  };

  // Site-wide activity feeds (recent changes, comments, history) say nothing about the page.
  const feeds = [...document.querySelectorAll('link[rel="alternate"]')]
    .filter((l) => /rss|atom/i.test(l.getAttribute('type') ?? ''))
    .filter((l) => !/special:|recent ?changes|comments|history|revisions|cambios recientes|comentarios/i.test(`${l.getAttribute('href')} ${l.getAttribute('title')}`))
    .map((l) => abs(l.getAttribute('href')))
    .filter((u): u is string => !!u);

  const dates = [
    ...[...document.querySelectorAll('time[datetime]')].map((t) => t.getAttribute('datetime') ?? ''),
    ...jsonLd.flatMap((x) => [x.datePublished, x.dateCreated, x.startDate]).filter((d): d is string => typeof d === 'string'),
  ].filter((d) => !Number.isNaN(new Date(d).getTime()));

  const headings = [...document.querySelectorAll('h1, h2, h3')]
    .map((h) => h.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter((h) => h.length > 2 && h.length < 100);

  // "Cards": repeated blocks with a link and a title (posts, projects, talks, products…).
  const cards = [...document.querySelectorAll('article, li, .card, [class*="post"], [class*="item"]')]
    .map((el) => {
      const link = el.querySelector('a[href]');
      const heading = el.querySelector('h2, h3, h4') ?? link;
      const titleText = heading?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      return {
        title: titleText,
        body: el.querySelector('p')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 180) || undefined,
        date: el.querySelector('time')?.getAttribute('datetime')?.slice(0, 10) || undefined,
        imageUrl: abs(el.querySelector('img')?.getAttribute('src')),
        url: abs(link?.getAttribute('href')),
      };
    })
    .filter((c) => c.title.length >= 12 && c.title.length <= 120 && c.url);
  const seen = new Set<string>();
  const uniqueCards = cards.filter((c) => !seen.has(c.title) && seen.add(c.title));

  const linkCount = document.querySelectorAll('a[href]').length;
  const imageCount = document.querySelectorAll('img').length;
  // Readability mutates the document, so it goes last.
  const article = new Readability(document as unknown as Document, { charThreshold: 200 }).parse();
  const text = (article?.textContent ?? document.body?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const facts = [
    meta('og:type') && `og:type ${meta('og:type')}`,
    person?.jobTitle && `${person.name}: ${person.jobTitle}`,
    ...jsonLd.filter((x) => x.aggregateRating).map((x) => `${x.name}: ${x.aggregateRating.ratingValue}/${x.aggregateRating.bestRating ?? 5}`),
  ].filter(Boolean) as string[];

  return {
    siteName: meta('og:site_name') ?? host,
    subject,
    text,
    headings,
    dates,
    feeds,
    cards: uniqueCards,
    facts,
    linkCount,
    imageCount,
    ogType: meta('og:type'),
    isPerson: !!person && ['Person', 'ProfilePage'].includes(String(person['@type'])),
  };
}

function looksLikeJsShell(html: string): boolean {
  const scripts = (html.match(/<script/gi) ?? []).length;
  return scripts >= 3 || /<div id="(root|app|__next)"><\/div>/i.test(html) || /<app-root/i.test(html);
}
