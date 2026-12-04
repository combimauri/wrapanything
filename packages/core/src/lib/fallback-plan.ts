import type { SourceDigest, SourceKind } from './digest';
import { CORE_STRINGS, type Locale } from './i18n';
import type { Story, StoryType, Theme, WrappedPlan } from './plan';
import { recipeFor, type Slot } from './recipes';

/**
 * Deterministic planner: the last step of the cascade. It always works, costs nothing,
 * follows the recipe of the source (so GitHub and Letterboxd tell different stories),
 * and is also used to repair or pad what a model returns (see `sanitizePlan`).
 */

const THEME_BY_KIND: Record<SourceKind, Theme> = {
  github: 'arcade',
  letterboxd: 'sunset',
  goodreads: 'citrus',
  youtube: 'candy',
  feed: 'bubblegum',
  generic: 'cosmic',
};

const story = (partial: Partial<Story> & Pick<Story, 'type'>): Story => ({
  title: '',
  body: '',
  ref: '',
  ref2: '',
  emoji: '',
  lines: [],
  ...partial,
});

type KeyKind = 'stat' | 'ranking' | 'timeline' | 'highlight' | 'quote';

const KEY_KIND: Partial<Record<StoryType, KeyKind>> = {
  guess: 'stat',
  bigNumber: 'stat',
  versus: 'stat',
  countdown: 'ranking',
  bubbles: 'ranking',
  timeline: 'timeline',
  heatmap: 'timeline',
  highlight: 'highlight',
  quote: 'quote',
};

/** Keys of the digest usable by each story type (with the minimum data that makes it worth showing). */
export function usableKeys(digest: SourceDigest, type: StoryType): string[] {
  switch (KEY_KIND[type]) {
    case 'stat':
      return digest.stats.filter((s) => s.value > 0).map((s) => s.key);
    case 'ranking':
      return digest.rankings.filter((r) => r.items.length >= (type === 'bubbles' ? 3 : 2)).map((r) => r.key);
    case 'timeline':
      return digest.timelines
        .filter((t) => (type === 'heatmap') === (t.granularity === 'day'))
        .filter((t) => t.points.filter((p) => p.value > 0).length >= (type === 'heatmap' ? 10 : 2))
        .map((t) => t.key);
    case 'highlight':
      return digest.highlights.map((h) => h.key);
    case 'quote':
      return digest.quotes.map((q) => q.key);
    default:
      return [];
  }
}

function fill(template: string, digest: SourceDigest): string {
  return template
    .replace(/\{name\}/g, digest.subject.name)
    .replace(/\{site\}/g, digest.site)
    .replace(/\{year\}/g, String(digest.year));
}

function resolve(slot: Slot, digest: SourceDigest, used: Set<string>): { ref: string; ref2: string } | null {
  const keys = usableKeys(digest, slot.type);
  const pick = (candidates?: string[], exclude?: string) => {
    if (!candidates) return '';
    for (const c of candidates) {
      if (c === '*') return keys.find((k) => !used.has(`${slot.type}:${k}`) && k !== exclude) ?? null;
      if (keys.includes(c) && !used.has(`${slot.type}:${c}`) && c !== exclude) return c;
    }
    return null;
  };
  if (!KEY_KIND[slot.type]) return { ref: '', ref2: '' };
  const ref = pick(slot.refs);
  if (!ref) return null;
  if (slot.type !== 'versus') return { ref, ref2: '' };
  const ref2 = pick(slot.refs2, ref);
  return ref2 ? { ref, ref2 } : null;
}

export function buildFallbackPlan(digest: SourceDigest, locale: Locale): WrappedPlan {
  const used = new Set<string>();
  const stories: Story[] = [];

  for (const slot of recipeFor(digest.kind)) {
    if (slot.type === 'cover') {
      stories.push(coverStory(digest, locale));
      continue;
    }
    if (slot.type === 'summary') {
      stories.push(summaryStory(digest, locale));
      continue;
    }
    if (slot.type === 'persona') {
      const p = personaStory(digest, locale);
      if (p) stories.push(p);
      continue;
    }
    if (slot.type === 'freeform') {
      if (digest.facts.length >= 2) {
        stories.push(story({ type: 'freeform', title: slot.copy?.[locale][0] ?? CORE_STRINGS[locale].factsTitle, lines: digest.facts.slice(0, 5) }));
      }
      continue;
    }
    const refs = resolve(slot, digest, used);
    if (!refs) continue;
    used.add(`${slot.type}:${refs.ref}`);
    const [title, body] = slot.copy?.[locale] ?? [labelOf(digest, refs.ref), ''];
    stories.push(story({ type: slot.type, ...refs, title: fill(title, digest), body: fill(body, digest) }));
  }

  return { theme: THEME_BY_KIND[digest.kind], stories };
}

function labelOf(digest: SourceDigest, key: string): string {
  return (
    digest.stats.find((s) => s.key === key)?.label ??
    digest.rankings.find((r) => r.key === key)?.label ??
    digest.timelines.find((t) => t.key === key)?.label ??
    ''
  );
}

export function coverStory(digest: SourceDigest, locale: Locale): Story {
  const t = CORE_STRINGS[locale];
  return story({ type: 'cover', title: t.coverTitle(digest.site, digest.year), body: t.coverBody });
}

export function personaStory(digest: SourceDigest, locale: Locale): Story | null {
  const p = digest.persona ?? CORE_STRINGS[locale].defaultPersona;
  return story({ type: 'persona', title: p.title, emoji: p.emoji, body: p.body });
}

export function summaryStory(digest: SourceDigest, locale: Locale): Story {
  const fmt = new Intl.NumberFormat(locale);
  const lines = digest.stats
    .filter((s) => s.value > 0)
    .slice(0, 3)
    .map((s) => `${fmt.format(s.value)}${s.unit ? ` ${s.unit}` : ''} · ${s.label}`);
  for (const r of digest.rankings.slice(0, 2)) {
    if (r.items[0]) lines.push(`#1 ${r.label}: ${r.items[0].label}`);
  }
  if (digest.persona) lines.push(`${digest.persona.emoji} ${digest.persona.title}`);
  return story({ type: 'summary', title: CORE_STRINGS[locale].summaryTitle(digest.year), lines: lines.slice(0, 5) });
}

/**
 * Makes any plan safe to compile: drops stories whose refs do not exist, removes
 * duplicates, keeps one persona, forces cover first and summary last, and pads short
 * plans with recipe stories so a weak model never produces a three-slide Wrapped.
 */
export function sanitizePlan(digest: SourceDigest, plan: WrappedPlan, locale: Locale): WrappedPlan {
  const seen = new Set<string>();
  const middle: Story[] = [];
  let persona = false;
  const valid = (type: StoryType, key: string) => usableKeys(digest, type).includes(key);

  for (const s of plan.stories) {
    if (s.type === 'cover' || s.type === 'summary') continue;
    if (KEY_KIND[s.type] && !valid(s.type, s.ref)) continue;
    if (s.type === 'versus' && (!valid('versus', s.ref2) || s.ref2 === s.ref)) continue;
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

  const fallback = buildFallbackPlan(digest, locale).stories.slice(1, -1);

  // Quizzes must not spoil (or contradict) their own answer: a model that writes numbers
  // into a guess/versus story gets the recipe copy instead.
  for (let i = 0; i < middle.length; i++) {
    const s = middle[i];
    if ((s.type === 'guess' || s.type === 'versus') && /\d/.test(`${s.title} ${s.body}`)) {
      const recipe = fallback.find((f) => f.type === s.type && f.ref === s.ref);
      middle[i] = { ...s, title: recipe?.title || s.title.replace(/[\d.,\s]*\d[\d.,]*/g, ' ').trim(), body: recipe?.body ?? '' };
    }
  }

  if (middle.length < 5) {
    for (const s of fallback) {
      const id = `${s.type}:${s.ref || s.title}`;
      if (seen.has(id) || (s.type === 'persona' && persona)) continue;
      seen.add(id);
      middle.push(s);
      if (middle.length >= 9) break;
    }
  }
  if (!persona) {
    const p = personaStory(digest, locale);
    if (p) middle.push(p);
  }

  const cover = plan.stories.find((s) => s.type === 'cover' && s.title) ?? coverStory(digest, locale);
  const summary = plan.stories.find((s) => s.type === 'summary' && s.lines.length > 0) ?? summaryStory(digest, locale);
  return { theme: plan.theme, stories: [cover, ...middle.slice(0, 11), summary] };
}
