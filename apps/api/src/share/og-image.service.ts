import { Injectable, Logger } from '@nestjs/common';
import { Resvg } from '@resvg/resvg-js';
import { THEME_TONES, THEMES, type A2uiMessage, type Theme, type Tone } from '@wrapanything/core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import { safeFetch } from '../common/safe-fetch';
import { TtlCache } from '../common/ttl-cache';
import type { StoredWrap } from '../wraps/wraps.service';

/**
 * Share thumbnails (1200×630 PNG) for /s/:slug: what WhatsApp, X, LinkedIn, Slack…
 * show when someone pastes a Wrapped link. Drawn from the stored A2UI messages (theme,
 * subject, top stats, persona) with Satori (layout → SVG) and resvg (SVG → PNG), so
 * every Wrapped gets its own card in its own colors.
 */

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): Node => ({
  type,
  props: { style: { display: 'flex', ...style }, children, ...extra },
});

interface CardData {
  theme: Theme;
  locale: string;
  site: string;
  year: number;
  name: string;
  handle?: string;
  avatar?: string;
  stats: { value: string; label: string }[];
  persona?: { title: string; emoji: string };
}

const W = 1200;
const H = 630;
const PAD_X = 64;
const PAD_Y = 52;
const LEFT = 620;
const GAP = 36;
const RIGHT = W - PAD_X * 2 - LEFT - GAP;
/** The fonts have no ★; the emoji version is drawn from Twemoji instead. */
const star = (s: string) => s.replace(/★/g, '⭐');

@Injectable()
export class OgImageService {
  private readonly logger = new Logger(OgImageService.name);
  private readonly cache = new TtlCache<Buffer>(24 * 60 * 60_000, 200);
  private readonly emojiCache = new Map<string, string | null>();
  private fonts?: { name: string; data: Buffer; weight: 700 | 800; style: 'normal' }[];

  async render(wrap: StoredWrap): Promise<Buffer> {
    const hit = this.cache.get(wrap.slug);
    if (hit) return hit;
    const data = await this.extract(wrap);
    const svg = await satori(this.card(data) as never, {
      width: W,
      height: H,
      fonts: this.loadFonts(),
      loadAdditionalAsset: async (code, segment) => (code === 'emoji' ? (await this.emoji(segment)) ?? '' : ''),
    });
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
    this.cache.set(wrap.slug, png);
    return png;
  }

  // ------------------------------------------------------------------ data

  private async extract(wrap: StoredWrap): Promise<CardData> {
    const components = (wrap.messages.find((m) => m['updateComponents'])?.['updateComponents'] as { components?: Record<string, unknown>[] })?.components ?? [];
    const model = (wrap.messages.find((m: A2uiMessage) => m['updateDataModel'])?.['updateDataModel'] as { value?: Record<string, any> })?.value ?? {};
    const root = components.find((c) => c['id'] === 'root');
    const persona = components.find((c) => c['component'] === 'Persona');
    const theme = (THEMES as readonly string[]).includes(String(root?.['theme'])) ? (root!['theme'] as Theme) : 'sunset';
    const fmt = new Intl.NumberFormat(wrap.locale, { notation: 'compact', maximumFractionDigits: 1 });
    // Postgres jsonb reorders object keys, so "the first three stats" means nothing here.
    // Use the stats the Wrapped itself features (guess / big number / versus, in story
    // order), then fill with the largest remaining ones.
    const all = (model['stats'] ?? {}) as Record<string, { value: number; label: string; unit?: string }>;
    const featured = components
      .filter((c) => ['GuessNumber', 'BigNumber', 'Versus'].includes(String(c['component'])))
      .flatMap((c) => ['value', 'leftvalue', 'rightvalue'].map((k) => (c[k] as { '@path'?: string } | undefined)?.['@path']))
      .map((path) => /^\/stats\/([^/]+)\/value$/.exec(path ?? '')?.[1])
      .filter((key): key is string => !!key && !!all[key]);
    const keys = [...new Set([...featured, ...Object.keys(all).sort((a, b) => all[b].value - all[a].value)])];
    const stats = keys
      .map((key) => all[key])
      .filter((s) => s && s.value > 0)
      .slice(0, 3)
      .map((s) => ({ value: s.value >= 10_000 ? fmt.format(s.value) : new Intl.NumberFormat(wrap.locale).format(s.value), label: s.label }));
    return {
      theme,
      locale: wrap.locale,
      site: String(model['site'] ?? wrap.site),
      year: Number(model['year'] ?? wrap.year),
      name: String(model['subject']?.name ?? wrap.title),
      handle: model['subject']?.handle,
      avatar: await this.avatar(model['subject']?.avatarUrl),
      stats,
      persona: persona ? { title: String(persona['title'] ?? ''), emoji: String(persona['emoji'] ?? '') } : undefined,
    };
  }

  /** Remote avatar → data URI (PNG/JPEG only, which resvg decodes reliably). */
  private async avatar(url?: string): Promise<string | undefined> {
    if (!url) return undefined;
    try {
      const res = await safeFetch(url, { accept: 'image/png,image/jpeg', maxBytes: 2_000_000, timeoutMs: 6_000 });
      const type = res.contentType.split(';')[0].trim();
      if (!/^image\/(png|jpe?g)$/.test(type) || res.truncated) return undefined;
      return `data:${type};base64,${res.body.toString('base64')}`;
    } catch {
      return undefined;
    }
  }

  /** Color emoji as Twemoji SVGs (Satori can't draw emoji glyphs from a font). */
  private async emoji(segment: string): Promise<string | null> {
    const code = [...segment]
      .map((c) => c.codePointAt(0)!.toString(16))
      .filter((c) => c !== 'fe0f')
      .join('-');
    if (this.emojiCache.has(code)) return this.emojiCache.get(code)!;
    let uri: string | null = null;
    try {
      const res = await fetch(`https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${code}.svg`, { signal: AbortSignal.timeout(4_000) });
      if (res.ok) uri = `data:image/svg+xml;base64,${Buffer.from(await res.text()).toString('base64')}`;
    } catch {
      this.logger.debug(`emoji ${code} unavailable`);
    }
    this.emojiCache.set(code, uri);
    return uri;
  }

  private loadFonts() {
    if (!this.fonts) {
      const dir = join(__dirname, 'assets', 'fonts');
      this.fonts = [
        { name: 'Bricolage', data: readFileSync(join(dir, 'bricolage-grotesque-latin-800-normal.woff')), weight: 800, style: 'normal' },
        { name: 'Figtree', data: readFileSync(join(dir, 'figtree-latin-700-normal.woff')), weight: 700, style: 'normal' },
      ];
    }
    return this.fonts;
  }

  // ------------------------------------------------------------------ layout

  private card(d: CardData): Node {
    const [t0, t1, , t3, t4]: Tone[] = THEME_TONES[d.theme];
    const es = d.locale === 'es';
    const headline = es ? `Su ${d.year} en ${d.site}` : `Their ${d.year} on ${d.site}`;
    const nameSize = d.name.length > 22 ? 56 : d.name.length > 14 ? 72 : 88;
    const statTones = [t1, t3, t4];

    return h(
      'div',
      { width: W, height: H, background: t0.bg, color: t0.ink, fontFamily: 'Figtree', position: 'relative', overflow: 'hidden', padding: `${PAD_Y}px ${PAD_X}px` },
      [
        // Decoration
        h('div', { position: 'absolute', width: 520, height: 520, borderRadius: 9999, background: t0.pop, right: -160, top: -220 }),
        // Left column
        h('div', { flexDirection: 'column', width: LEFT, height: H - PAD_Y * 2, justifyContent: 'space-between' }, [
          h('div', { alignSelf: 'flex-start', background: t0.ink, color: t0.bg, padding: '10px 22px', borderRadius: 999, fontSize: 24, letterSpacing: 2 }, `WRAPPED ${d.year} · ${d.site.toUpperCase()}`),
          h('div', { flexDirection: 'column' }, [
            h('div', { alignItems: 'center', marginBottom: 18 }, [
              d.avatar
                ? h('img', { width: 112, height: 112, borderRadius: 9999, border: `6px solid ${t0.ink}`, objectFit: 'cover' }, undefined, { src: d.avatar, width: 112, height: 112 })
                : h('div', { width: 112, height: 112, borderRadius: 9999, background: t0.pop, color: t0.bg, alignItems: 'center', justifyContent: 'center', fontFamily: 'Bricolage', fontSize: 60, border: `6px solid ${t0.ink}` }, d.name.charAt(0).toUpperCase()),
              d.handle ? h('div', { marginLeft: 22, fontSize: 30, opacity: 0.85 }, `@${d.handle}`) : null,
            ].filter(Boolean)),
            h('div', { fontFamily: 'Bricolage', fontSize: nameSize, lineHeight: 0.95, letterSpacing: -3 }, d.name),
            h('div', { fontFamily: 'Bricolage', fontSize: 40, marginTop: 10, color: t0.pop }, headline),
          ]),
          d.persona?.title
            ? h('div', { alignSelf: 'flex-start', alignItems: 'center', background: t0.ink, color: t0.bg, padding: '10px 22px', borderRadius: 18, fontSize: 28, maxWidth: LEFT }, `${d.persona.emoji ? `${d.persona.emoji} ` : ''}${d.persona.title}`)
            : h('div', {}),
        ]),
        // Right column: stat cards
        h('div', { flexDirection: 'column', justifyContent: 'center', width: RIGHT, height: H - PAD_Y * 2, gap: 18, marginLeft: GAP }, [
          ...d.stats.map((s, i) =>
            h(
              'div',
              {
                flexDirection: 'column',
                background: statTones[i].bg,
                color: statTones[i].ink,
                border: `5px solid ${t0.ink}`,
                borderRadius: 26,
                width: RIGHT - 12,
                padding: '14px 22px',
                transform: `rotate(${[-2, 1.5, -1][i]}deg)`,
                boxShadow: `8px 8px 0 ${t0.ink}`,
              },
              [
                h('div', { fontFamily: 'Bricolage', fontSize: 60, lineHeight: 1, color: statTones[i].pop }, star(s.value)),
                h('div', { fontSize: 22, marginTop: 4 }, star(s.label.length > 34 ? `${s.label.slice(0, 33)}…` : s.label)),
              ],
            ),
          ),
          h('div', { alignSelf: 'flex-end', marginTop: 6, fontFamily: 'Bricolage', fontSize: 32 }, 'wrapanything'),
        ]),
      ],
    );
  }
}
