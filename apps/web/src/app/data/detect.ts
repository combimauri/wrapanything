import type { SourceKind } from '@wrapanything/core';

export interface DetectedSource {
  kind: SourceKind;
  name: string;
  emoji: string;
}

/** Client-side guess of the source, only for UI flavor (the API decides for real). */
export function detectSource(raw: string): DetectedSource | null {
  const text = raw.trim().toLowerCase();
  if (!/[a-z0-9-]+\.[a-z]{2,}/.test(text)) return null;
  if (/(^|\/\/|\.)github\.com\/[\w-]+/.test(text)) return { kind: 'github', name: 'GitHub', emoji: '🐙' };
  if (/letterboxd\.com\/[\w-]+/.test(text)) return { kind: 'letterboxd', name: 'Letterboxd', emoji: '🎬' };
  if (/goodreads\.com\//.test(text)) return { kind: 'goodreads', name: 'Goodreads', emoji: '📚' };
  if (/youtube\.com\/(@|channel\/|c\/|user\/)/.test(text)) return { kind: 'youtube', name: 'YouTube', emoji: '▶️' };
  if (/(\.xml|\.rss|\/feed\/?|\/rss\/?)$/.test(text)) return { kind: 'feed', name: 'RSS', emoji: '📡' };
  const host = text.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  return { kind: 'generic', name: host, emoji: '🌐' };
}
