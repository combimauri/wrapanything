import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WrapsService } from '../wraps/wraps.service';

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/**
 * /s/:slug: tiny HTML page with Open Graph tags for link previews (WhatsApp, X, LinkedIn…),
 * which then sends people to the Angular route /w/:slug.
 */
@Controller('s')
export class ShareController {
  constructor(
    private readonly wraps: WrapsService,
    private readonly config: ConfigService,
  ) {}

  @Get(':slug')
  @Header('content-type', 'text/html; charset=utf-8')
  @Header('cache-control', 'public, max-age=300')
  async page(@Param('slug') slug: string): Promise<string> {
    const wrap = await this.wraps.get(slug).catch(() => {
      throw new NotFoundException();
    });
    const base = (this.config.get<string>('PUBLIC_URL') ?? 'http://localhost:4200').replace(/\/$/, '');
    const target = `${base}/w/${encodeURIComponent(wrap.slug)}`;
    const es = wrap.locale === 'es';
    const title = escape(es ? `${wrap.title}: su ${wrap.year} en ${wrap.site}` : `${wrap.title}: their ${wrap.year} on ${wrap.site}`);
    const description = escape(es ? 'Un Wrapped hecho con WrapAnything a partir de un link.' : 'A Wrapped made by WrapAnything from a link.');
    return `<!doctype html><html lang="${wrap.locale}"><head><meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${escape(target)}">
<meta name="twitter:card" content="summary">
<meta http-equiv="refresh" content="0;url=${escape(target)}">
</head><body><a href="${escape(target)}">${title}</a></body></html>`;
  }
}
