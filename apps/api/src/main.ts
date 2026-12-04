import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app/app.module';
import { metaTags, ShareMetaService } from './share/share.controller';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const config = app.get(ConfigService);

  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix, {
    exclude: [
      { path: 's/:slug', method: RequestMethod.GET },
      { path: 's/:slug/og.png', method: RequestMethod.GET },
    ],
  });
  app.useBodyParser('json', { limit: '256kb' });
  app.disable('x-powered-by');

  const trustProxy = config.get<string>('TRUST_PROXY');
  if (trustProxy) app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

  const origins = (config.get<string>('WEB_ORIGIN') ?? 'http://localhost:4200')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  app.enableCors({ origin: origins, exposedHeaders: ['Retry-After'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: false }));
  app.enableShutdownHooks();

  // One official address: when CANONICAL_ORIGIN is set (e.g. https://wrapanything.combinatoria.club),
  // requests arriving on any other host (like *.up.railway.app) get a permanent redirect.
  // The health check is exempt so the platform can probe the service on its internal host.
  const canonical = config.get<string>('CANONICAL_ORIGIN')?.replace(/\/$/, '');
  if (canonical) {
    const canonicalHost = new URL(canonical).host;
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path === '/api/health' || req.headers.host === canonicalHost) return next();
      res.redirect(301, canonical + req.originalUrl);
    });
  }

  // Production: this same process serves the Angular build, so the whole app lives on one
  // domain (/api/* and /s/* → Nest, everything else → the SPA).
  const webDir = config.get<string>('WEB_DIST_DIR');
  if (webDir && existsSync(join(webDir, 'index.html'))) serveWebApp(app, webDir);

  // API_PORT locally; PORT on hosting platforms.
  const port = Number(config.get<string>('API_PORT') ?? config.get<string>('PORT') ?? 3000);
  await app.listen(port);
  // Set when Nx waits for this server to be ready
  if (process.env.NX_READY_SIGNAL_SOCKET) {
    try {
      // Function keeps TypeScript and bundlers from rewriting or bundling the import
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }
  Logger.log(`WrapAnything API running on http://localhost:${port}/${globalPrefix}`);
}

/** Hashed build files (main-ABC123.js, chunk-XYZ.js, styles-….css, fonts) never change. */
const HASHED_ASSET = /-[A-Za-z0-9_]{8,}\.(?:js|css|woff2?|png|jpe?g|svg|webp)$/;

function serveWebApp(app: NestExpressApplication, webDir: string) {
  const index = join(webDir, 'index.html');
  const html = readFileSync(index, 'utf8');
  const shareMeta = app.get(ShareMetaService);
  // Static link-preview tags of the home page, swapped for the Wrapped's own on /w/:slug.
  const generic = /<meta (?:name="description"|property="og:[^"]+"|name="twitter:[^"]+")[^>]*>\s*/g;
  app.useStaticAssets(webDir, {
    index: false,
    setHeaders: (res, path) => {
      res.setHeader('Cache-Control', HASHED_ASSET.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    },
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/api' || req.path.startsWith('/api/') || req.path.startsWith('/s/')) return next();
    if (!req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    const slug = /^\/w\/([\w-]{1,32})\/?$/.exec(req.path)?.[1];
    if (!slug) return res.sendFile(index);
    shareMeta
      .forSlug(slug)
      .then((m) => {
        if (!m) return res.sendFile(index);
        const page = html
          .replace(generic, '')
          .replace(/<title>[^<]*<\/title>/, `<title>${m.title}</title>`)
          .replace('</head>', `${metaTags(m)}\n</head>`);
        res.type('html').send(page);
      })
      .catch(() => res.sendFile(index));
  });
  Logger.log(`Serving web app from ${webDir}`);
}

bootstrap();
