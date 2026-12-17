import { config } from '../../config.js';
import { findProductTenants, query, queryForTenant } from '../../core/db.js';

function readCartProducts(productIds, execute) {
  return execute(
    `SELECT
       p.id,
       p.title,
       p.price,
       p.stock_qty AS stockQty,
       p.store_id AS storeId,
       s.name AS storeName,
       s.currency
     FROM products p
     JOIN stores s
       ON s.id = p.store_id
       AND s.tenant_id = p.tenant_id
     LEFT JOIN souqly_app.store_settings ss
       ON ss.store_id = s.id
     WHERE p.id IN (?)
       AND p.is_active = 1
       AND (ss.status IS NULL OR ss.status = 'active')
     ORDER BY p.store_id, p.id`,
    [productIds],
  );
}
export async function findCartProducts(productIds) {
  if (productIds.length === 0) return [];
  if (!config.shardingEnabled) return readCartProducts(productIds, query);

  const directory = await findProductTenants(productIds);
  const groups = new Map();

  for (const productId of productIds) {
    const tenantId = directory.get(String(productId)) ?? null;
    if (!groups.has(tenantId)) groups.set(tenantId, []);
    groups.get(tenantId).push(productId);
  }

  const batches = await Promise.all(
    [...groups].map(([tenantId, ids]) => readCartProducts(
      ids,
      (sql, params) => queryForTenant(tenantId, sql, params),
    )),
  );

  return batches.flat().sort((a, b) => {
    const byStore = Number(a.storeId) - Number(b.storeId);
    if (byStore !== 0) return byStore;
    const left = BigInt(a.id);
    const right = BigInt(b.id);
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

export async function findAvailableProduct(productId) {
  const products = await findCartProducts([productId]);
  return products[0] ?? null;
}