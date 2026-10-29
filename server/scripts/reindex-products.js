// npm run reindex — rebuild the Elasticsearch `products` index from MySQL.
// Safe to run repeatedly and while the API is running (see src/modules/search/reindex.js).
import { query, pool } from '../src/core/db.js';
import { es } from '../src/core/elastic.js';
import { logger } from '../src/core/logger.js';
import { createSearchRepository } from '../src/modules/search/search.repository.js';
import { createReindexer } from '../src/modules/search/reindex.js';

const reindexer = createReindexer({ es, searchRepo: createSearchRepository({ query }), logger });

try {
  const r = await reindexer.run();
  console.log(`\nIndexed ${r.count} products into ${r.index} in ${(r.ms / 1000).toFixed(1)}s — alias "${r.alias}" now points to it.`);
  if (r.deleted.length) console.log(`Deleted old index(es): ${r.deleted.join(', ')}`);
  process.exitCode = 0;
} catch (err) {
  console.error(`\nReindex failed: ${err.message}`);
  console.error('The previous index (if any) is still in use; nothing was switched.');
  process.exitCode = 1;
} finally {
  await pool.end();
  await logger.flush();
}
