import { Controller, Get, Header, Injectable, NotFoundException, Param, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { WrapsService } from '../wraps/wraps.service';
import { OgImageService } from './og-image.service';

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export interface ShareMeta {
  lang: string;
  locale: string;
  title: string;
  description: string;
  url: string;
  image: string;
}

/** Link-preview metadata for a stored Wrapped (values already HTML-escaped). */
@Injectable()
export class ShareMetaService {
  constructor(
    private readonly wraps: WrapsService,
    private readonly config: ConfigService,
  ) {}

  async forSlug(slug: string): Promise<ShareMeta | null> {
    const wrap = await this.wraps.get(slug).catch(() => null);
    if (!wrap) return null;
    const base = (this.config.get<string>('PUBLIC_URL') ?? 'http://localhost:4200').replace(/\/$/, '');
    const es = wrap.locale === 'es';
    return {
      lang: wrap.locale,
      locale: es ? 'es_ES' : 'en_US',
      title: escape(es ? `${wrap.title}: su ${wrap.year} en ${wrap.site}` : `${wrap.title}: their ${wrap.year} on ${wrap.site}`),
      description: escape(
        es
          ? 'Un Wrapped que se juega: adivina, revienta burbujas y raspa para descubrir su personaje del año.'
          : 'A Wrapped you play: guess, pop bubbles and scratch to uncover their persona of the year.',
      ),
      url: escape(`${base}/w/${encodeURIComponent(wrap.slug)}`),
      image: escape(`${base}/s/${encodeURIComponent(wrap.slug)}/og.png`),
    };
  }
}

/** The Open Graph + Twitter tags for a Wrapped. */
export function metaTags(m: ShareMeta): string {
  return [
    `<meta name="description" content="${m.description}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="WrapAnything">`,
    `<meta property="og:locale" content="${m.locale}">`,
    `<meta property="og:title" content="${m.title}">`,
    `<meta property="og:description" content="${m.description}">`,
    `<meta property="og:url" content="${m.url}">`,
    `<meta property="og:image" content="${m.image}">`,
    `<meta property="og:image:type" content="image/png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${m.title}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${m.title}">`,
    `<meta name="twitter:description" content="${m.description}">`,
    `<meta name="twitter:image" content="${m.image}">`,
  ].join('\n');
}

/**
 * /s/:slug: tiny HTML page with Open Graph / Twitter tags for link previews (WhatsApp,
 * X, LinkedIn, Slack…), which then sends people to the Angular route /w/:slug.
 * /s/:slug/og.png: the preview image, drawn for that Wrapped.
 */
@Controller('s')
export class ShareController {
  constructor(
    private readonly wraps: WrapsService,
    private readonly og: OgImageService,
    private readonly meta: ShareMetaService,
  ) {}

  @Get(':slug')
  @Header('content-type', 'text/html; charset=utf-8')
  @Header('cache-control', 'public, max-age=300')
  async page(@Param('slug') slug: string): Promise<string> {
    const m = await this.meta.forSlug(slug);
    if (!m) throw new NotFoundException();
    return `<!doctype html><html lang="${m.lang}"><head><meta charset="utf-8">
<title>${m.title}</title>
${metaTags(m)}
<meta http-equiv="refresh" content="0;url=${m.url}">
</head><body><a href="${m.url}">${m.title}</a></body></html>`;
  }

  @Get(':slug/og.png')
  async image(@Param('slug') slug: string, @Res() res: Response): Promise<void> {
    const wrap = await this.wraps.get(slug).catch(() => {
      throw new NotFoundException();
    });
    const png = await this.og.render(wrap);
    // A stored Wrapped never changes, so its card can be cached for good.
    res.set({ 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' }).send(png);
  }
}
