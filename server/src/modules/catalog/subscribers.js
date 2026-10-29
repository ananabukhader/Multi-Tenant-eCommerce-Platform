// Event listeners for the catalogue. Loaded automatically by app.js (register()).
// Product edits and store suspensions change the visible product counts, so the
// cached category list is dropped and rebuilt from MySQL on the next request.
import { on as onEvent, EVENTS } from '../../core/events.js';
import { redis } from '../../core/redis.js';
import { logger } from '../../core/logger.js';
import { createCatalogCache } from './catalog.cache.js';

export const CACHE_INVALIDATING_EVENTS = [EVENTS.PRODUCT_CHANGED, EVENTS.STORE_STATUS_CHANGED];

export function registerCatalogSubscribers({ on, cache }) {
  for (const event of CACHE_INVALIDATING_EVENTS) {
    on(event, () => cache.clearCategories());
  }
}

export function register() {
  registerCatalogSubscribers({ on: onEvent, cache: createCatalogCache({ redis, logger }) });
}
