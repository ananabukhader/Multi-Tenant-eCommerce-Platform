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
  // Health check: registered before the session middleware (which needs Redis) and with a short timeout per check,
  // so it answers at once, with "down" for the failing part, even while Redis, MySQL or Elasticsearch is unreachable.
  app.get('/api/health', async (_req, res) => {
    const check = async (fn) => {
      let timer;
      try {
        await Promise.race([fn(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 1500); })]);
        return 'up';
      } catch { return 'down'; } finally { clearTimeout(timer); }
    };
    const [mysql, redisStatus, elasticsearch] = await Promise.all([
      check(() => query('SELECT 1')),
      check(() => (redis.isReady ? redis.ping() : Promise.reject(new Error('not connected')))),
      check(() => es.ping()),
    ]);
    const ok = mysql === 'up' && redisStatus === 'up' && elasticsearch === 'up';
    res.json({ data: { mysql, redis: redisStatus, elasticsearch, status: ok ? 'ok' : 'degraded' } });
  });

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
