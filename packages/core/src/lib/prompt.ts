import type { SourceDigest } from './digest';
import { buildFallbackPlan } from './fallback-plan';
import type { Locale } from './i18n';
import { STORY_TYPES, THEMES } from './plan';

/**
 * The same prompt is used by every planner in the cascade (Gemini Nano in the browser,
 * open-weight models on the server), so it is written for the smallest one: short,
 * explicit rules, data as a compact list, a suggested outline to start from, and a hard
 * budget on the page text.
 */

const MAX_TEXT_CHARS = 1200;
const MAX_ITEMS = 5;

const LANGUAGE: Record<Locale, string> = { es: 'español neutro (latinoamericano)', en: 'English' };

export function buildPlannerSystemPrompt(locale: Locale): string {
  return [
    'You are the head writer of a "Wrapped": a year-in-review told as 8 to 11 full-screen, playful stories, like the ones music apps make every December.',
    `Write every title, body and line in ${LANGUAGE[locale]}, in second person, witty, warm and specific to the data. Short sentences. No hashtags.`,
    'Answer ONLY with JSON matching the schema.',
    '',
    'Story types (ref/ref2 must be keys from the data):',
    '- cover: first story, welcomes the person to their year.',
    '- guess: interactive quiz. ref = STATS key. Title asks the person to guess the number (they pick among 3 options).',
    '- bigNumber: one stat shown huge. ref = STATS key. Do not repeat the number in the title.',
    '- versus: interactive. ref and ref2 = two STATS keys to compare; the title asks which one won.',
    '- countdown: interactive top 5 revealed from #5 to #1. ref = RANKINGS key.',
    '- bubbles: interactive bubble cloud of a ranking. ref = RANKINGS key.',
    '- timeline: bar chart. ref = TIMELINES key (not daily).',
    '- heatmap: calendar of every day of the year. ref = a DAILY TIMELINES key.',
    '- highlight: one memorable item as a card. ref = HIGHLIGHTS key.',
    '- quote: a sentence taken from the source. ref = QUOTES key. Title introduces it.',
    '- persona: invent a funny archetype that fits the data (title = archetype name, emoji = one emoji, body = why, citing the data). Scratch-card reveal.',
    '- freeform: 2 to 5 short lines with curious observations from FACTS or TEXT.',
    '- summary: last story. lines = 3 to 5 short recap lines.',
    '',
    'Rules:',
    '- Start with cover, end with summary, include exactly one persona and at least two interactive stories (guess, versus, countdown, bubbles).',
    '- Start from the SUGGESTED OUTLINE: keep its structure unless the data clearly calls for something better, and rewrite every title and body with more personality.',
    '- Only use refs that appear in the data. Never invent numbers, names or dates.',
    '- guess and versus are quizzes: their title and body must not contain any number or reveal the answer.',
    '- Unused fields: ref "", ref2 "", emoji "", lines [].',
    `- type is one of: ${STORY_TYPES.join(', ')}.`,
    `- theme is one of: ${THEMES.join(', ')} (pick the one that fits the mood).`,
  ].join('\n');
}

export function buildPlannerUserPrompt(digest: SourceDigest, locale: Locale = 'es'): string {
  const out: string[] = [];
  const s = digest.subject;
  out.push(
    `SITE: ${digest.site} (${digest.kind}) · SUBJECT: ${s.name}${s.handle ? ` (@${s.handle})` : ''} · YEAR: ${digest.year} · DATA: ${digest.confidence}`,
  );
  if (s.description) out.push(`ABOUT: ${clip(s.description, 200)}`);

  if (digest.stats.length) {
    out.push('', 'STATS (key: value unit — label):');
    for (const st of digest.stats) {
      out.push(`- ${st.key}: ${st.value}${st.unit ? ` ${st.unit}` : ''} — ${st.label}${st.hint ? ` (${st.hint})` : ''}`);
    }
  }
  if (digest.rankings.length) {
    out.push('', 'RANKINGS (key: label — items):');
    for (const r of digest.rankings) {
      const items = r.items
        .slice(0, MAX_ITEMS)
        .map((it, i) => `${i + 1}. ${clip(it.label, 50)}${it.sub ? ` / ${it.sub}` : ''}${it.value != null ? ` (${it.value}${r.unit ? ` ${r.unit}` : ''})` : ''}`)
        .join('; ');
      out.push(`- ${r.key}: ${r.label} — ${items}`);
    }
  }
  const daily = digest.timelines.filter((t) => t.granularity === 'day');
  const bars = digest.timelines.filter((t) => t.granularity !== 'day');
  if (bars.length) {
    out.push('', 'TIMELINES (key: label — points):');
    for (const t of bars) out.push(`- ${t.key}: ${t.label} — ${t.points.map((p) => `${p.label} ${p.value}`).join(', ')}`);
  }
  if (daily.length) {
    out.push('', 'DAILY TIMELINES (key: label — summary):');
    for (const t of daily) {
      const active = t.points.filter((p) => p.value > 0);
      const max = active.reduce((a, b) => (b.value > a.value ? b : a), active[0]);
      out.push(`- ${t.key}: ${t.label} — ${active.length} active days${max ? `, max ${max.value} on ${max.label}` : ''}`);
    }
  }
  if (digest.highlights.length) {
    out.push('', 'HIGHLIGHTS (key: title — detail):');
    for (const h of digest.highlights.slice(0, MAX_ITEMS)) {
      out.push(`- ${h.key}: ${clip(h.title, 90)}${h.body ? ` — ${clip(h.body, 120)}` : ''}${h.date ? ` [${h.date}]` : ''}`);
    }
  }
  if (digest.quotes.length) {
    out.push('', 'QUOTES (key: text):');
    for (const q of digest.quotes.slice(0, 3)) out.push(`- ${q.key}: "${clip(q.text, 160)}"`);
  }
  if (digest.persona) out.push('', `PERSONA HINT (improve it): ${digest.persona.emoji} ${digest.persona.title} — ${digest.persona.body}`);
  if (digest.facts.length) {
    out.push('', 'FACTS:');
    for (const f of digest.facts.slice(0, 8)) out.push(`- ${clip(f, 160)}`);
  }
  if (digest.text) out.push('', 'TEXT (excerpt of the page):', clip(digest.text, MAX_TEXT_CHARS));

  const outline = buildFallbackPlan(digest, locale);
  out.push('', `SUGGESTED OUTLINE (theme ${outline.theme}):`);
  for (const st of outline.stories) {
    out.push(`- ${st.type}${st.ref ? ` ref=${st.ref}` : ''}${st.ref2 ? ` ref2=${st.ref2}` : ''}${st.title ? ` — "${st.title}"` : ''}`);
  }
  return out.join('\n');
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
