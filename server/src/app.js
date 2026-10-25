// Shared app wiring. Modules are auto-loaded from src/modules/<name>/routes.js
// (folders starting with "_" are skipped) — you never need to edit this file to add a feature.
import express from 'express';
import session from 'express-session';
import RedisStore from 'connect-redis';
import cookieParser from 'cookie-parser';
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { config } from './config.js';
import { redis } from './core/redis.js';
import { query } from './core/db.js';
import { es } from './core/elastic.js';
import { logger } from './core/logger.js';
import { loadUser } from './core/middleware/auth.js';
import { visitorId } from './core/track.js';
import { requestLog } from './core/middleware/requestLog.js';
import { errorHandler, notFoundHandler } from './core/middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(session({
    store: new RedisStore({ client: redis, prefix: 'sess:' }),
    name: 'souqly.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 7 * 24 * 3600 * 1000 },
  }));
  app.use(visitorId);
  app.use(loadUser);
  app.use(requestLog);

  // ---- core routes ----
  app.get('/api/health', async (_req, res) => {
    const check = async (fn) => { try { await fn(); return 'up'; } catch { return 'down'; } };
    res.json({ data: {
      mysql: await check(() => query('SELECT 1')),
      redis: await check(() => redis.ping()),
      elasticsearch: await check(() => es.ping()),
    } });
  });
  app.get('/api/session', (req, res) => {
    const u = req.user;
    res.json({ data: { user: u ? { id: u.id, name: u.name, role: u.role, tenantId: u.tenantId ?? null, storeId: u.storeId ?? null, storeIds: u.storeIds ?? [], dev: !!u.dev } : null } });
  });

  // ---- feature modules ----
  const modulesDir = path.join(__dirname, 'modules');
  const names = (await readdir(modulesDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort();

  for (const name of names) {
    const routesFile = path.join(modulesDir, name, 'routes.js');
    if (!existsSync(routesFile)) continue;
    const mod = await import(pathToFileURL(routesFile).href);
    if (!mod.basePath || !mod.router) {
      logger.warn('module skipped: routes.js must export basePath and router', { module: name });
      continue;
    }
    app.use(mod.basePath, mod.router);

    const subsFile = path.join(modulesDir, name, 'subscribers.js');
    if (existsSync(subsFile)) {
      const subs = await import(pathToFileURL(subsFile).href);
      if (typeof subs.register === 'function') subs.register();
    }
    logger.info('module loaded', { module: name, basePath: mod.basePath });
  }

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
