import { logger } from '../logger.js';

export function requestLog(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const routePath = req.route ? `${req.baseUrl}${req.route.path}` : req.originalUrl.split('?')[0];
    logger.info('request', {
      method: req.method,
      route: `${req.method} ${routePath}`,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: req.user?.id ?? null,
      role: req.user?.role ?? 'guest',
      storeId: req.user?.storeId ?? null,
    });
  });
  next();
}
