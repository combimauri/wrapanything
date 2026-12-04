import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LlmService } from '../llm/llm.service';
import { PrismaModule, PrismaService } from '../prisma/prisma.service';
import { ScrapeModule } from '../scrape/scrape.module';
import { OgImageService } from '../share/og-image.service';
import { ShareController, ShareMetaService } from '../share/share.controller';
import { WrapsController } from '../wraps/wraps.controller';
import { WrapsService } from '../wraps/wraps.service';

@Controller('health')
@SkipThrottle()
class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmService,
  ) {}

  @Get()
  async health() {
    return {
      ok: true,
      db: await this.prisma.isHealthy(),
      planners: [...this.llm.providers.map((p) => p.id), 'fallback'],
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'], cache: true }),
    // Global default per IP; scraping and planning routes set stricter limits with @Throttle.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }] }),
    PrismaModule,
    ScrapeModule,
  ],
  controllers: [HealthController, WrapsController, ShareController],
  providers: [WrapsService, OgImageService, ShareMetaService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
