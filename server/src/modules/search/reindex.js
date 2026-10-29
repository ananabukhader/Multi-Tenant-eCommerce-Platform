// Full rebuild of the products index from MySQL, without search downtime:
//   1. create products_v<timestamp>
//   2. copy products from MySQL in keyset batches (bulk API)
//   3. refresh + verify the document count
//   4. move the `products` alias to the new index in ONE atomic call
//   5. replay changes made while copying (recorded by search.sync.js), so none are lost
//   6. delete the previous index (and leftovers of interrupted runs)
// If anything fails before step 4 the new index is deleted and the alias is untouched,
// so running it twice, or while the API is serving searches, is safe.
import {
  PRODUCTS_ALIAS, PRODUCTS_INDEX_PATTERN, PRODUCTS_MAPPINGS, PRODUCTS_SETTINGS,
  indexNameFor, toProductDocument,
} from './search.index.js';

export const DEFAULT_BATCH_SIZE = 2000;

/**
 * @param {{
 *   es: import('@elastic/elasticsearch').Client,
 *   searchRepo: ReturnType<typeof import('./search.repository.js').createSearchRepository>,
 *   logger: { info: Function, warn: Function },
 *   sync?: { replaySince: Function } | null,
 *   batchSize?: number,
 *   now?: () => Date,
 * }} deps
 */
export const REPLAY_MARGIN_MS = 5000; // also replay changes from just before the start

export function createReindexer({ es, searchRepo, logger, sync = null, batchSize = DEFAULT_BATCH_SIZE, now = () => new Date() }) {
  async function currentAliasTargets() {
    const exists = await es.indices.existsAlias({ name: PRODUCTS_ALIAS });
    if (!exists) return [];
    return Object.keys(await es.indices.getAlias({ name: PRODUCTS_ALIAS }));
  }

  async function copyAllProducts(index) {
    let afterId = 0;
    let total = 0;
    for (;;) {
      const rows = await searchRepo.listForIndex({ afterId, limit: batchSize });
      if (!rows.length) break;

      const operations = rows.flatMap((row) => [{ index: { _index: index, _id: String(row.id) } }, toProductDocument(row)]);
      const res = await es.bulk({ operations, refresh: false });
      if (res.errors) {
        const failed = res.items.find((item) => item.index?.error);
        throw new Error(`bulk indexing failed: ${JSON.stringify(failed?.index?.error)}`);
      }

      total += rows.length;
      afterId = Number(rows[rows.length - 1].id);
      logger.info('reindex batch', { index, indexed: total, lastId: afterId });
    }
    return total;
  }

  return {
    async run() {
      const started = Date.now();
      const startedAt = now();
      const index = indexNameFor(startedAt);
      const previous = await currentAliasTargets();

      // First run after a manual setup: a concrete index called "products" blocks the alias name.
      const concreteIndexInTheWay = !previous.length && (await es.indices.exists({ index: PRODUCTS_ALIAS }));

      await es.indices.create({ index, settings: { ...PRODUCTS_SETTINGS, refresh_interval: '-1' }, mappings: PRODUCTS_MAPPINGS });
      let count;
      try {
        count = await copyAllProducts(index);
        await es.indices.putSettings({ index, settings: { refresh_interval: '1s' } });
        await es.indices.refresh({ index });
        const { count: inIndex } = await es.count({ index });
        if (inIndex !== count) throw new Error(`count mismatch: MySQL ${count}, Elasticsearch ${inIndex}`);
      } catch (err) {
        await es.indices.delete({ index }).catch(() => {});
        throw err;
      }

      if (concreteIndexInTheWay) await es.indices.delete({ index: PRODUCTS_ALIAS });
      await es.indices.updateAliases({
        actions: [
          ...previous.map((old) => ({ remove: { index: old, alias: PRODUCTS_ALIAS } })),
          { add: { index, alias: PRODUCTS_ALIAS, is_write_index: true } },
        ],
      });

      // From now on live events write to the new index; replay what happened during the copy.
      let replayed = null;
      if (sync) {
        try {
          replayed = await sync.replaySince(startedAt.getTime() - REPLAY_MARGIN_MS, { index });
        } catch (err) {
          logger.warn('reindex replay failed', { error: err.message });
        }
      }

      const existing = await es.indices.get({ index: PRODUCTS_INDEX_PATTERN }).catch(() => ({}));
      const leftovers = Object.keys(existing).filter((name) => name !== index);
      for (const old of leftovers) await es.indices.delete({ index: old });

      const result = { index, alias: PRODUCTS_ALIAS, count, replayed, deleted: leftovers, ms: Date.now() - started };
      logger.info('reindex done', result);
      return result;
    },
  };
}
