import type { SourceDigest } from './digest';
import { CORE_STRINGS, type Locale } from './i18n';
import { INTERACTIVE_STORIES, type Story, type WrappedPlan } from './plan';

/**
 * Compiles a (sanitized) plan into A2UI v1.0 messages.
 *
 * The whole Wrapped is ONE surface:
 *   root: StoryDeck (custom container: one child at a time, autoplay, music, export)
 *     └─ one child per story, each a component of the Wrapped catalog, or a Column of
 *        basic-catalog components for freeform stories.
 *
 * Numbers and lists are not copied into the components: they are bound with `@path`
 * to the data model, which is built from the SourceDigest. The messages are what we
 * store and replay for shared links.
 */

export const A2UI_VERSION = '1.0';
export const WRAPPED_CATALOG_ID = 'https://wrapanything.app/catalogs/wrapped/v2';
export const WRAPPED_SURFACE_ID = 'wrapped';

/** Component names registered by the Angular renderer (apps/web/src/app/a2ui). */
export const WRAPPED_COMPONENTS = [
  'StoryDeck',
  'StoryCover',
  'GuessNumber',
  'BigNumber',
  'Countdown',
  'Bubbles',
  'BarTimeline',
  'Heatmap',
  'Versus',
  'Highlight',
  'PullQuote',
  'Persona',
  'SummaryCard',
] as const;

export type A2uiComponent = { id: string; component: string } & Record<string, unknown>;
export type A2uiMessage = { version: typeof A2UI_VERSION } & Record<string, unknown>;

const path = (p: string) => ({ '@path': p });

export function buildDataModel(digest: SourceDigest, locale: Locale) {
  return {
    site: digest.site,
    year: digest.year,
    url: digest.url,
    kind: digest.kind,
    confidence: CORE_STRINGS[locale].confidence[digest.confidence],
    subject: digest.subject,
    stats: Object.fromEntries(digest.stats.map((s) => [s.key, s])),
    rankings: Object.fromEntries(
      digest.rankings.map((r) => [r.key, { ...r, items: r.items.slice(0, 8).map((it, i) => ({ ...it, rank: i + 1 })) }]),
    ),
    timelines: Object.fromEntries(digest.timelines.map((t) => [t.key, t])),
    highlights: Object.fromEntries(digest.highlights.map((h) => [h.key, h])),
    quotes: Object.fromEntries(digest.quotes.map((q) => [q.key, q])),
  };
}

/**
 * Three options for the guessing game: the real value and two decoys, in an order that
 * depends on the value (stable across renders, but not always in the same position).
 */
export function guessOptions(value: number): number[] {
  // Decoys keep the same precision as the real value, so the answer never stands out
  // as the only "un-round" number.
  const int = Number.isInteger(value);
  const r = (n: number) => (int ? Math.round(n) : Math.round(n * 10) / 10);
  let low = int && value < 10 ? Math.max(0, value - 3) : r(value * 0.55);
  let high = int && value < 10 ? value + 4 : r(value * 1.7);
  if (low === value) low = r(value - 1);
  if (high === value) high = r(value + 1);
  const options = [value, low, high];
  const shift = Math.abs(Math.round(value * 10)) % 3;
  return [...options.slice(shift), ...options.slice(0, shift)];
}

function storyComponents(story: Story, id: string, digest: SourceDigest): A2uiComponent[] {
  const copy = { title: story.title, body: story.body };
  const stat = (key: string, prefix = '') => ({
    [`${prefix}value`]: path(`/stats/${key}/value`),
    [`${prefix}unit`]: path(`/stats/${key}/unit`),
    [`${prefix}label`]: path(`/stats/${key}/label`),
  });
  switch (story.type) {
    case 'cover':
      return [
        {
          id,
          component: 'StoryCover',
          ...copy,
          site: path('/site'),
          year: path('/year'),
          name: path('/subject/name'),
          handle: path('/subject/handle'),
          avatarUrl: path('/subject/avatarUrl'),
        },
      ];
    case 'guess': {
      const value = digest.stats.find((s) => s.key === story.ref)?.value ?? 0;
      return [{ id, component: 'GuessNumber', ...copy, ...stat(story.ref), options: guessOptions(value) }];
    }
    case 'bigNumber':
      return [{ id, component: 'BigNumber', ...copy, ...stat(story.ref) }];
    case 'versus':
      return [{ id, component: 'Versus', ...copy, ...stat(story.ref, 'left'), ...stat(story.ref2, 'right') }];
    case 'countdown':
    case 'bubbles':
      return [
        {
          id,
          component: story.type === 'countdown' ? 'Countdown' : 'Bubbles',
          ...copy,
          items: path(`/rankings/${story.ref}/items`),
          unit: path(`/rankings/${story.ref}/unit`),
        },
      ];
    case 'timeline':
    case 'heatmap':
      return [
        {
          id,
          component: story.type === 'timeline' ? 'BarTimeline' : 'Heatmap',
          ...copy,
          points: path(`/timelines/${story.ref}/points`),
          unit: path(`/timelines/${story.ref}/unit`),
        },
      ];
    case 'highlight':
      return [
        {
          id,
          component: 'Highlight',
          ...copy,
          itemTitle: path(`/highlights/${story.ref}/title`),
          itemBody: path(`/highlights/${story.ref}/body`),
          date: path(`/highlights/${story.ref}/date`),
          imageUrl: path(`/highlights/${story.ref}/imageUrl`),
          url: path(`/highlights/${story.ref}/url`),
        },
      ];
    case 'quote':
      return [
        { id, component: 'PullQuote', ...copy, text: path(`/quotes/${story.ref}/text`), source: path(`/quotes/${story.ref}/source`) },
      ];
    case 'persona':
      return [{ id, component: 'Persona', ...copy, emoji: story.emoji || '✨' }];
    case 'summary':
      return [
        {
          id,
          component: 'SummaryCard',
          title: story.title,
          lines: story.lines,
          name: path('/subject/name'),
          avatarUrl: path('/subject/avatarUrl'),
          site: path('/site'),
          year: path('/year'),
        },
      ];
    case 'freeform': {
      // Basic catalog: the "free" part of the mixed catalog.
      const children = [`${id}_title`, ...story.lines.map((_, i) => `${id}_l${i}`)];
      return [
        { id, component: 'Column', children, justify: 'center', align: 'stretch' },
        { id: `${id}_title`, component: 'Text', text: `## ${story.emoji ? `${story.emoji} ` : ''}${story.title}` },
        ...story.lines.map((line, i) => ({ id: `${id}_l${i}`, component: 'Text', text: `- ${line}` })),
      ];
    }
  }
}

export function compileWrapped(digest: SourceDigest, plan: WrappedPlan, locale: Locale): A2uiMessage[] {
  const storyIds = plan.stories.map((s, i) => `story_${i}_${s.type}`);
  const components: A2uiComponent[] = [
    {
      id: 'root',
      component: 'StoryDeck',
      children: storyIds,
      theme: plan.theme,
      interactive: storyIds.filter((_, i) => INTERACTIVE_STORIES.includes(plan.stories[i].type)),
      footer: path('/confidence'),
    },
    ...plan.stories.flatMap((s, i) => storyComponents(s, storyIds[i], digest)),
  ];

  return [
    {
      version: A2UI_VERSION,
      createSurface: { surfaceId: WRAPPED_SURFACE_ID, catalogId: WRAPPED_CATALOG_ID },
    },
    {
      version: A2UI_VERSION,
      updateComponents: { surfaceId: WRAPPED_SURFACE_ID, components },
    },
    {
      version: A2UI_VERSION,
      updateDataModel: { surfaceId: WRAPPED_SURFACE_ID, value: buildDataModel(digest, locale) },
    },
  ];
}
