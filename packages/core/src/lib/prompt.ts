import type { SourceDigest } from './digest';
import type { Locale } from './i18n';
import { STORY_TYPES } from './plan';

/**
 * The same prompt is used by every planner in the cascade (Gemini Nano in the browser,
 * open-weight models on the server), so it is written for the smallest one: short,
 * explicit rules, data as a compact list, and a hard budget on the page text.
 */

const MAX_TEXT_CHARS = 1500;
const MAX_ITEMS = 5;

const LANGUAGE: Record<Locale, string> = { es: 'español neutro', en: 'English' };

export function buildPlannerSystemPrompt(locale: Locale): string {
  return [
    'You design a "Wrapped": a year-in-review told as 6 to 9 full-screen stories, like the ones music apps make every December.',
    `Write every title, body and line in ${LANGUAGE[locale]}, in second person, warm and a bit playful. No hashtags.`,
    'Answer ONLY with JSON matching the schema.',
    '',
    'Story types:',
    '- cover: first story. Title welcomes the person to their year. ref "".',
    '- bigNumber: one stat. ref = a key from STATS. Do not repeat the number in the title.',
    '- topList: a ranking. ref = a key from RANKINGS.',
    '- timeline: activity over time. ref = a key from TIMELINES.',
    '- highlight: one memorable item. ref = a key from HIGHLIGHTS.',
    '- persona: invent a fun archetype that fits the data (title = archetype name, emoji = one emoji, body = why). ref "".',
    '- freeform: 2 to 5 short lines with curious observations from FACTS or TEXT. ref "".',
    '- summary: last story. lines = 3 to 5 short recap lines. ref "".',
    '',
    'Rules:',
    '- Start with cover, end with summary, include exactly one persona.',
    '- Only use refs that appear in the data. Never invent numbers, names or dates.',
    '- Prefer the most surprising data. Skip anything that is empty or boring.',
    '- emoji is "" unless the story is persona or you really want one.',
    '- lines is [] unless the type is freeform or summary.',
    `- type must be one of: ${STORY_TYPES.join(', ')}.`,
    '- accent: pick the color that fits the mood (ember, lagoon, orchid, lime, gold, ink).',
  ].join('\n');
}

export function buildPlannerUserPrompt(digest: SourceDigest): string {
  const out: string[] = [];
  const s = digest.subject;
  out.push(
    `SITE: ${digest.site} · SUBJECT: ${s.name}${s.handle ? ` (@${s.handle})` : ''} · YEAR: ${digest.year} · DATA: ${digest.confidence}`,
  );
  if (s.description) out.push(`ABOUT: ${clip(s.description, 200)}`);

  if (digest.stats.length) {
    out.push('', 'STATS (key: value unit — label):');
    for (const st of digest.stats) {
      out.push(
        `- ${st.key}: ${st.value}${st.unit ? ` ${st.unit}` : ''} — ${st.label}${st.hint ? ` (${st.hint})` : ''}`,
      );
    }
  }
  if (digest.rankings.length) {
    out.push('', 'RANKINGS (key: label — items):');
    for (const r of digest.rankings) {
      const items = r.items
        .slice(0, MAX_ITEMS)
        .map(
          (it, i) =>
            `${i + 1}. ${it.label}${it.sub ? ` / ${it.sub}` : ''}${it.value != null ? ` (${it.value}${r.unit ? ` ${r.unit}` : ''})` : ''}`,
        )
        .join('; ');
      out.push(`- ${r.key}: ${r.label} — ${items}`);
    }
  }
  if (digest.timelines.length) {
    out.push('', 'TIMELINES (key: label — points):');
    for (const t of digest.timelines) {
      out.push(`- ${t.key}: ${t.label} — ${t.points.map((p) => `${p.label} ${p.value}`).join(', ')}`);
    }
  }
  if (digest.highlights.length) {
    out.push('', 'HIGHLIGHTS (key: title — detail):');
    for (const h of digest.highlights.slice(0, MAX_ITEMS)) {
      out.push(`- ${h.key}: ${clip(h.title, 90)}${h.body ? ` — ${clip(h.body, 140)}` : ''}${h.date ? ` [${h.date}]` : ''}`);
    }
  }
  if (digest.facts.length) {
    out.push('', 'FACTS:');
    for (const f of digest.facts.slice(0, 8)) out.push(`- ${clip(f, 160)}`);
  }
  if (digest.text) {
    out.push('', 'TEXT (excerpt of the page):', clip(digest.text, MAX_TEXT_CHARS));
  }
  return out.join('\n');
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
