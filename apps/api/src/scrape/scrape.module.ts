import { Module } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
import { FeedAdapter } from './adapters/feed.adapter';
import { GenericAdapter } from './adapters/generic.adapter';
import { GitHubAdapter } from './adapters/github.adapter';
import { DigestService } from './digest.service';
import { HeadlessService } from './headless.service';
import { ImageProxyController } from './image-proxy.controller';
import { ScrapeController } from './scrape.controller';

@Module({
  controllers: [ScrapeController, ImageProxyController],
  providers: [DigestService, GitHubAdapter, FeedAdapter, GenericAdapter, HeadlessService, LlmService],
  exports: [DigestService, LlmService],
})
export class ScrapeModule {}
