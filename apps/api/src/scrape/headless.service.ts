import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { assertSafeUrl, isPublicAddress } from '../common/safe-fetch';

type Browser = { newContext(o?: unknown): Promise<any>; close(): Promise<void> };

/**
 * Last resort for pages that render everything with JavaScript. Off by default
 * (HEADLESS_ENABLED=true turns it on; the Docker image then needs Chromium). It runs
 * one page at a time so a single small instance can afford it, and every request the
 * page makes is re-checked against the SSRF rules.
 */
@Injectable()
export class HeadlessService implements OnModuleDestroy {
  private readonly logger = new Logger(HeadlessService.name);
  private browser?: Promise<Browser>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.config.get<string>('HEADLESS_ENABLED') === 'true';
  }

  async render(url: string): Promise<string | null> {
    if (!this.enabled) return null;
    const run = this.queue.then(() => this.renderNow(url));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async renderNow(raw: string): Promise<string | null> {
    const url = assertSafeUrl(raw).toString();
    try {
      const browser = await this.getBrowser();
      const context = await browser.newContext({ javaScriptEnabled: true, serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        await page.route('**/*', async (route: any) => {
          const req = route.request();
          const type = req.resourceType();
          if (['image', 'media', 'font', 'stylesheet'].includes(type)) return route.abort();
          try {
            const target = assertSafeUrl(req.url());
            if (/^\d+\.\d+\.\d+\.\d+$/.test(target.hostname) && !isPublicAddress(target.hostname)) return route.abort();
            return route.continue();
          } catch {
            return route.abort();
          }
        });
        await page.goto(url, { waitUntil: 'networkidle', timeout: 20_000 });
        return (await page.content()) as string;
      } finally {
        await context.close();
      }
    } catch (err) {
      this.logger.warn(`Headless render failed for ${url}: ${(err as Error).message}`);
      return null;
    }
  }

  private getBrowser(): Promise<Browser> {
    this.browser ??= import('playwright-core').then(({ chromium }) =>
      chromium.launch({
        headless: true,
        executablePath: this.config.get<string>('CHROMIUM_PATH') || undefined,
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      }),
    ) as Promise<Browser>;
    return this.browser;
  }

  async onModuleDestroy() {
    if (this.browser) await (await this.browser).close().catch(() => undefined);
  }
}
