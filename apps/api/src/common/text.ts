import { toKey, type Quote, type RankingItem } from '@wrapanything/core';

/**
 * Tiny text toolkit for pages without structured data: keyword ranking (with Spanish and
 * English stop words) and quotable sentences.
 */

const STOP = new Set(
  `a al algo algunas algunos ante antes aquí así aun aunque bajo bien cada casi como con contra cual cuales cuando de del desde donde dos e el ella ellas ellos en entre era eran es esa esas ese eso esos esta está están estas este esto estos fue fueron ha han hasta hay la las le les lo los más me mi mis mucho muy nada ni no nos nosotros o os otra otras otro otros para pero poco por porque que quien se sea según ser si sí sin sobre solo son su sus también tan tanto te tiene tienen todo todos tu tus un una uno unos usted y ya yo
  about above after again all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them then there these they this those through to too under until up very was we were what when where which while who whom why will with you your yours
  com www http https html nbsp amp quot new one get like use using used via see read more`.split(/\s+/),
);

export function keywords(text: string, n = 8): RankingItem[] {
  const counts = new Map<string, { label: string; value: number }>();
  for (const raw of text.toLowerCase().match(/[\p{L}][\p{L}\p{N}+#.-]{2,}/gu) ?? []) {
    const word = raw.replace(/[.-]+$/, '');
    if (word.length < 4 || STOP.has(word) || /^\d/.test(word)) continue;
    const entry = counts.get(word) ?? { label: word, value: 0 };
    entry.value++;
    counts.set(word, entry);
  }
  return [...counts.values()]
    .filter((e) => e.value >= 2)
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

/** Sentences that read well on a story: complete, not too short, no URLs or code. */
export function quotableSentences(text: string, n = 3, source?: string): Quote[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?¡¿…])\s+(?=[\p{Lu}¿¡"“])/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 50 && s.length <= 170 && !/https?:|www\.|[{}<>=;]|\|/.test(s) && /[.!?]$/.test(s) && !/(\.\.\.|…)$/.test(s));
  const seen = new Set<string>();
  return sentences
    .filter((s) => !seen.has(s) && seen.add(s))
    .slice(0, n)
    .map((text) => ({ key: toKey(`quote_${text.slice(0, 24)}`), text, source }));
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
