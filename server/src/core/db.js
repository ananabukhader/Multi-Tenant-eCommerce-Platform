// Shared MySQL access. All SQL must use ? placeholders.
// We use pool.query (client-side escaping) instead of execute because prepared
// statements in mysql2 reject numeric LIMIT ? params on MySQL 8.
import mysql from 'mysql2/promise';
import { config } from '../config.js';
import { redis } from './redis.js';

export const pool = mysql.createPool({
  ...config.mysql,
  waitForConnections: true,
  // Course DATETIME columns hold local server time (system_time_zone EEST). 'local' reads them in the
  // Node process time zone — keep your laptop and MySQL on the same zone (both Asia/Hebron).
  timezone: 'local',
  dateStrings: false,
  decimalNumbers: false, // DECIMAL comes back as string → no float rounding on money
});

let shard1Pool;

export async function getPool(tenantId) {
  if (!config.shardingEnabled || tenantId == null) return pool;

  const id = Number(tenantId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error('Invalid tenant ID for shard routing');
  }

  const key = `souqly:tenant-shard:${id}`;
  let shardId;
  if (redis.isReady) {
    const cached = await redis.get(key).catch(() => null);
    if (cached === '0' || cached === '1') shardId = Number(cached);
  }

  if (shardId === undefined) {
    const [rows] = await pool.query(
      'SELECT shard_id FROM souqly_app.tenant_shards WHERE tenant_id = ?',
      [id],
    );
    shardId = Number(rows[0]?.shard_id ?? 0);
    if (redis.isReady && (shardId === 0 || shardId === 1)) {
      await redis.set(key, String(shardId), { EX: 30 }).catch(() => undefined);
    }
  }

  if (shardId === 0) return pool;
  if (shardId !== 1) throw new Error(`Unsupported shard ${shardId}`);
  if (!shard1Pool) {
    const password = process.env.SHARD1_MYSQL_PASSWORD;
    if (!password) throw new Error('SHARD1_MYSQL_PASSWORD is required for shard 1');

    shard1Pool = mysql.createPool({
      ...config.mysql,
      host: '127.0.0.1',
      port: 3308,
      user: 'souqly_shard_app',
      password,
      waitForConnections: true,
      timezone: 'local',
      dateStrings: false,
      decimalNumbers: false,
    });
  }
  return shard1Pool;
}

export async function findStoreTenant({ storeId, slug }) {
  if (!config.shardingEnabled) return undefined;

  const [row] = storeId != null
    ? await query('SELECT tenant_id FROM souqly_app.shard_stores WHERE store_id = ?', [storeId])
    : await query('SELECT tenant_id FROM souqly_app.shard_stores WHERE slug = ?', [slug]);
  return row?.tenant_id;
}

export async function findProductTenants(productIds) {
  const directory = new Map();
  if (!config.shardingEnabled || !productIds.length) return directory;

  const rows = await query(
    'SELECT product_id, tenant_id FROM souqly_app.shard_products WHERE product_id IN (?)',
    [productIds],
  );
  for (const row of rows) directory.set(String(row.product_id), row.tenant_id);

  // Shard 1 allocates new product IDs at or above this boundary in the demo.
  const newIds = productIds.filter(id =>
    Number(id) >= 1000000000 && !directory.has(String(id)),
  );
  if (!newIds.length) return directory;

  const mappings = await query(
    'SELECT tenant_id FROM souqly_app.tenant_shards WHERE shard_id = 1',
  );
  if (!mappings.length) return directory;

  const tenantIds = mappings.map(row => row.tenant_id);
  const products = await queryForTenant(
    tenantIds[0],
    'SELECT id, tenant_id FROM products WHERE id IN (?) AND tenant_id IN (?)',
    [newIds, tenantIds],
  );
  for (const product of products) directory.set(String(product.id), product.tenant_id);
  return directory;
}

export async function findProductTenant(productId) {
  return (await findProductTenants([productId])).get(String(productId));
}

export async function queryForTenant(tenantId, sql, params = []) {
  const tenantPool = await getPool(tenantId);
  const [rows] = await tenantPool.query(sql, params);
  return rows;
}

/** Run one parameterized statement. Returns rows (SELECT) or a result header (INSERT/UPDATE). */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/**
 * Run fn inside one InnoDB transaction. fn receives { query } bound to the same connection.
 * Throw anything inside fn → ROLLBACK. Return value of fn is returned after COMMIT.
 */
export async function withTransaction(fn, { isolationLevel, tenantId } = {}) {
  const transactionPool = await getPool(tenantId);
  const maxRetries = 3;

  for (let retry = 0; ; retry++) {
    const conn = await transactionPool.getConnection();
    let phase = 'setup';
    let retryError;
    let reusable = true;

    try {
      if (isolationLevel) await conn.query(`SET TRANSACTION ISOLATION LEVEL ${isolationLevel}`);
      await conn.beginTransaction();
      phase = 'work';

      const tx = {
        conn,
        query: async (sql, params = []) => (await conn.query(sql, params))[0],
      };
      const result = await fn(tx);

      phase = 'commit';
      await conn.commit();
      return result;
    } catch (err) {
      const canRetry = phase === 'work' && retry < maxRetries &&
        (err?.errno === 1213 || err?.errno === 1205);

      try {
        await conn.rollback();
      } catch {
        reusable = false;
        conn.destroy();
      }

      if (!canRetry || !reusable) throw err;
      retryError = err;
    } finally {
      if (reusable) conn.release();
    }

    const baseDelayMs = 20 * (2 ** retry);
    const delayMs = baseDelayMs + Math.floor(Math.random() * baseDelayMs);
    console.warn('[db] retrying transaction', {
      errno: retryError.errno,
      retry: retry + 1,
      delayMs,
    });
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
}
