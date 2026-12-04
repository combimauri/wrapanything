import { BadRequestException, Controller, Get, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { safeFetch } from '../common/safe-fetch';
import { TtlCache } from '../common/ttl-cache';

const ALLOWED = /^image\/(png|jpe?g|gif|webp|avif)$/i;

/**
 * Same-origin copies of remote images (avatars, posters, thumbnails). Two reasons:
 *  - exporting a story to PNG draws it on a canvas, which needs CORS-clean images;
 *  - no hotlinking or referrer leaks to the sites we read.
 * Raster formats only (no SVG: it can carry scripts and would run on our origin).
 */
@Controller('img')
export class ImageProxyController {
  private readonly cache = new TtlCache<{ type: string; body: Buffer }>(30 * 60_000, 200);

  @Get()
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  async proxy(@Query('u') url: string, @Res() res: Response) {
    if (!url || url.length > 2048) throw new BadRequestException();
    let hit = this.cache.get(url);
    if (!hit) {
      const upstream = await safeFetch(url, { accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8', maxBytes: 4_000_000, timeoutMs: 8_000 }).catch(() => {
        throw new BadRequestException('Image unavailable');
      });
      const type = upstream.contentType.split(';')[0].trim();
      if (!ALLOWED.test(type) || upstream.truncated) throw new BadRequestException('Unsupported image');
      hit = { type, body: upstream.body };
      this.cache.set(url, hit);
    }
    res
      .set({
        'content-type': hit.type,
        'cache-control': 'public, max-age=86400, immutable',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'",
      })
      .send(hit.body);
  }
}
