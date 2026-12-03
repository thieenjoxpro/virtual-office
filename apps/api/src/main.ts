import 'reflect-metadata';
import { env, listenPort } from './env';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

/**
 * In production the API also serves the built web app (apps/web/dist) so the whole
 * office lives on one URL: static files + SPA fallback for every non-API GET.
 */
function serveWeb(app: NestExpressApplication): string | null {
  const dir = resolve(env.WEB_DIST ?? join(__dirname, '..', '..', 'web', 'dist'));
  const index = join(dir, 'index.html');
  if (!existsSync(index)) return null;
  app.useStaticAssets(dir, { index: false, maxAge: '1h' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApi = req.path.startsWith('/api') || req.path.startsWith('/socket.io');
    if (req.method !== 'GET' || isApi || !req.accepts('html')) return next();
    res.sendFile(index);
  });
  return dir;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.useBodyParser('json', { limit: '32kb' });
  app.enableCors({ origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()) });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const webDir = serveWeb(app);
  if (env.INGEST_TOKEN === 'change-me' && process.env.NODE_ENV === 'production') {
    Logger.warn('INGEST_TOKEN is the default "change-me" — set a secret value!', 'Bootstrap');
  }
  await app.listen(listenPort);
  Logger.log(
    `API listening on :${listenPort}/api${webDir ? ` · serving web from ${webDir}` : ''}`,
    'Bootstrap',
  );
}

void bootstrap();
