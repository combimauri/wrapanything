import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Locale, SourceDigest } from '@wrapanything/core';
import { wrappedYear } from '../common/dates';
import { assertSafeUrl, FetchFailedError, UnsafeUrlError } from '../common/safe-fetch';
import { TtlCache } from '../common/ttl-cache';
import { AdapterNotApplicableError, type SourceAdapter } from './adapters/adapter';
import { FeedAdapter } from './adapters/feed.adapter';
import { GenericAdapter } from './adapters/generic.adapter';
import { GitHubAdapter } from './adapters/github.adapter';

/**
 * Link → SourceDigest. Tries the specific adapters that match the URL, then the generic
 * scraper. Digests are cached for an hour: the same link gets planned, shared and
 * re-opened several times in a row.
 */
@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);
  private readonly cache = new TtlCache<SourceDigest>(60 * 60_000, 300);
  private readonly inflight = new Map<string, Promise<SourceDigest>>();
  private readonly adapters: SourceAdapter[];

  constructor(github: GitHubAdapter, feed: FeedAdapter, private readonly generic: GenericAdapter) {
    this.adapters = [github, feed];
  }

  normalize(raw: string): URL {
    const withScheme = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    try {
      const url = assertSafeUrl(withScheme);
      for (const p of [...url.searchParams.keys()]) if (/^utm_|^(fbclid|gclid|si|igsh)$/.test(p)) url.searchParams.delete(p);
      return url;
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  async digest(rawUrl: string, locale: Locale): Promise<SourceDigest> {
    const url = this.normalize(rawUrl);
    const year = wrappedYear();
    const key = `${locale}:${year}:${url.toString()}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = this.run(url, year, locale).finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    const digest = await pending;
    this.cache.set(key, digest);
    return digest;
  }

  private async run(url: URL, year: number, locale: Locale): Promise<SourceDigest> {
    const ctx = { url, year, locale };
    for (const adapter of this.adapters.filter((a) => a.matches(url))) {
      try {
        return await adapter.digest(ctx);
      } catch (err) {
        if (err instanceof UnsafeUrlError) throw new BadRequestException(err.message);
        this.logger.log(`${adapter.id} could not handle ${url}: ${(err as Error).message}`);
      }
    }
    try {
      return await this.generic.digest(ctx);
    } catch (err) {
      if (err instanceof UnsafeUrlError) throw new BadRequestException(err.message);
      if (err instanceof FetchFailedError && err.status === 404) throw new NotFoundException('Page not found');
      if (err instanceof AdapterNotApplicableError) throw new UnprocessableEntityException(err.message);
      this.logger.warn(`Generic scrape failed for ${url}: ${(err as Error).message}`);
      throw new UnprocessableEntityException('Could not read that page');
    }
  }
}
