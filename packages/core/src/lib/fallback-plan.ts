import type { SourceDigest, SourceKind } from './digest';
import { CORE_STRINGS, type Locale } from './i18n';
import type { Accent, Story, WrappedPlan } from './plan';

/**
 * Deterministic planner: the last step of the cascade. It always works, costs nothing,
 * and is also used to repair or pad what a model returns (see `sanitizePlan`).
 */

const ACCENT_BY_KIND: Record<SourceKind, Accent> = {
  github: 'lagoon',
  letterboxd: 'ember',
  goodreads: 'gold',
  youtube: 'ember',
  feed: 'orchid',
  generic: 'ink',
};

const story = (partial: Partial<Story> & Pick<Story, 'type'>): Story => ({
  title: '',
  body: '',
  ref: '',
  emoji: '',
  lines: [],
  ...partial,
});

export function buildFallbackPlan(digest: SourceDigest, locale: Locale): WrappedPlan {
  const t = CORE_STRINGS[locale];
  const stories: Story[] = [coverStory(digest, locale)];

  digest.stats.slice(0, 3).forEach((st, i) => {
    stories.push(story({ type: 'bigNumber', ref: st.key, title: t.statTitles[i % t.statTitles.length], body: st.hint ?? t.statBody }));
  });
  for (const r of digest.rankings.filter((r) => r.items.length >= 2).slice(0, 2)) {
    stories.push(story({ type: 'topList', ref: r.key, title: t.rankingTitle(r.label), body: t.rankingBody }));
  }
  const timeline = digest.timelines.find((tl) => tl.points.filter((p) => p.value > 0).length >= 3);
  if (timeline) {
    stories.push(story({ type: 'timeline', ref: timeline.key, title: timeline.label, body: t.timelineBody }));
  }
  for (const h of digest.highlights.slice(0, 2)) {
    stories.push(story({ type: 'highlight', ref: h.key, title: t.highlightTitle, body: '' }));
  }
  if (digest.facts.length >= 2) {
    stories.push(story({ type: 'freeform', title: t.factsTitle, lines: digest.facts.slice(0, 5) }));
  }
  stories.push(summaryStory(digest, locale));

  return { accent: ACCENT_BY_KIND[digest.kind], stories };
}

export function coverStory(digest: SourceDigest, locale: Locale): Story {
  const t = CORE_STRINGS[locale];
  return story({ type: 'cover', title: t.coverTitle(digest.site, digest.year), body: t.coverBody });
}

export function summaryStory(digest: SourceDigest, locale: Locale): Story {
  const fmt = new Intl.NumberFormat(locale);
  const lines = digest.stats
    .slice(0, 3)
    .map((s) => `${fmt.format(s.value)}${s.unit ? ` ${s.unit}` : ''} · ${s.label}`);
  for (const r of digest.rankings.slice(0, 2)) {
    if (r.items[0]) lines.push(`#1 ${r.label}: ${r.items[0].label}`);
  }
  return story({ type: 'summary', title: CORE_STRINGS[locale].summaryTitle(digest.year), lines: lines.slice(0, 5) });
}

/**
 * Makes any plan safe to compile: drops stories whose ref does not exist, removes
 * duplicates, forces cover first and summary last, and pads short plans with the
 * deterministic stories so a weak model never produces a two-slide Wrapped.
 */
export function sanitizePlan(digest: SourceDigest, plan: WrappedPlan, locale: Locale): WrappedPlan {
  const keys = {
    bigNumber: new Set(digest.stats.map((s) => s.key)),
    topList: new Set(digest.rankings.map((r) => r.key)),
    timeline: new Set(digest.timelines.map((t) => t.key)),
    highlight: new Set(digest.highlights.map((h) => h.key)),
  };
  const seen = new Set<string>();
  const middle: Story[] = [];
  let persona = false;

  for (const s of plan.stories) {
    if (s.type === 'cover' || s.type === 'summary') continue;
    if (s.type in keys && !keys[s.type as keyof typeof keys].has(s.ref)) continue;
    if (s.type === 'persona') {
      if (persona || !s.title) continue;
      persona = true;
    }
    if (s.type === 'freeform' && s.lines.length === 0) continue;
    const id = `${s.type}:${s.ref || s.title}`;
    if (seen.has(id)) continue;
    seen.add(id);
    middle.push(s);
  }

  if (middle.length < 4) {
    const fallback = buildFallbackPlan(digest, locale).stories.slice(1, -1);
    for (const s of fallback) {
      const id = `${s.type}:${s.ref || s.title}`;
      if (!seen.has(id) && middle.length < 8) {
        seen.add(id);
        middle.push(s);
      }
    }
  }

  const cover = plan.stories.find((s) => s.type === 'cover' && s.title) ?? coverStory(digest, locale);
  const modelSummary = plan.stories.find((s) => s.type === 'summary' && s.lines.length > 0);
  const summary = modelSummary ?? summaryStory(digest, locale);

  return { accent: plan.accent, stories: [cover, ...middle.slice(0, 10), summary] };
}
