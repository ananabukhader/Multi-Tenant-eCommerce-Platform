// Usage: node scripts/ops/collector.mjs            (runs until stopped; ONCE=1 collects one sample and exits)
//   Every INTERVAL_MS (15000) ships one sample of platform health to Elasticsearch:
//     souqly-health-YYYY.MM.DD   one document per sample (kind=platform): API /api/health (MySQL, Redis, Elasticsearch),
//                                request rate, p95 latency and 5xx count over the last minute, MySQL threads connected,
//                                slow queries / row lock waits / deadlocks (change since the previous sample), buffer pool
//                                hit ratio, replica lag (only if the server is a replica), disk free, age of the last backup
//     souqly-routes-YYYY.MM.DD   one document per route and sample: requests, p95, 5xx
//     souqly-stores-YYYY.MM.DD   one document per store and sample: requests, p95, 5xx (traffic per store)
//   Settings (environment, or server/.env): API_URL (http://localhost:4000), ELASTIC_URL (http://localhost:9200),
//   MYSQL_HOST/MYSQL_PORT/MYSQL_USER/MYSQL_PASSWORD (the account needs PROCESS and REPLICATION CLIENT for deadlocks and
//   replica lag; without them those two fields are left out), REDIS_URL, BACKUP_LOG (/var/backups/souqly/logs/backup.log),
//   DISK_PATH (/), INTERVAL_MS, LOGS_INDEX (souqly-logs-*).
//   The password is only read from the environment; nothing is written to disk.
import { createRequire } from 'node:module';
import { readFile, statfs } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRequire = createRequire(path.join(here, '../../server/package.json'));
try { serverRequire('dotenv').config({ path: path.join(here, '../../server/.env') }); } catch { /* no .env: use the environment */ }
const mysql = serverRequire('mysql2/promise');

const env = process.env;
const API_URL = (env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
const ES_URL = (env.ELASTIC_URL || 'http://localhost:9200').replace(/\/$/, '');
const REDIS_URL = new URL(env.REDIS_URL || 'redis://localhost:6379');
const BACKUP_LOG = env.BACKUP_LOG || '/var/backups/souqly/logs/backup.log';
const DISK_PATH = env.DISK_PATH || '/';
const INTERVAL_MS = Number(env.INTERVAL_MS || 15000);
const LOGS_INDEX = env.LOGS_INDEX || 'souqly-logs-*';
const WINDOW = env.WINDOW || '60s';

const pool = mysql.createPool({
  host: env.MYSQL_HOST || '127.0.0.1', port: Number(env.MYSQL_PORT || 3306),
  user: env.MYSQL_USER, password: env.MYSQL_PASSWORD, connectionLimit: 2, connectTimeout: 3000,
});

const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, '.');
const withTimeout = (p, ms = 3000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function es(method, url, body) {
  const res = await withTimeout(fetch(ES_URL + url, {
    method, headers: { 'content-type': 'application/json' }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  }), 8000);
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${JSON.stringify(json)?.slice(0, 200)}`);
  return json;
}

// ---- index templates: keyword fields so that Kibana can group by route, store and rule ----
async function ensureTemplates() {
  const base = { settings: { number_of_shards: 1, number_of_replicas: 0 } };
  const kw = { type: 'keyword' };
  const templates = {
    'souqly-health': { index_patterns: ['souqly-health-*'], template: { ...base, mappings: { properties: { '@timestamp': { type: 'date' }, kind: kw, host: kw, replica_lag_s: { type: 'double' } } } } },
    'souqly-routes': { index_patterns: ['souqly-routes-*'], template: { ...base, mappings: { properties: { '@timestamp': { type: 'date' }, route: kw } } } },
    'souqly-stores': { index_patterns: ['souqly-stores-*'], template: { ...base, mappings: { properties: { '@timestamp': { type: 'date' }, store_id: kw } } } },
    'souqly-alerts': { index_patterns: ['souqly-alerts*'], template: { ...base, mappings: { properties: { '@timestamp': { type: 'date' }, rule_name: kw, status: kw, message: { type: 'text' }, rule_id: kw, group: kw } } } },
  };
  for (const [name, body] of Object.entries(templates)) await es('PUT', `/_index_template/${name}`, body);
}

// ---- checks ----
async function apiHealth() {
  try {
    const res = await withTimeout(fetch(`${API_URL}/api/health`), 4000);
    const j = await res.json();
    const d = j.data || {};
    return { api_up: 1, mysql_up: d.mysql === 'up' ? 1 : 0, redis_up: d.redis === 'up' ? 1 : 0, es_up: d.elasticsearch === 'up' ? 1 : 0 };
  } catch {
    return { api_up: 0 };
  }
}

function redisPing() {
  return withTimeout(new Promise((resolve) => {
    const s = net.connect({ host: REDIS_URL.hostname, port: Number(REDIS_URL.port || 6379) });
    s.once('connect', () => s.write('PING\r\n'));
    s.once('data', (b) => { s.destroy(); resolve(b.toString().startsWith('+PONG') || b.toString().startsWith('-NOAUTH') ? 1 : 0); });
    s.once('error', () => resolve(0));
  }), 2000).catch(() => 0);
}

const mysqlState = { prev: null, warned: new Set() };
async function mysqlStats() {
  const out = {};
  try {
    const [rows] = await withTimeout(pool.query(
      `SHOW GLOBAL STATUS WHERE Variable_name IN ('Threads_connected','Slow_queries','Innodb_row_lock_waits','Innodb_buffer_pool_reads','Innodb_buffer_pool_read_requests')`));
    const s = Object.fromEntries(rows.map((r) => [r.Variable_name, Number(r.Value)]));
    out.mysql_threads_connected = s.Threads_connected;
    let deadlocks = null;
    try {
      const [d] = await pool.query(`SELECT COUNT FROM information_schema.INNODB_METRICS WHERE NAME = 'lock_deadlocks'`);
      deadlocks = d[0] ? Number(d[0].COUNT) : null;
    } catch (e) { if (!mysqlState.warned.has('deadlocks')) { mysqlState.warned.add('deadlocks'); console.warn('deadlock counter not readable (needs PROCESS):', e.message); } }
    const prev = mysqlState.prev;
    if (prev) {
      out.mysql_slow_queries_delta = Math.max(0, s.Slow_queries - prev.s.Slow_queries);
      out.mysql_row_lock_waits_delta = Math.max(0, s.Innodb_row_lock_waits - prev.s.Innodb_row_lock_waits);
      if (deadlocks !== null && prev.deadlocks !== null) out.mysql_deadlocks_delta = Math.max(0, deadlocks - prev.deadlocks);
      const reads = s.Innodb_buffer_pool_reads - prev.s.Innodb_buffer_pool_reads;
      const reqs = s.Innodb_buffer_pool_read_requests - prev.s.Innodb_buffer_pool_read_requests;
      if (reqs > 0) out.buffer_pool_hit_ratio = Math.round((1 - reads / reqs) * 10000) / 100;
    }
    if (!('buffer_pool_hit_ratio' in out) && s.Innodb_buffer_pool_read_requests > 0) {
      out.buffer_pool_hit_ratio = Math.round((1 - s.Innodb_buffer_pool_reads / s.Innodb_buffer_pool_read_requests) * 10000) / 100;
    }
    mysqlState.prev = { s, deadlocks };
    out.mysql_direct_up = 1;
    try {
      const [r] = await pool.query('SHOW REPLICA STATUS');
      if (r[0] && r[0].Seconds_Behind_Source !== undefined) out.replica_lag_s = r[0].Seconds_Behind_Source === null ? 9999 : Number(r[0].Seconds_Behind_Source);
    } catch { /* no privilege or not a replica */ }
  } catch (e) {
    out.mysql_direct_up = 0;
    mysqlState.prev = null;
  }
  return out;
}

async function diskFree() {
  try {
    const s = await statfs(DISK_PATH);
    return { disk_free_gb: Math.round((s.bavail * s.bsize) / 1e8) / 10, disk_free_pct: Math.round((s.bavail / s.blocks) * 1000) / 10 };
  } catch { return {}; }
}

async function backupAge() {
  try {
    const lines = (await readFile(BACKUP_LOG, 'utf8')).split('\n').filter((l) => / OK full backup /.test(l));
    if (!lines.length) return { backup_age_h: 9999 };
    const t = new Date(lines[lines.length - 1].slice(0, 19).replace(' ', 'T'));
    return { backup_age_h: Math.round(((Date.now() - t.getTime()) / 3600000) * 100) / 100 };
  } catch { return {}; }
}

// request statistics of the last minute from the API request logs
async function requestStats() {
  const q = {
    size: 0,
    query: { bool: { filter: [{ term: { msg: 'request' } }, { range: { '@timestamp': { gte: `now-${WINDOW}` } } }] } },
    aggs: {
      p: { percentiles: { field: 'durationMs', percents: [50, 95] } },
      e5: { filter: { range: { status: { gte: 500 } } } },
      routes: { terms: { field: 'route.keyword', size: 50 }, aggs: { p: { percentiles: { field: 'durationMs', percents: [95] } }, e5: { filter: { range: { status: { gte: 500 } } } } } },
      stores: { terms: { field: 'storeId', size: 100 }, aggs: { p: { percentiles: { field: 'durationMs', percents: [95] } }, e5: { filter: { range: { status: { gte: 500 } } } } } },
    },
  };
  try {
    const r = await es('POST', `/${LOGS_INDEX}/_search?ignore_unavailable=true&allow_no_indices=true`, q);
    const total = r.hits.total.value;
    const num = (v) => (v === null || v === undefined ? 0 : Math.round(v * 10) / 10);
    const secs = Number(WINDOW.replace('s', '')) || 60;
    return {
      platform: { req_count: total, req_per_min: Math.round((total * 60) / secs * 10) / 10, p50_ms: num(r.aggregations.p.values['50.0']), p95_ms: num(r.aggregations.p.values['95.0']),
        err5xx_count: r.aggregations.e5.doc_count, err5xx_rate: total ? Math.round((r.aggregations.e5.doc_count / total) * 10000) / 100 : 0 },
      routes: r.aggregations.routes.buckets.map((b) => ({ route: b.key, req_count: b.doc_count, p95_ms: num(b.p.values['95.0']), err5xx_count: b.e5.doc_count })),
      stores: r.aggregations.stores.buckets.map((b) => ({ store_id: String(b.key), req_count: b.doc_count, p95_ms: num(b.p.values['95.0']), err5xx_count: b.e5.doc_count })),
    };
  } catch (e) {
    console.warn('request stats failed:', e.message);
    return { platform: {}, routes: [], stores: [] };
  }
}

async function sample() {
  const [health, redisDirect, my, disk, backup, req] = await Promise.all([apiHealth(), redisPing(), mysqlStats(), diskFree(), backupAge(), requestStats()]);
  // The API answer is the primary source; when the API itself is down, the direct checks stand in for it.
  const mysql_up = health.api_up ? health.mysql_up : (my.mysql_direct_up ?? 0);
  const redis_up = health.api_up ? health.redis_up : redisDirect;
  const ts = new Date().toISOString();
  const platform = { '@timestamp': ts, kind: 'platform', host: env.COLLECTOR_HOST || 'local', ...health, mysql_up, redis_up, redis_direct_up: redisDirect, ...my, ...disk, ...backup, ...req.platform };
  const lines = [];
  const idx = (prefix, doc) => lines.push(JSON.stringify({ index: { _index: `${prefix}-${day()}` } }), JSON.stringify(doc));
  idx('souqly-health', platform);
  for (const r of req.routes) idx('souqly-routes', { '@timestamp': ts, ...r });
  for (const s of req.stores) idx('souqly-stores', { '@timestamp': ts, ...s });
  const res = await es('POST', '/_bulk', lines.join('\n') + '\n');
  if (res.errors) console.warn('bulk errors:', JSON.stringify(res.items.filter((i) => i.index.error).slice(0, 2)));
  console.log(`${ts} api=${platform.api_up} mysql=${mysql_up} redis=${redis_up} es=${platform.es_up ?? '-'} req/min=${platform.req_per_min ?? '-'} p95=${platform.p95_ms ?? '-'}ms 5xx=${platform.err5xx_count ?? '-'} threads=${platform.mysql_threads_connected ?? '-'} backup_age_h=${platform.backup_age_h ?? '-'}`);
  return platform;
}

async function main() {
  await ensureTemplates();
  if (env.ONCE === '1') { const p = await sample(); console.log(JSON.stringify(p)); await pool.end(); return; }
  console.log(`collector started: every ${INTERVAL_MS} ms -> ${ES_URL}`);
  const loop = async () => { try { await sample(); } catch (e) { console.error('sample failed:', e.message); } };
  await loop();
  setInterval(loop, INTERVAL_MS);
}
main().catch((e) => { console.error(e); process.exit(1); });
