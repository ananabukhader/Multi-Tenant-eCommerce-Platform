// Keeps the Elasticsearch index in step with MySQL between full reindexes.
// - syncProducts(ids): re-reads products from MySQL and upserts (or removes) their documents.
// - setStoreActive(storeId, active): flips storeActive on every product of a store in one call.
// Every change is also recorded in a Redis sorted set (member "p:<id>" / "s:<storeId>",
// score = time), so a reindex that was running meanwhile can replay it on the new index.
import { PRODUCTS_ALIAS, toProductDocument } from './search.index.js';

export const CHANGES_KEY = 'search:changes';
export const CHANGES_RETENTION_MS = 24 * 3600 * 1000;
export const BATCH_DELAY_MS = 100;
const REPLAY_CHUNK = 500;

/**
 * @param {{
 *   es: { bulk: Function, updateByQuery: Function, indices: { refresh: Function } },
 *   searchRepo: ReturnType<typeof import('./search.repository.js').createSearchRepository>,
 *   redis: { isReady: boolean, zAdd: Function, zRemRangeByScore: Function, zRangeByScore: Function },
 *   logger: { info: Function, warn: Function },
 *   now?: () => number,
 * }} deps
 */
export function createSearchSync({ es, searchRepo, redis, logger, now = Date.now }) {
  async function remember(members) {
    if (!redis.isReady) return;
    try {
      const t = now();
      await redis.zAdd(CHANGES_KEY, members.map((value) => ({ score: t, value })));
      await redis.zRemRangeByScore(CHANGES_KEY, 0, t - CHANGES_RETENTION_MS);
    } catch (err) {
      logger.warn('search change log failed', { error: err.message });
    }
  }

  async function writeDocuments(rows, requestedIds, index) {
    const found = new Set(rows.map((r) => Number(r.id)));
    const operations = [
      ...rows.flatMap((row) => [{ index: { _index: index, _id: String(row.id) } }, toProductDocument(row)]),
      ...requestedIds.filter((id) => !found.has(id)).map((id) => ({ delete: { _index: index, _id: String(id) } })),
    ];
    if (!operations.length) return;
    const res = await es.bulk({ operations, refresh: false });
    if (res.errors) {
      // a delete of a document that is not there is fine
      const failed = res.items.find((item) => item.index?.error || (item.delete?.error && item.delete.status !== 404));
      if (failed) throw new Error(`search sync failed: ${JSON.stringify(failed.index?.error ?? failed.delete?.error)}`);
    }
  }

  const sync = {
    async syncProducts(productIds, { index = PRODUCTS_ALIAS, record = true } = {}) {
      const ids = [...new Set(productIds.map(Number))].filter((id) => Number.isSafeInteger(id) && id > 0);
      if (!ids.length) return 0;
      if (record) await remember(ids.map((id) => `p:${id}`));
      await writeDocuments(await searchRepo.findForIndex(ids), ids, index);
      return ids.length;
    },

    async setStoreActive(storeId, active, { index = PRODUCTS_ALIAS, record = true } = {}) {
      if (record) await remember([`s:${storeId}`]);
      // update_by_query only sees refreshed documents: make recent product writes visible first
      await es.indices.refresh({ index });
      const res = await es.updateByQuery({
        index,
        conflicts: 'proceed',
        refresh: true,
        query: { term: { storeId } },
        script: { source: 'ctx._source.storeActive = params.active', params: { active } },
      });
      return res.updated ?? 0;
    },

    /** Re-reads every product of a store from MySQL (used when replaying a store change). */
    async syncStore(storeId, { index = PRODUCTS_ALIAS } = {}) {
      const rows = await searchRepo.findForIndexByStore(storeId);
      await writeDocuments(rows, [], index);
      return rows.length;
    },

    async changesSince(sinceMs) {
      const members = await redis.zRangeByScore(CHANGES_KEY, sinceMs, '+inf');
      const productIds = new Set();
      const storeIds = new Set();
      for (const m of members) {
        const [kind, id] = m.split(':');
        if (kind === 'p') productIds.add(Number(id));
        if (kind === 's') storeIds.add(Number(id));
      }
      return { productIds: [...productIds], storeIds: [...storeIds] };
    },

    /** Applies to `index` every change recorded since `sinceMs` (MySQL is re-read, so order does not matter). */
    async replaySince(sinceMs, { index }) {
      const { productIds, storeIds } = await sync.changesSince(sinceMs);
      for (let i = 0; i < productIds.length; i += REPLAY_CHUNK) {
        await sync.syncProducts(productIds.slice(i, i + REPLAY_CHUNK), { index, record: false });
      }
      for (const storeId of storeIds) await sync.syncStore(storeId, { index });
      return { products: productIds.length, stores: storeIds.length };
    },
  };

  // Bursts (a checkout emits one stock.changed per item) are grouped into one bulk request.
  let pending = new Set();
  let timer = null;
  async function flush() {
    timer = null;
    const ids = [...pending];
    pending = new Set();
    if (!ids.length) return;
    try {
      await sync.syncProducts(ids);
    } catch (err) {
      logger.warn('search sync failed', { productIds: ids, error: err.message });
    }
  }

  return {
    ...sync,
    enqueueProduct(productId) {
      pending.add(Number(productId));
      if (!timer) timer = setTimeout(flush, BATCH_DELAY_MS);
    },
    /** Sends anything still queued right away (tests and shutdown). */
    async flush() {
      if (timer) clearTimeout(timer);
      await flush();
    },
  };
}
