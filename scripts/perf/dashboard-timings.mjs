#!/usr/bin/env node
// Usage: node scripts/perf/dashboard-timings.mjs [--out docs/evidence/final/speed/dashboard.txt]
//          [--base http://localhost:4000] [--runs 10] [--anchor 2026-09-13] [--spread 60]
//          [--big 1] [--big-user merchant:2:1:1] [--small 200] [--small-user merchant:21:20:200]
//   Times GET /api/merchant/sales (totals, status counts, top products, daily series) for the largest store and a
//   small store, for period = day, week, month and year. For each one:
//     MISS = RUNS calls with a different anchor date each (a new Redis cache key, so the database does the work)
//     HIT  = RUNS repeated calls of one anchor (served from the Redis cache)
//   after one uncounted warm-up call. The X-Cache response header is checked and counted. Prints p50 / p95 / max in ms.
//   Exit code 1 if any MISS p95 is above 2000 ms, or any call is not HTTP 200.
//   Needs the API started with DEV_AUTH=true (`npm start`, not --watch) and Redis running. The dev users are
//   "role:accountId:tenantId:storeId" of a merchant of that store (check the accounts table if the ids differ).
//   --anchor: the last day with orders (the course data ends around 2026-09-13); --spread: how many days back
//   the MISS anchors are taken from (keep the windows inside the data).
//   Optional header data: MYSQL_USER and MYSQL_PWD in the environment (never printed) add the MySQL version,
//   buffer pool and row counts to the header.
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
const RUNS = Number(opt('runs', 10));
const ANCHOR = opt('anchor', '2026-09-13');
const SPREAD = Number(opt('spread', 60));
const STORES = [
  { id: Number(opt('big', 1)), user: opt('big-user', 'merchant:2:1:1'), label: 'largest store' },
  { id: Number(opt('small', 200)), user: opt('small-user', 'merchant:21:20:200'), label: 'small store' },
];
const PERIODS = ['day', 'week', 'month', 'year'];
const OUT = opt('out', '');
const LIMIT_MS = 2000;

const lines = [];
const log = (s = '') => {
  console.log(s);
  lines.push(s);
};

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
const f1 = (n) => n.toFixed(1);

async function timed(p, user) {
  const t = performance.now();
  const res = await fetch(BASE + p, { headers: { 'x-dev-user': user } });
  const text = await res.text();
  const ms = performance.now() - t;
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { ms, status: res.status, cache: res.headers.get('x-cache') || '-', bytes: text.length, body };
}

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
      "SELECT CONCAT(table_name, '=', table_rows) FROM information_schema.tables WHERE table_schema='shopdb' AND table_name IN ('stores','products','customers','orders','order_items','payments','events') ORDER BY table_name",
    )
      .split('\n')
      .join(', ');
    return [`mysql: ${v}`, `row_counts (estimate): ${rc}`];
  } catch (e) {
    return [`mysql: unavailable (${String(e.message).split('\n')[0]})`];
  }
}

const results = [];
let notOk = 0;

async function measure(store, period, kind) {
  const path0 = (anchor) => `/api/merchant/sales?period=${period}&anchor=${anchor}`;
  const times = [];
  const cacheSeen = {};
  let bad = 0;
  if (kind === 'MISS') {
    await timed(path0(addDays(ANCHOR, -(SPREAD + 1))), store.user); // warm-up with its own anchor, not counted
    for (let i = 0; i < RUNS; i++) {
      const r = await timed(path0(addDays(ANCHOR, -1 - (i % SPREAD))), store.user);
      times.push(r.ms);
      cacheSeen[r.cache] = (cacheSeen[r.cache] || 0) + 1;
      if (r.status !== 200) bad++;
    }
  } else {
    await timed(path0(ANCHOR), store.user); // fills the cache, not counted
    for (let i = 0; i < RUNS; i++) {
      const r = await timed(path0(ANCHOR), store.user);
      times.push(r.ms);
      cacheSeen[r.cache] = (cacheSeen[r.cache] || 0) + 1;
      if (r.status !== 200) bad++;
    }
  }
  const sorted = [...times].sort((a, b) => a - b);
  const row = { store: store.id, label: store.label, period, kind, p50: pct(sorted, 50), p95: pct(sorted, 95), max: sorted.at(-1), bad, cache: cacheSeen };
  results.push(row);
  notOk += bad;
  log(
    `${String(store.id).padEnd(5)} ${period.padEnd(6)} ${kind.padEnd(5)} p50 ${f1(row.p50).padStart(8)}  p95 ${f1(row.p95).padStart(8)}  max ${f1(row.max).padStart(8)} ms   X-Cache: ${JSON.stringify(cacheSeen)}${bad ? `   NOT 200: ${bad}` : ''}`,
  );
}

async function main() {
  log('# Merchant dashboard timings (GET /api/merchant/sales)');
  log(`date_utc:        ${new Date().toISOString().replace('T', ' ').slice(0, 19)}`);
  log(`command:         node scripts/perf/dashboard-timings.mjs ${args.join(' ')}`.trimEnd());
  log(`api:             ${BASE}   runs: ${RUNS}   anchor: ${ANCHOR}   spread: ${SPREAD} days`);
  log(`machine:         ${os.cpus()[0]?.model?.trim()}, ${os.cpus().length} logical CPUs, ${Math.round(os.totalmem() / 1048576)} MB RAM, ${os.type()} ${os.release()}`);
  log(`node:            ${process.version}`);
  for (const l of mysqlInfo()) log(l);
  log();

  const probe = await timed(`/api/merchant/sales?period=month&anchor=${ANCHOR}`, STORES[0].user);
  if (probe.status !== 200) {
    log(`error: probe call returned HTTP ${probe.status}. Is the API running with DEV_AUTH=true and is ${STORES[0].user} a merchant of store ${STORES[0].id}?`);
    process.exitCode = 1;
    return;
  }
  const data = probe.body?.data ?? probe.body;
  log(`response parts: ${data && typeof data === 'object' ? Object.keys(data).join(', ') : '(unknown)'}   (${probe.bytes} bytes, store ${STORES[0].id}, month)`);
  log();
  log('store period kind  timings (ms)');
  for (const store of STORES) {
    for (const period of PERIODS) {
      await measure(store, period, 'MISS');
      await measure(store, period, 'HIT');
    }
  }

  const missMax = Math.max(...results.filter((r) => r.kind === 'MISS').map((r) => r.p95));
  const hitMax = Math.max(...results.filter((r) => r.kind === 'HIT').map((r) => r.p95));
  const over = results.filter((r) => r.kind === 'MISS' && r.p95 > LIMIT_MS);
  log();
  log(`slowest MISS p95: ${f1(missMax)} ms (limit ${LIMIT_MS} ms)   slowest HIT p95: ${f1(hitMax)} ms`);
  log(over.length ? `RESULT: ${over.length} case(s) above ${LIMIT_MS} ms` : `RESULT: every dashboard call is below ${LIMIT_MS} ms (cache miss included)`);
  if (notOk) log(`RESULT: ${notOk} call(s) were not HTTP 200`);
  if (over.length || notOk) process.exitCode = 1;
}

try {
  await main();
} catch (e) {
  log(`error: ${e.message}`);
  process.exitCode = 1;
}
if (OUT) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${lines.join('\n')}\n`);
  console.log(`evidence: ${path.relative(process.cwd(), path.resolve(OUT)).split(path.sep).join("/")}`);
}
