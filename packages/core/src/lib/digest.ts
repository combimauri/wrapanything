/**
 * SourceDigest: what we know about a link, normalized so every source looks the same
 * to the planner (LLM or deterministic fallback) and to the A2UI compiler.
 *
 * Adapters (GitHub, Letterboxd, Goodreads, feeds) fill it with exact numbers.
 * The generic scraper fills it with whatever it can infer from the page.
 *
 * Every number shown in a Wrapped comes from here: the model can point at a stat or a
 * ranking by its key, but never writes numbers itself.
 */

export type SourceKind =
  | 'github'
  | 'letterboxd'
  | 'goodreads'
  | 'youtube'
  | 'feed'
  | 'generic';

/** How much the numbers can be trusted; the Wrapped says so on screen. */
export type Confidence = 'exact' | 'partial' | 'inferred';

export interface Stat {
  /** Stable identifier, `[a-z0-9_]`, referenced by the plan (e.g. `commits`). */
  key: string;
  label: string;
  value: number;
  /** Unit shown after the number (e.g. "commits", "películas"). */
  unit?: string;
  /** Extra context for the model ("top 5% of the year", "vs 2025: +30%"). */
  hint?: string;
}

export interface RankingItem {
  label: string;
  /** Optional secondary line (author, year, language…). */
  sub?: string;
  value?: number;
  imageUrl?: string;
  url?: string;
}

export interface Ranking {
  key: string;
  label: string;
  /** Unit for `value` on each item (e.g. "commits", "★"). */
  unit?: string;
  items: RankingItem[];
}

export interface TimePoint {
  /** Short label for the bucket (e.g. "ene", "Jan", "W12"). */
  label: string;
  value: number;
}

/**
 * How the points of a timeline are bucketed. `day` timelines (one point per day, label =
 * ISO date) feed the heatmap story; the rest are drawn as bars.
 */
export type Granularity = 'month' | 'weekday' | 'hour' | 'day' | 'bucket';

export interface Timeline {
  key: string;
  label: string;
  unit?: string;
  granularity?: Granularity;
  points: TimePoint[];
}

/** A sentence taken verbatim from the source (never written by the model). */
export interface Quote {
  key: string;
  text: string;
  source?: string;
}

/** Archetype computed by the adapter from the data; the model may replace it with its own. */
export interface PersonaHint {
  title: string;
  emoji: string;
  body: string;
}

export interface Highlight {
  key: string;
  title: string;
  body?: string;
  date?: string;
  url?: string;
  imageUrl?: string;
}

export interface Subject {
  name: string;
  handle?: string;
  avatarUrl?: string;
  description?: string;
}

export interface SourceDigest {
  url: string;
  kind: SourceKind;
  /** Adapter id that produced it (`github`, `rss`, `generic`…). */
  adapter: string;
  /** Human name of the site ("GitHub", "Letterboxd", "example.com"). */
  site: string;
  subject: Subject;
  /** Year the Wrapped is about. */
  year: number;
  confidence: Confidence;
  stats: Stat[];
  rankings: Ranking[];
  timelines: Timeline[];
  highlights: Highlight[];
  quotes: Quote[];
  persona?: PersonaHint;
  /** Loose facts in plain text, useful for the model's copy. */
  facts: string[];
  /** Cleaned main text for generic pages, already truncated. */
  text?: string;
  fetchedAt: string;
}

/** Keys are referenced from model output and A2UI paths, so keep them boring. */
export function toKey(input: string): string {
  const key = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return key || 'item';
}

export function emptyDigest(
  partial: Pick<SourceDigest, 'url' | 'kind' | 'adapter' | 'site' | 'subject'> &
    Partial<SourceDigest>,
): SourceDigest {
  return {
    year: new Date().getFullYear(),
    confidence: 'inferred',
    stats: [],
    rankings: [],
    timelines: [],
    highlights: [],
    quotes: [],
    facts: [],
    fetchedAt: new Date().toISOString(),
    ...partial,
  };
}
