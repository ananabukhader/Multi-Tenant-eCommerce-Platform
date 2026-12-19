#!/usr/bin/env node
// Usage: node scripts/perf/http-timings.mjs [--out docs/evidence/final/speed/storefront.txt]
//          [--base http://localhost:4000] [--runs 20] [--deep 40] [--big 1] [--small 200] [--common shirt]
//   Calls every storefront endpoint RUNS times (default 20, after one warm-up call) for the largest store (id 1)
//   and a small store (id 200), plus the global search / catalog calls. Prints p50 / p95 / max in ms.
//   Exit code 1 if any p95 is above 1000 ms (pages) or 2000 ms (search), or any call is not HTTP 200.
//   Optional header data: MYSQL_USER and MYSQL_PWD in the environment (never printed) add the MySQL version,
//   buffer pool and row counts to the header. Start the API with `npm start` (not --watch) before measuring.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const BASE = opt('base', 'http://localhost:4000').replace(/\/$/, '');
const RUNS = Number(opt('runs', 20));
const DEEP = Number(opt('deep', 40));
const BIG = Number(opt('big', 1));
const SMALL = Number(opt('small', 200));
const COMMON = opt('common', 'shirt');
const OUT = opt('out', '');
const PAGE_LIMIT = 1000;
const SEARCH_LIMIT = 2000;

const lines = [];
const log = (s = '') => {
  console.log(s);
  lines.push(s);
};

async function timed(p) {
  const t = performance.now();
  const res = await fetch(BASE + p);
  const text = await res.text();
  const ms = performance.now() - t;
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { ms, status: res.status, body };
}

const nextCursorOf = (meta) => {
  if (!meta || typeof meta !== 'object') return null;
  for (const [k, v] of Object.entries(meta)) if (/cursor/i.test(k) && typeof v === 'string' && v) return v;
  return null;
};
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
const f1 = (n) => n.toFixed(1);

function mysqlInfo() {
  const user = process.env.MYSQL_USER;
  if (!user || !process.env.MYSQL_PWD) {
    return ['mysql: (set MYSQL_USER and MYSQL_PWD to include version, buffer pool and row counts)'];
  }
  try {
    const host = process.env.MYSQL_HOST || '127.0.0.1';
    const run = (sql) =>
      execFileSync('mysql', ['--protocol=TCP', '-h', host, '-u', user, '-N', '-B', '-e', sql], {
        env: process.env,
        encoding: 'utf8',
      }).trim();
    const v = run("SELECT CONCAT(VERSION(), ' | buffer pool MB: ', ROUND(@@innodb_buffer_pool_size/1048576))");
    const rc = run(
      "SELECT CONCAT(table_name, '=', table_rows) FROM information_schema.tables WHERE table_schema='shopdb' ORDER BY table_name",
    )
      .split('\n')
      .join(', ');
    return [`mysql: ${v}`, `row_counts (estimate): ${rc}`];
  } catch (e) {
    return [`mysql: unavailable (${String(e.message).split('\n')[0]})`];
  }
}

async function discoverStores() {
  const found = new Map();
  let cursor = null;
  for (let i = 0; i < 20; i++) {
    const r = await timed(`/api/catalog/stores?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (r.status !== 200 || !Array.isArray(r.body?.data)) break;
    for (const s of r.body.data) found.set(Number(s.id), s.slug);
    cursor = nextCursorOf(r.body.meta);
    if (!cursor) break;
  }
  return found;
}

const results = [];
async function measure(group, name, p, limit) {
  await timed(p); // warm-up, not counted
  const times = [];
  let bad = 0;
  for (let i = 0; i < RUNS; i++) {
    const r = await timed(p);
    times.push(r.ms);
    if (r.status !== 200) bad++;
  }
  const s = [...times].sort((a, b) => a - b);
  const row = { group, name, p, limit, p50: pct(s, 50), p95: pct(s, 95), max: s[s.length - 1], bad };
  row.ok = row.p95 <= limit && bad === 0;
  results.push(row);
}

async function main() {
  const startedAt = new Date();
  log('# Storefront HTTP timings');
  log(`date_utc:        ${startedAt.toISOString().replace('T', ' ').slice(0, 19)}`);
  log(`date_local:      ${startedAt.toString().slice(0, 33)}`);
  log(`command:         node scripts/perf/http-timings.mjs ${args.join(' ')}`.trimEnd());
  log(`target:          ${BASE}  (${RUNS} calls per endpoint after 1 warm-up; stores ${BIG} and ${SMALL})`);
  log(`cpu:             ${os.cpus()[0]?.model.trim()}, ${os.cpus().length} logical CPUs`);
  log(`ram_given_to_wsl: ${Math.round(os.totalmem() / 1048576)} MB total`);
  log(`os:              ${os.type()} ${os.release()} | node ${process.version}`);
  for (const l of mysqlInfo()) log(l);
  log('limits:          pages p95 <= 1000 ms, search p95 <= 2000 ms');
  log();

  const health = await timed('/api/health');
  if (health.status !== 200) {
    log(`error: ${BASE}/api/health returned ${health.status}. Start the API first.`);
    process.exit(2);
  }
  log(`health:          ${JSON.stringify(health.body?.data ?? health.body)}`);

  const stores = await discoverStores();
  if (!stores.has(BIG)) {
    log(`error: store ${BIG} not found in /api/catalog/stores`);
    process.exit(2);
  }
  const smallId = stores.has(SMALL) ? SMALL : [...stores.keys()].sort((a, b) => a - b).at(-1);
  log(`stores found:    ${stores.size} (big=${BIG}, small=${smallId})`);

  // sample data from the big store to build realistic parameters
  const sample = await timed(`/api/catalog/products?storeId=${BIG}&limit=100`);
  const sampleRows = Array.isArray(sample.body?.data) ? sample.body.data : [];
  const freq = new Map();
  for (const p of sampleRows)
    for (const w of String(p.title || '').toLowerCase().match(/[a-z]{5,}/g) || []) freq.set(w, (freq.get(w) || 0) + 1);
  const rare = [...freq.entries()].filter(([, c]) => c === 1).sort((a, b) => b[0].length - a[0].length)[0]?.[0] || 'bamboo';
  const typo = COMMON.length > 3 ? COMMON.slice(0, 2) + COMMON[3] + COMMON[2] + COMMON.slice(4) : COMMON;
  log(`search words:    common="${COMMON}" rare="${rare}" typo="${typo}"`);
  log();

  for (const sid of [BIG, smallId]) {
    const slug = stores.get(sid);
    const g = `store ${sid}`;
    const first = await timed(`/api/catalog/products?storeId=${sid}&limit=20`);
    const rows = Array.isArray(first.body?.data) ? first.body.data : [];
    const productId = rows[0]?.id ?? 1;
    const category = rows[0]?.category ?? 'Apparel';

    // walk the keyset cursors to a deep page
    let cursor = nextCursorOf(first.body?.meta);
    let depth = 1;
    while (cursor && depth < DEEP) {
      const r = await timed(`/api/catalog/products?storeId=${sid}&limit=20&cursor=${encodeURIComponent(cursor)}`);
      const next = nextCursorOf(r.body?.meta);
      if (!next) break;
      cursor = next;
      depth++;
    }

    await measure(g, 'store home', `/api/catalog/stores/${encodeURIComponent(slug)}`, PAGE_LIMIT);
    await measure(g, 'product list, page 1', `/api/catalog/products?storeId=${sid}&limit=20`, PAGE_LIMIT);
    if (cursor && depth > 1)
      await measure(g, `product list, keyset page ${depth + 1}`, `/api/catalog/products?storeId=${sid}&limit=20&cursor=${encodeURIComponent(cursor)}`, PAGE_LIMIT);
    else log(`note: ${g} has a single page, no deep keyset page to measure`);
    await measure(g, 'product page', `/api/catalog/products/${productId}`, PAGE_LIMIT);
    await measure(g, 'category filter', `/api/catalog/products?storeId=${sid}&category=${encodeURIComponent(category)}&limit=20`, PAGE_LIMIT);
    await measure(g, `search "${COMMON}" in store`, `/api/search?q=${COMMON}&storeId=${sid}`, SEARCH_LIMIT);
    await measure(g, `search typo "${typo}" in store`, `/api/search?q=${typo}&storeId=${sid}`, SEARCH_LIMIT);
    await measure(
      g,
      'search with filters',
      `/api/search?q=${COMMON}&storeId=${sid}&category=${encodeURIComponent(category)}&minPrice=10&maxPrice=500`,
      SEARCH_LIMIT,
    );
  }

  const gl = 'all stores';
  await measure(gl, 'stores list', '/api/catalog/stores?limit=20', PAGE_LIMIT);
  await measure(gl, 'categories', '/api/catalog/categories', PAGE_LIMIT);
  await measure(gl, `search "${COMMON}"`, `/api/search?q=${COMMON}`, SEARCH_LIMIT);
  await measure(gl, `search rare word "${rare}"`, `/api/search?q=${rare}`, SEARCH_LIMIT);
  await measure(gl, `search typo "${typo}"`, `/api/search?q=${typo}`, SEARCH_LIMIT);
  await measure(
    gl,
    'search with filters',
    `/api/search?q=${COMMON}&category=Apparel&minPrice=10&maxPrice=500&size=50`,
    SEARCH_LIMIT,
  );

  log();
  log(`${'group'.padEnd(11)} ${'endpoint'.padEnd(38)} ${'p50 ms'.padStart(8)} ${'p95 ms'.padStart(8)} ${'max ms'.padStart(8)} ${'limit'.padStart(6)}  result`);
  for (const r of results) {
    log(
      `${r.group.padEnd(11)} ${r.name.padEnd(38)} ${f1(r.p50).padStart(8)} ${f1(r.p95).padStart(8)} ${f1(r.max).padStart(8)} ${String(r.limit).padStart(6)}  ${r.ok ? 'ok' : `FAIL${r.bad ? ` (${r.bad} non-200)` : ''}`}`,
    );
  }
  const failed = results.filter((r) => !r.ok);
  log();
  log(`RESULT: ${failed.length === 0 ? 'PASS' : `FAIL (${failed.length} endpoint(s) over the limit)`}  [${results.length} endpoints x ${RUNS} calls]`);
  if (OUT) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, lines.join('\n') + '\n');
    console.log(`evidence: ${path.relative(process.cwd(), path.resolve(OUT)).split(path.sep).join("/")}`);
  }
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
