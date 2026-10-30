// Cache layer for the catalogue (Redis). The cache is optional: when Redis is down,
// reads miss and writes are skipped, so the API keeps answering from MySQL.

export const CATEGORIES_KEY = 'catalog:categories';
export const CATEGORIES_TTL_SECONDS = 600; // 10 minutes

/**
 * @param {{
 *   redis: { isReady: boolean, get: Function, set: Function, del: Function },
 *   logger: { warn: Function },
 * }} deps
 */
export function createCatalogCache({ redis, logger }) {
  async function read(key) {
    if (!redis.isReady) return null; // avoid waiting on a reconnecting client
    try {
      const raw = await redis.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      logger.warn('catalog cache read failed', { key, error: err.message });
      return null;
    }
  }

  async function write(key, value, ttlSeconds) {
    if (!redis.isReady) return;
    try {
      await redis.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch (err) {
      logger.warn('catalog cache write failed', { key, error: err.message });
    }
  }

  async function remove(key) {
    if (!redis.isReady) return;
    try {
      await redis.del(key);
    } catch (err) {
      logger.warn('catalog cache clear failed', { key, error: err.message });
    }
  }

  return {
    getCategories: () => read(CATEGORIES_KEY),
    setCategories: (categories) => write(CATEGORIES_KEY, categories, CATEGORIES_TTL_SECONDS),
    clearCategories: () => remove(CATEGORIES_KEY),
  };
}
