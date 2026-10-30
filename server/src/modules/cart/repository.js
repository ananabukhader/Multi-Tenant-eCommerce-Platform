import { query } from '../../core/db.js';

export async function findCartProducts(productIds) {
  if (productIds.length === 0) return [];

  return query(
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
export async function findAvailableProduct(productId) {
  const products = await findCartProducts([productId]);
  return products[0] ?? null;
}