// npm run reindex — rebuild the Elasticsearch `products` index from MySQL.
// Safe to run repeatedly and while the API is running (see src/modules/search/reindex.js).
import { query, pool } from '../src/core/db.js';
import { es } from '../src/core/elastic.js';
import { redis, connectRedis } from '../src/core/redis.js';
import { logger } from '../src/core/logger.js';
import { createSearchRepository } from '../src/modules/search/search.repository.js';
import { createSearchSync } from '../src/modules/search/search.sync.js';
import { createReindexer } from '../src/modules/search/reindex.js';

const searchRepo = createSearchRepository({ query });

// Redis holds the log of changes made while we copy; without it the reindex still works,
// only edits made during the copy wait for the next event or reindex.
let sync = null;
try {
  const connecting = connectRedis();
  connecting.catch(() => {});
  await Promise.race([connecting, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))]);
  sync = createSearchSync({ es, searchRepo, redis, logger });
} catch (err) {
  console.warn(`Redis not reachable (${err.message}) — changes made during the reindex will not be replayed.`);
}

const reindexer = createReindexer({ es, searchRepo, logger, sync });

try {
  const r = await reindexer.run();
  console.log(`\nIndexed ${r.count} products into ${r.index} in ${(r.ms / 1000).toFixed(1)}s — alias "${r.alias}" now points to it.`);
  if (r.replayed) console.log(`Replayed changes made during the copy: ${r.replayed.products} product(s), ${r.replayed.stores} store(s).`);
  if (r.deleted.length) console.log(`Deleted old index(es): ${r.deleted.join(', ')}`);
  process.exitCode = 0;
} catch (err) {
  console.error(`\nReindex failed: ${err.message}`);
  console.error('The previous index (if any) is still in use; nothing was switched.');
  process.exitCode = 1;
} finally {
  await pool.end();
  if (redis.isReady) await redis.quit().catch(() => {});
  else if (redis.isOpen) await redis.disconnect().catch(() => {});
  await logger.flush();
}
