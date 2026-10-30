// node scripts/explain-queries.js [--out report.md] [--db shopdb,shopdb_full]
// Prints the MySQL query plans (EXPLAIN + EXPLAIN ANALYZE) of every catalogue and search query.
// The SQL is not copied here: the real repositories run against a recording `query`, so the
// plans always match the code. Read-only — nothing is created, altered or indexed.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import { config } from '../src/config.js';
import { createStoreRepository } from '../src/modules/catalog/store.repository.js';
import { createProductRepository } from '../src/modules/catalog/product.repository.js';
import { createSearchRepository } from '../src/modules/search/search.repository.js';

const PLAN_COLUMNS = ['id', 'select_type', 'table', 'type', 'possible_keys', 'key', 'key_len', 'ref', 'rows', 'filtered', 'Extra'];

/** Runs one repository call with a `query` that records the statement instead of executing it. */
async function capture(call) {
  const captured = [];
  const recordingQuery = async (sql, params = []) => {
    captured.push({ sql, params });
    return [];
  };
  await call({
    stores: createStoreRepository({ query: recordingQuery }),
    products: createProductRepository({ query: recordingQuery }),
    search: createSearchRepository({ query: recordingQuery }),
  });
  return captured;
}

/** The sample values the cases use, read from the database so they exist in every copy. */
async function pickSamples(pool) {
  const [[big]] = await pool.query(
    'SELECT store_id AS id, COUNT(*) AS n FROM products GROUP BY store_id ORDER BY n DESC, store_id LIMIT 1',
  );
  const [[small]] = await pool.query(
    'SELECT store_id AS id, COUNT(*) AS n FROM products GROUP BY store_id ORDER BY n ASC, store_id LIMIT 1',
  );
  const [[slug]] = await pool.query('SELECT slug FROM stores ORDER BY id LIMIT 1');
  const [[category]] = await pool.query(
    'SELECT category FROM products GROUP BY category ORDER BY COUNT(*) DESC, category LIMIT 1',
  );
  const [[maxId]] = await pool.query('SELECT MAX(id) AS id FROM products');
  const [[product]] = await pool.query('SELECT id FROM products WHERE is_active = 1 ORDER BY id LIMIT 1 OFFSET 400');
  const [hits] = await pool.query('SELECT id FROM products WHERE is_active = 1 ORDER BY id DESC LIMIT 20');
  return {
    bigStore: big,
    smallStore: small,
    slug: slug.slug,
    category: category.category,
    deepAfterId: Math.max(1, Math.floor(Number(maxId.id) * 0.9)),
    productId: product.id,
    hitIds: hits.map((r) => r.id),
  };
}

export function buildCases(s) {
  const big = `store ${s.bigStore.id} (${s.bigStore.n} products)`;
  const small = `store ${s.smallStore.id} (${s.smallStore.n} products)`;
  return [
    ['UC-01', 'Stores — first page', (r) => r.stores.listActive({ limit: 20 })],
    ['UC-01', 'Stores — next page (cursor)', (r) => r.stores.listActive({ limit: 20, afterId: 100 })],
    ['UC-01', `Store by slug "${s.slug}"`, (r) => r.stores.findActiveBySlug(s.slug)],
    ['UC-01', 'Products — first page, no filter', (r) => r.products.listVisible({ limit: 20 })],
    ['UC-01', `Products — deep page (after id ${s.deepAfterId})`, (r) => r.products.listVisible({ limit: 20, afterId: s.deepAfterId })],
    ['UC-01', `Products — category "${s.category}"`, (r) => r.products.listVisible({ category: s.category, limit: 20 })],
    ['UC-01', `Products — big ${big}`, (r) => r.products.listVisible({ storeId: s.bigStore.id, limit: 20 })],
    ['UC-01', `Products — small ${small}`, (r) => r.products.listVisible({ storeId: s.smallStore.id, limit: 20 })],
    ['UC-01', `Products — big store + category`, (r) => r.products.listVisible({ storeId: s.bigStore.id, category: s.category, limit: 20 })],
    ['UC-01', 'Categories with product counts', (r) => r.products.countByCategory()],
    ['UC-03', `Product details (id ${s.productId})`, (r) => r.products.findVisibleById(s.productId)],
    ['UC-02', `Search hydration (${s.hitIds.length} ids from Elasticsearch)`, (r) => r.search.findCardsByIds(s.hitIds)],
    ['UC-02', 'Reindex batch (2000 rows, keyset)', (r) => r.search.listForIndex({ afterId: 0, limit: 2000 })],
    ['UC-02', `Store sync — big ${big}`, (r) => r.search.findForIndexByStore(s.bigStore.id)],
    ['UC-02', `Store sync — small ${small}`, (r) => r.search.findForIndexByStore(s.smallStore.id)],
  ];
}

function planTable(rows) {
  const cell = (v) => (v === null || v === undefined ? '' : String(v).replace(/\|/g, '\\|'));
  const head = `| ${PLAN_COLUMNS.join(' | ')} |\n|${PLAN_COLUMNS.map(() => '---').join('|')}|`;
  return [head, ...rows.map((row) => `| ${PLAN_COLUMNS.map((c) => cell(row[c])).join(' | ')} |`)].join('\n');
}

async function explainCase(pool, [uc, title, call]) {
  const [{ sql, params }] = await capture(call);
  const out = [`### ${uc} · ${title}`, '', '```sql', mysql.format(sql, params).replace(/\n\s+/g, '\n  '), '```', ''];
  const [plan] = await pool.query(`EXPLAIN ${sql}`, params);
  out.push(planTable(plan), '');
  try {
    const [analyze] = await pool.query(`EXPLAIN ANALYZE ${sql}`, params);
    out.push('```text', Object.values(analyze[0])[0].trimEnd(), '```', '');
  } catch (err) {
    out.push(`_EXPLAIN ANALYZE not available: ${err.message}_`, '');
  }
  return out.join('\n');
}

async function describeDatabase(pool, database) {
  const [counts] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM products) AS products,
            (SELECT COUNT(*) FROM products WHERE is_active = 1) AS activeProducts,
            (SELECT COUNT(*) FROM stores) AS stores,
            (SELECT COUNT(*) FROM souqly_app.store_settings WHERE status <> 'active') AS suspendedStores`,
  );
  const [indexes] = await pool.query(
    `SELECT TABLE_NAME AS tbl, INDEX_NAME AS name, NON_UNIQUE AS nonUnique,
            GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('products', 'stores')
      GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
      ORDER BY TABLE_NAME, INDEX_NAME`,
    [database],
  );
  const c = counts[0];
  return [
    `Rows: ${c.products} products (${c.activeProducts} active), ${c.stores} stores, ${c.suspendedStores} suspended.`,
    '',
    '| table | index | unique | columns |',
    '|---|---|---|---|',
    ...indexes.map((i) => `| ${i.tbl} | ${i.name} | ${Number(i.nonUnique) ? 'no' : 'yes'} | ${i.cols} |`),
    '',
  ].join('\n');
}

async function reportFor(database) {
  const pool = mysql.createPool({ ...config.mysql, database, connectionLimit: 1, decimalNumbers: false });
  try {
    const [[version]] = await pool.query('SELECT VERSION() AS v');
    const samples = await pickSamples(pool);
    const sections = [`## Database \`${database}\` (MySQL ${version.v})`, '', await describeDatabase(pool, database)];
    for (const c of buildCases(samples)) {
      sections.push(await explainCase(pool, c));
      process.stderr.write('.');
    }
    return sections.join('\n');
  } finally {
    await pool.end();
  }
}

async function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const databases = (arg('--db') ?? `${config.mysql.database || 'shopdb'},shopdb_full`).split(',').filter(Boolean);
  const outPath = arg('--out');

  const parts = [`# Query plans — catalogue and search`, '', `Generated ${new Date().toISOString()}.`, ''];
  for (const db of databases) {
    process.stderr.write(`${db} `);
    try {
      parts.push(await reportFor(db));
      process.stderr.write(' done\n');
    } catch (err) {
      process.stderr.write(` skipped (${err.message})\n`);
      parts.push(`## Database \`${db}\``, '', `_Skipped: ${err.message}_`, '');
    }
  }
  const report = parts.join('\n');
  if (outPath) {
    await writeFile(outPath, report, 'utf8');
    process.stderr.write(`Wrote ${outPath}\n`);
  } else {
    process.stdout.write(report);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
