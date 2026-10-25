import { config } from './config.js';
import { connectRedis } from './core/redis.js';
import { logger } from './core/logger.js';
import { createApp } from './app.js';

await connectRedis();
const app = await createApp();
app.listen(config.port, () => {
  logger.info('api started', { port: config.port, devAuth: config.devAuth });
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { await logger.flush(); process.exit(0); });
}
