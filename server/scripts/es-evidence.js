// Usage (from server/): node scripts/es-evidence.js [--out ../docs/evidence/final/es/es-evidence.txt] [--api http://localhost:4000]
//   Elasticsearch evidence in one run: mapping and analyzers, per-store counts against MySQL, fuzzy search,
//   tenant isolation (a store filter never returns another store's products), and the live sync through the
//   event bus (upsert, deactivate, store suspended). The sync test changes one product and one store and
//   restores both before it exits. Exit code 1 if any check fails.
//   Needs: MySQL, Elasticsearch (and the API on --api for the end-to-end isolation check; skipped if it is down).
import 'dotenv/config';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { es } from '../src/core/elastic.js';
import { query } from '../src/core/db.js';
import { logger } from '../src/core/logger.js';
import { emit, on, EVENTS } from '../src/core/events.js';
import { buildSearchRequest } from '../src/modules/search/search.query.js';
import { PRODUCTS_ALIAS } from '../src/modules/search/search.index.js';
import { createSearchRepository } from '../src/modules/search/search.repository.js';
import { createSearchSync } from '../src/modules/search/search.sync.js';
import { registerSearchSubscribers } from '../src/modules/search/subscribers.js';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const OUT = opt('out', '');
const API = opt('api', 'http://localhost:4000').replace(/\/$/, '');

const lines = [];
const log = (s = '') => {
  console.log(s);
  lines.push(s);
};
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => Number(v);

const SOURCE = ['storeId', 'tenantId', 'active', 'storeActive', 'title'];
const run = (params, source = SOURCE) =>
  es.search({ ...buildSearchRequest({ page: 1, size: 100, ...params }), _source: source });
const hitsOf = (res) => res.hits.hits.map((h) => ({ id: num(h._id), ...h._source }));
const totalOf = (res) => res.hits.total.value;

async function waitFor(fn, timeoutMs = 5000, step = 50) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    if (await fn()) return Math.round(performance.now() - t0);
    await sleep(step);
  }
  return null;
}

async function storeCounts(filters) {
  const res = await es.search({
    index: PRODUCTS_ALIAS,
    size: 0,
    query: { bool: { filter: filters } },
    aggs: { s: { terms: { field: 'storeId', size: 500 } } },
  });
  return new Map(res.aggregations.s.buckets.map((b) => [num(b.key), b.doc_count]));
}
async function mysqlCounts(sql) {
  const rows = await query(sql);
  return new Map(rows.map((r) => [num(r.store_id), num(r.n)]));
}
function diffCount(a, b) {
  const keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].filter((k) => (a.get(k) || 0) !== (b.get(k) || 0));
}
const sum = (m) => [...m.values()].reduce((x, y) => x + y, 0);

async function main() {
  const started = new Date();
  const info = await es.info();
  const [{ v }] = await query('SELECT VERSION() AS v');
  const alias = await es.indices.getAlias({ name: PRODUCTS_ALIAS });
  const indexName = Object.keys(alias)[0];

  log('# Elasticsearch evidence');
  log(`date_utc:        ${started.toISOString().replace('T', ' ').slice(0, 19)}`);
  log(`command:         node scripts/es-evidence.js ${args.join(' ')}`.trimEnd());
  log(`cpu:             ${os.cpus()[0]?.model.trim()}, ${os.cpus().length} logical CPUs`);
  log(`ram_given_to_wsl: ${Math.round(os.totalmem() / 1048576)} MB total`);
  log(`elasticsearch:   ${info.version.number}   mysql: ${v}   node ${process.version}`);
  log(`alias:           ${PRODUCTS_ALIAS} -> ${indexName}`);
  log();

  // ---------------------------------------------------------------- 1. mapping and analyzers
  log('## 1. Mapping and analyzers');
  const mapping = (await es.indices.getMapping({ index: indexName }))[indexName].mappings;
  const settings = (await es.indices.getSettings({ index: indexName }))[indexName].settings.index;
  log(`dynamic: ${mapping.dynamic}   shards: ${settings.number_of_shards}   replicas: ${settings.number_of_replicas}`);
  for (const [field, def] of Object.entries(mapping.properties)) {
    const sub = def.fields ? `  sub-fields: ${Object.entries(def.fields).map(([n, d]) => `${n}(${d.type}${d.analyzer ? `, ${d.analyzer}` : ''})`).join(', ')}` : '';
    log(`  ${field.padEnd(13)} ${def.type}${def.analyzer ? ` [analyzer: ${def.analyzer}]` : ''}${sub}`);
  }
  const tokens = await es.indices.analyze({ index: indexName, analyzer: 'english', text: 'Running Leather Boots' });
  log(`english analyzer: "Running Leather Boots" -> ${tokens.tokens.map((t) => t.token).join(', ')}`);
  log();

  // ---------------------------------------------------------------- 2. counts against MySQL
  log('## 2. Documents against MySQL, per store');
  const allEs = await storeCounts([]);
  const allMy = await mysqlCounts('SELECT store_id, COUNT(*) AS n FROM products GROUP BY store_id');
  const visEs = await storeCounts([{ term: { active: true } }, { term: { storeActive: true } }]);
  const visMy = await mysqlCounts(
    `SELECT p.store_id, COUNT(*) AS n FROM products p
       LEFT JOIN souqly_app.store_settings ss ON ss.store_id = p.store_id
      WHERE p.is_active = 1 AND COALESCE(ss.status, 'active') = 'active' GROUP BY p.store_id`,
  );
  check(`all products: ${sum(allMy)} in MySQL, ${sum(allEs)} in Elasticsearch, ${allMy.size} stores`, diffCount(allMy, allEs).length === 0, `stores with a different count: ${diffCount(allMy, allEs).length}`);
  check(`visible products: ${sum(visMy)} in MySQL, ${sum(visEs)} in Elasticsearch`, diffCount(visMy, visEs).length === 0, `stores with a different count: ${diffCount(visMy, visEs).length}`);
  log();

  // ---------------------------------------------------------------- 3. fuzzy search
  log('## 3. Fuzzy search and "did you mean"');
  for (const q of ['leather boots', 'lether bots', 'shrit', 'moisturiz']) {
    const t0 = performance.now();
    const res = await run({ q }, ['title', 'storeId']);
    const ms = (performance.now() - t0).toFixed(1);
    const top = hitsOf(res).slice(0, 3).map((h) => h.title).join(' | ');
    const fix = res.suggest?.titleFix?.map((e) => e.options?.[0]?.text).filter(Boolean).join(' ');
    log(`  q="${q}"  hits=${totalOf(res)}  ${ms} ms  top: ${top || '-'}${fix ? `  did-you-mean words: ${fix}` : ''}`);
  }
  const exact = totalOf(await run({ q: 'shirt' }, false));
  const typo = totalOf(await run({ q: 'shrit' }, false));
  check('typo "shrit" still finds products', typo > 0, `"shirt": ${exact} hits, "shrit": ${typo} hits`);
  log();

  // ---------------------------------------------------------------- 4. tenant isolation
  log('## 4. Tenant isolation: a store filter never returns another store\'s products');
  const stores = await query('SELECT id, tenant_id FROM stores ORDER BY id');
  const tenantOf = new Map(stores.map((s) => [num(s.id), num(s.tenant_id)]));
  const queries = ['shirt', 'shrit', 'premium'];
  let pairs = 0;
  let pairsWithHits = 0;
  let hitsChecked = 0;
  const leaks = [];
  for (const s of stores) {
    const storeId = num(s.id);
    for (const q of queries) {
      const hits = hitsOf(await run({ q, storeId }));
      pairs++;
      if (hits.length) pairsWithHits++;
      for (const h of hits) {
        hitsChecked++;
        if (h.storeId !== storeId || h.tenantId !== tenantOf.get(storeId) || h.active !== true || h.storeActive !== true) leaks.push({ storeId, q, id: h.id });
      }
    }
  }
  check(`${stores.length} stores x ${queries.length} queries = ${pairs} searches, ${hitsChecked} hits checked`, leaks.length === 0, `leaks: ${leaks.length}`);
  check('the test is meaningful (most searches returned hits)', pairsWithHits > pairs / 2, `${pairsWithHits} of ${pairs} searches had hits`);

  const [other] = await query('SELECT id, sku, title FROM products WHERE store_id = 200 AND is_active = 1 ORDER BY id LIMIT 1');
  if (other) {
    const inOne = hitsOf(await run({ q: other.title, storeId: 1 }));
    check(`searching store 200's exact title "${other.title}" inside store 1`, !inOne.some((h) => h.id === num(other.id)) && inOne.every((h) => h.storeId === 1), `${inOne.length} hits, all from store 1`);
    const bySku = hitsOf(await run({ q: other.sku, storeId: 1 }));
    check(`searching store 200's SKU "${other.sku}" inside store 1`, !bySku.some((h) => h.id === num(other.id)) && bySku.every((h) => h.storeId === 1), `${bySku.length} hits, all from store 1`);
  }

  try {
    const probe = await fetch(`${API}/api/health`);
    if (!probe.ok) throw new Error(`health ${probe.status}`);
    let apiHits = 0;
    let apiLeaks = 0;
    for (const storeId of [1, 2, 57, 200]) {
      const r = await (await fetch(`${API}/api/search?q=shirt&storeId=${storeId}&size=100`)).json();
      for (const item of r.data || []) {
        apiHits++;
        if (item.store?.id !== storeId) apiLeaks++;
      }
    }
    check(`end to end through ${API}/api/search (stores 1, 2, 57, 200)`, apiLeaks === 0 && apiHits > 0, `${apiHits} results, leaks: ${apiLeaks}`);
  } catch (e) {
    log(`  [SKIP] end-to-end check: API not reachable at ${API} (${e.message})`);
  }
  log();

  // ---------------------------------------------------------------- 5. live sync through the event bus
  log('## 5. Sync from MySQL through the events (no reindex)');
  const sync = createSearchSync({ es, searchRepo: createSearchRepository({ query }), redis: { isReady: false }, logger });
  registerSearchSubscribers({ on, sync, logger });

  const [p] = await query('SELECT id, title, store_id FROM products WHERE store_id = 200 AND is_active = 1 ORDER BY id LIMIT 1');
  const pid = num(p.id);
  const mark = ' zzesmark';
  const docOf = async () => (await es.get({ index: PRODUCTS_ALIAS, id: String(pid) }))._source;
  try {
    await query('UPDATE products SET title = ? WHERE id = ?', [p.title + mark, pid]);
    let t0 = performance.now();
    emit(EVENTS.PRODUCT_CHANGED, { productId: pid, storeId: 200, action: 'upsert' });
    let ms = await waitFor(async () => (await docOf()).title.endsWith(mark));
    check(`product.changed (upsert): the new title is in the index`, ms !== null, ms !== null ? `${ms} ms after the event` : 'timeout');

    await query('UPDATE products SET is_active = 0 WHERE id = ?', [pid]);
    t0 = performance.now();
    emit(EVENTS.PRODUCT_CHANGED, { productId: pid, storeId: 200, action: 'deactivate' });
    ms = await waitFor(async () => (await docOf()).active === false);
    await es.indices.refresh({ index: PRODUCTS_ALIAS });
    const gone = !hitsOf(await run({ q: p.title, storeId: 200 })).some((h) => h.id === pid);
    check('product.changed (deactivate): the product disappears from search', ms !== null && gone, ms !== null ? `${ms} ms after the event` : 'timeout');
  } finally {
    await query('UPDATE products SET title = ?, is_active = 1 WHERE id = ?', [p.title, pid]);
    emit(EVENTS.PRODUCT_CHANGED, { productId: pid, storeId: 200, action: 'upsert' });
    const back = await waitFor(async () => {
      const d = await docOf();
      return d.title === p.title && d.active === true;
    });
    check('product restored in MySQL and in the index', back !== null, back !== null ? `${back} ms` : 'timeout');
  }

  const before = visEs.get(200) || 0;
  try {
    emit(EVENTS.STORE_STATUS_CHANGED, { storeId: 200, status: 'suspended' });
    const ms = await waitFor(async () => totalOf(await run({ q: 'shirt', storeId: 200 }, false)) === 0 && (await storeCounts([{ term: { active: true } }, { term: { storeActive: true } }])).get(200) === undefined);
    check('store.status_changed (suspended): the store has no visible products', ms !== null, ms !== null ? `${ms} ms after the event` : 'timeout');
  } finally {
    emit(EVENTS.STORE_STATUS_CHANGED, { storeId: 200, status: 'active' });
    const back = await waitFor(async () => ((await storeCounts([{ term: { active: true } }, { term: { storeActive: true } }])).get(200) || 0) === before);
    check(`store 200 reactivated: ${before} visible products again`, back !== null, back !== null ? `${back} ms` : 'timeout');
  }
  log();
  log(`RESULT: ${failures === 0 ? 'PASS' : `FAIL (${failures} check(s))`}`);

  if (OUT) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, lines.join('\n') + '\n');
    console.log(`evidence: ${OUT}`);
  }
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
