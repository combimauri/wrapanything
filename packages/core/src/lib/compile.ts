import type { SourceDigest } from './digest';
import { CORE_STRINGS, type Locale } from './i18n';
import type { Story, WrappedPlan } from './plan';

/**
 * Compiles a (sanitized) plan into A2UI v1.0 messages.
 *
 * The whole Wrapped is ONE surface:
 *   root: StoryDeck (custom container that shows one child at a time)
 *     └─ one child per story, each a component of the Wrapped catalog
 *        (StoryCover, BigNumber, TopList, BarTimeline, Highlight, Persona, SummaryCard)
 *        or a Column of basic-catalog components for freeform stories.
 *
 * Numbers and lists are not copied into the components: they are bound with `@path`
 * to the data model, which is built from the SourceDigest. The messages are what we
 * store and replay for shared links, so the renderer is the only thing that has to
 * know how a story looks.
 */

export const A2UI_VERSION = '1.0';
export const WRAPPED_CATALOG_ID = 'https://wrapanything.app/catalogs/wrapped/v1';
export const WRAPPED_SURFACE_ID = 'wrapped';

/** Component names registered by the Angular renderer (apps/web/src/app/a2ui). */
export const WRAPPED_COMPONENTS = [
  'StoryDeck',
  'StoryCover',
  'BigNumber',
  'TopList',
  'BarTimeline',
  'Highlight',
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
    confidence: CORE_STRINGS[locale].confidence[digest.confidence],
    subject: digest.subject,
    stats: Object.fromEntries(digest.stats.map((s) => [s.key, s])),
    rankings: Object.fromEntries(
      digest.rankings.map((r) => [r.key, { ...r, items: r.items.slice(0, 5).map((it, i) => ({ ...it, rank: i + 1 })) }]),
    ),
    timelines: Object.fromEntries(digest.timelines.map((t) => [t.key, t])),
    highlights: Object.fromEntries(digest.highlights.map((h) => [h.key, h])),
  };
}

function storyComponents(story: Story, id: string): A2uiComponent[] {
  const copy = { title: story.title, body: story.body };
  switch (story.type) {
    case 'cover':
      return [
        {
          id,
          component: 'StoryCover',
          ...copy,
          eyebrow: path('/site'),
          year: path('/year'),
          name: path('/subject/name'),
          avatarUrl: path('/subject/avatarUrl'),
        },
      ];
    case 'bigNumber':
      return [
        {
          id,
          component: 'BigNumber',
          ...copy,
          value: path(`/stats/${story.ref}/value`),
          unit: path(`/stats/${story.ref}/unit`),
          label: path(`/stats/${story.ref}/label`),
        },
      ];
    case 'topList':
      return [
        {
          id,
          component: 'TopList',
          ...copy,
          items: path(`/rankings/${story.ref}/items`),
          unit: path(`/rankings/${story.ref}/unit`),
        },
      ];
    case 'timeline':
      return [
        {
          id,
          component: 'BarTimeline',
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
        },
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
  const storyIds = plan.stories.map((_, i) => `story_${i}`);
  const components: A2uiComponent[] = [
    {
      id: 'root',
      component: 'StoryDeck',
      children: storyIds,
      accent: plan.accent,
      footer: path('/confidence'),
    },
    ...plan.stories.flatMap((s, i) => storyComponents(s, storyIds[i])),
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
