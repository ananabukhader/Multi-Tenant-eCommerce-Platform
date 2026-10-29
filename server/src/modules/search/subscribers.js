// Event listeners for search. Loaded automatically by app.js (register()).
// Other modules emit these events after changing MySQL; we refresh the index to match.
import { on as onEvent, EVENTS } from '../../core/events.js';
import { query } from '../../core/db.js';
import { es } from '../../core/elastic.js';
import { redis } from '../../core/redis.js';
import { logger } from '../../core/logger.js';
import { createSearchRepository } from './search.repository.js';
import { createSearchSync } from './search.sync.js';

export function registerSearchSubscribers({ on, sync, logger: log }) {
  // product added / edited / (de)activated, or stock changed → re-read it from MySQL
  on(EVENTS.PRODUCT_CHANGED, ({ productId }) => sync.enqueueProduct(productId));
  on(EVENTS.STOCK_CHANGED, ({ productId }) => sync.enqueueProduct(productId));

  // store suspended / reactivated → flip storeActive on all its products
  on(EVENTS.STORE_STATUS_CHANGED, async ({ storeId, status }) => {
    try {
      const updated = await sync.setStoreActive(Number(storeId), status === 'active');
      log.info('search store status synced', { storeId, status, updated });
    } catch (err) {
      log.warn('search store status sync failed', { storeId, status, error: err.message });
    }
  });
}

export function register() {
  const sync = createSearchSync({ es, searchRepo: createSearchRepository({ query }), redis, logger });
  registerSearchSubscribers({ on: onEvent, sync, logger });
}
