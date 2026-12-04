import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { pickLocale } from '@wrapanything/core';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { LlmService } from '../llm/llm.service';
import { DigestService } from './digest.service';

export class LinkDto {
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsIn(['es', 'en'])
  locale?: string;
}

@Controller()
export class ScrapeController {
  constructor(
    private readonly digests: DigestService,
    private readonly llm: LlmService,
  ) {}

  /** Step 1: link → SourceDigest (scraping + adapters, no model involved). */
  @Post('digest')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  digest(@Body() body: LinkDto) {
    return this.digests.digest(body.url, pickLocale(body.locale));
  }

  /**
   * Step 2 (only when the browser has no built-in model): plan the Wrapped on the server.
   * Takes the link, not a digest, so clients cannot feed arbitrary text to our models.
   */
  @Post('plan')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async plan(@Body() body: LinkDto) {
    const locale = pickLocale(body.locale);
    const digest = await this.digests.digest(body.url, locale);
    return this.llm.plan(digest, locale);
  }
}
