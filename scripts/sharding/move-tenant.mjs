// Usage from server/: SHARD1_MYSQL_PASSWORD=<secret> node ../scripts/sharding/move-tenant.mjs 9
// Copies and verifies a tenant. Run with application writes paused.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { config } from '../../server/src/config.js';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const mysql = require('mysql2/promise');
const tenantId = Number(process.argv[2]);
const batchSize = 500;
const started = Date.now();

const stores = 'SELECT id FROM shopdb.stores WHERE tenant_id = ?';
const linkedAccounts = `
  SELECT ac.account_id FROM souqly_app.account_customers ac
  JOIN shopdb.stores s ON s.id = ac.store_id WHERE s.tenant_id = ?
`;
const accounts = `tenant_id = ? OR id IN (${linkedAccounts})`;
const tables = [
  ['shopdb.tenants', 'id = ?', ['id']],
  ['shopdb.stores', 'tenant_id = ?', ['id']],
  ['shopdb.products', 'tenant_id = ?', ['id']],
  ['shopdb.customers', 'tenant_id = ?', ['id']],
  ['shopdb.orders', 'tenant_id = ?', ['id']],
  ['shopdb.order_items', 'tenant_id = ?', ['id']],
  ['shopdb.payments', 'tenant_id = ?', ['id']],
  ['shopdb.events', 'tenant_id = ?', ['id']],
  ['souqly_app.accounts', accounts, ['id'], 2],
  ['souqly_app.account_customers', `store_id IN (${stores})`, ['account_id', 'store_id']],
  ['souqly_app.store_settings', `store_id IN (${stores})`, ['store_id']],
  ['souqly_app.checkout_idempotency',
    'order_id IN (SELECT id FROM shopdb.orders WHERE tenant_id = ?)',
    ['account_id', 'request_key']],
];

const format = { dateStrings: true, jsonStrings: true, supportBigNumbers: true, bigNumberStrings: true };
let source;
let target;

async function scan(connection, [table, predicate, keys, argCount = 1], onPage) {
  const hash = createHash('sha256');
  const args = Array(argCount).fill(tenantId);
  const order = keys.map(key => `\`${key}\``).join(', ');
  let cursor;
  let count = 0;

  for (;;) {
    const after = !cursor ? '' : keys.length === 1
      ? `AND ${order} > ?`
      : `AND (${order}) > (${keys.map(() => '?').join(', ')})`;
    const [rows] = await connection.query(
      `SELECT * FROM ${table} WHERE (${predicate}) ${after} ORDER BY ${order} LIMIT ${batchSize}`,
      [...args, ...(cursor ?? [])],
    );
    if (!rows.length) break;

    for (const row of rows) hash.update(JSON.stringify(row) + '\n');
    if (onPage) await onPage(rows);
    count += rows.length;
    if (rows.length < batchSize) break;
    cursor = keys.map(key => rows.at(-1)[key]);
  }
  return { count, sha256: hash.digest('hex') };
}

async function insertPage(table, rows) {
  const columns = Object.keys(rows[0]);
  const names = columns.map(name => `\`${name}\``).join(', ');
  await target.query(
    `INSERT INTO ${table} (${names}) VALUES ?`,
    [rows.map(row => columns.map(name => row[name]))],
  );
}

try {
  if (!Number.isSafeInteger(tenantId) || tenantId < 2 || tenantId > 4294967295) {
    throw new Error('Pass a tenant ID other than 1');
  }
  if (!process.env.SHARD1_MYSQL_PASSWORD) {
    throw new Error('Set SHARD1_MYSQL_PASSWORD for this command');
  }

  source = await mysql.createConnection({ ...config.mysql, ...format });
  target = await mysql.createConnection({
    ...format,
    host: '127.0.0.1',
    port: 3308,
    user: 'souqly_shard_app',
    password: process.env.SHARD1_MYSQL_PASSWORD,
    database: 'shopdb',
  });

  const [[from]] = await source.query('SELECT @@port AS port, DATABASE() AS db, VERSION() AS version');
  const [[to]] = await target.query('SELECT @@port AS port, DATABASE() AS db, VERSION() AS version');
  if (Number(from.port) !== 3306 || Number(to.port) !== 3308 ||
      from.db !== 'shopdb' || to.db !== 'shopdb') {
    throw new Error('Expected shopdb on source 3306 and destination 3308');
  }

  console.log({ tenantId, time: new Date().toISOString(), source: from, target: to });

  await source.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await source.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  const [[storeOne]] = await source.query('SELECT tenant_id FROM shopdb.stores WHERE id = 1');
  if (!storeOne || Number(storeOne.tenant_id) === tenantId) {
    throw new Error('Store 1 must be present and stay on shard 0');
  }

  await target.beginTransaction();
  for (const spec of tables) {
    const [table] = spec;
    const before = await scan(source, spec, rows => insertPage(table, rows));
    if (table === 'shopdb.tenants' && before.count !== 1) {
      throw new Error('Expected exactly one source tenant');
    }
    const after = await scan(target, spec);
    if (before.count !== after.count || before.sha256 !== after.sha256) {
      throw new Error(`Count or checksum mismatch for ${table}`);
    }
    console.log({ table, sourceRows: before.count, targetRows: after.count, sha256: after.sha256 });
  }

  await target.commit();
  console.log({ result: 'verified copy committed', elapsedMs: Date.now() - started });
} catch (error) {
  console.error('Tenant copy failed:', error.code ?? error.name, error.message);
  process.exitCode = 1;
} finally {
  if (source) await source.rollback().catch(() => {});
  if (target) await target.rollback().catch(() => {});
  await Promise.allSettled([source?.end(), target?.end()]);
}
