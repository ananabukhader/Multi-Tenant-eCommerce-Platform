// Usage: node scripts/ops/build-dashboard.mjs        (rewrites monitoring/kibana-dashboard.ndjson)
//   Builds the Kibana saved objects of the "Souqly platform health" dashboard: the request panels that read the API
//   request logs (souqly-logs-*) plus the operations panels that read the collector indexes (souqly-health-*,
//   souqly-routes-*, souqly-stores-*) and the alerts index (souqly-alerts). Import with:
//     curl -X POST "$KIBANA_URL/api/saved_objects/_import?overwrite=true" -H "kbn-xsrf: true" --form file=@monitoring/kibana-dashboard.ndjson
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../monitoring/kibana-dashboard.ndjson');
const now = '2026-12-17T12:00:00.000Z';
const existing = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
// keep the request panels (they read the API logs); drop everything this script generates, so it can run again
const generated = /^souqly-(ops-|health$|routes$|stores$|alerts$)/;
const kept = existing.filter((o) => o.type !== 'dashboard' && !generated.test(o.id));
const oldDashboard = existing.find((o) => o.type === 'dashboard' && o.id === 'souqly-platform-health');

const dataViews = [
  ['souqly-health', 'souqly-health-*'], ['souqly-routes', 'souqly-routes-*'],
  ['souqly-stores', 'souqly-stores-*'], ['souqly-alerts', 'souqly-alerts*'],
].map(([id, title]) => ({
  attributes: { name: title, timeFieldName: '@timestamp', title },
  coreMigrationVersion: '8.8.0', created_at: now, id, managed: false, references: [], type: 'index-pattern', typeMigrationVersion: '8.0.0', updated_at: now, version: 'WzUsMV0=',
}));

const col = (label, operationType, sourceField, extra = {}) => ({
  dataType: 'number', isBucketed: false, label, operationType, sourceField, scale: 'ratio', params: { emptyAsNull: false }, ...extra,
});
const timeCol = { dataType: 'date', isBucketed: true, label: '@timestamp', operationType: 'date_histogram', params: { dropPartials: false, includeEmptyRows: true, interval: '1m' }, scale: 'interval', sourceField: '@timestamp' };
const termsCol = (field, size = 10, orderBy = 'y') => ({
  dataType: 'string', isBucketed: true, label: `Top values of ${field}`, operationType: 'terms', scale: 'ordinal', sourceField: field,
  params: { size, orderBy: { type: 'column', columnId: orderBy }, orderDirection: 'desc', otherBucket: false, missingBucket: false },
});

function lens(id, title, dataView, visualizationType, columns, visualization, query = '') {
  return {
    attributes: { description: '', title, visualizationType, state: {
      adHocDataViews: {}, filters: [], internalReferences: [], query: { language: 'kuery', query },
      datasourceStates: { formBased: { layers: { layer1: { columnOrder: Object.keys(columns), columns, incompleteColumns: {}, sampling: 1 } } } },
      visualization,
    } },
    coreMigrationVersion: '8.8.0', created_at: now, id, managed: false, type: 'lens', typeMigrationVersion: '8.9.0', updated_at: now, version: 'WzYsMV0=',
    references: [{ id: dataView, name: 'indexpattern-datasource-layer-layer1', type: 'index-pattern' }],
  };
}
const xy = (id, title, dv, y, opts = {}) => {
  const { breakdown, seriesType = 'line', query = '', label = title, format } = opts;
  const columns = { x: timeCol, y: { ...y, label } };
  if (format) columns.y.params = { ...columns.y.params, format: { id: format, params: { decimals: 1 } } };
  const layer = { accessors: ['y'], layerId: 'layer1', layerType: 'data', position: 'top', seriesType, showGridlines: false, xAccessor: 'x' };
  if (breakdown) { columns.split = termsCol(breakdown, opts.size || 8); layer.splitAccessor = 'split'; }
  const order = breakdown ? ['split', 'x', 'y'] : ['x', 'y'];
  const ordered = Object.fromEntries(order.map((k) => [k, columns[k]]));
  return lens(id, title, dv, 'lnsXY', ordered, { layers: [layer], legend: { isVisible: !!breakdown, position: 'right' }, preferredSeriesType: seriesType, valueLabels: 'hide' }, query);
};
const metric = (id, title, dv, y, query = '') => lens(id, title, dv, 'lnsMetric', { m: { ...y, label: title } }, { layerId: 'layer1', layerType: 'data', metricAccessor: 'm' }, query);
const table = (id, title, dv, columns, query = '') => lens(id, title, dv, 'lnsDatatable', columns, {
  layerId: 'layer1', layerType: 'data', columns: Object.keys(columns).map((columnId) => ({ columnId, isTransposed: false })),
}, query);

const platform = 'kind : "platform"';
const lastOf = (field) => col(field, 'last_value', field, { dataType: 'number', params: { sortField: '@timestamp' }, filter: undefined });

const objects = [
  metric('souqly-ops-api-status', 'API up (1 = yes)', 'souqly-health', col('API', 'last_value', 'api_up', { params: { sortField: '@timestamp' } }), platform),
  metric('souqly-ops-mysql-status', 'MySQL up (1 = yes)', 'souqly-health', col('MySQL', 'last_value', 'mysql_up', { params: { sortField: '@timestamp' } }), platform),
  metric('souqly-ops-redis-status', 'Redis up (1 = yes)', 'souqly-health', col('Redis', 'last_value', 'redis_up', { params: { sortField: '@timestamp' } }), platform),
  metric('souqly-ops-es-status', 'Elasticsearch up (1 = yes)', 'souqly-health', col('Elasticsearch', 'last_value', 'es_up', { params: { sortField: '@timestamp' } }), platform),
  metric('souqly-ops-backup-age', 'Age of the last backup (hours)', 'souqly-health', col('Backup age h', 'last_value', 'backup_age_h', { params: { sortField: '@timestamp' } }), platform),
  metric('souqly-ops-disk-free', 'Disk free (GB)', 'souqly-health', col('Disk free GB', 'last_value', 'disk_free_gb', { params: { sortField: '@timestamp' } }), platform),
  xy('souqly-ops-req-rate', 'Request rate (requests per minute)', 'souqly-health', col('r', 'max', 'req_per_min'), { query: platform }),
  xy('souqly-ops-p95', 'p95 latency (ms)', 'souqly-health', col('r', 'max', 'p95_ms'), { query: platform }),
  xy('souqly-ops-5xx', '5xx responses per sample', 'souqly-health', col('r', 'sum', 'err5xx_count'), { query: platform, seriesType: 'bar' }),
  xy('souqly-ops-threads', 'MySQL threads connected', 'souqly-health', col('r', 'max', 'mysql_threads_connected'), { query: platform }),
  xy('souqly-ops-slow', 'MySQL slow queries (per sample)', 'souqly-health', col('r', 'sum', 'mysql_slow_queries_delta'), { query: platform, seriesType: 'bar' }),
  xy('souqly-ops-lockwaits', 'InnoDB row lock waits (per sample)', 'souqly-health', col('r', 'sum', 'mysql_row_lock_waits_delta'), { query: platform, seriesType: 'bar' }),
  xy('souqly-ops-deadlocks', 'Deadlocks (per sample)', 'souqly-health', col('r', 'sum', 'mysql_deadlocks_delta'), { query: platform, seriesType: 'bar' }),
  xy('souqly-ops-bphit', 'Buffer pool hit ratio (%)', 'souqly-health', col('r', 'min', 'buffer_pool_hit_ratio'), { query: platform }),
  xy('souqly-ops-replag', 'Replica lag (s)', 'souqly-health', col('r', 'max', 'replica_lag_s'), { query: platform }),
  xy('souqly-ops-routes-p95', 'p95 latency by route (ms)', 'souqly-routes', col('r', 'max', 'p95_ms'), { breakdown: 'route', size: 6 }),
  xy('souqly-ops-routes-5xx', '5xx by route', 'souqly-routes', col('r', 'sum', 'err5xx_count'), { breakdown: 'route', size: 6, seriesType: 'bar' }),
  xy('souqly-ops-stores-traffic', 'Traffic per store (requests per sample)', 'souqly-stores', col('r', 'sum', 'req_count'), { breakdown: 'store_id', size: 8, seriesType: 'area' }),
  table('souqly-ops-alerts', 'Alerts (souqly-alerts)', 'souqly-alerts', {
    rule: termsCol('rule_name', 20, 'n'),
    status: { dataType: 'string', isBucketed: false, label: 'Last status', operationType: 'last_value', sourceField: 'status', scale: 'ordinal', params: { sortField: '@timestamp' } },
    at: { dataType: 'date', isBucketed: false, label: 'Last change', operationType: 'max', sourceField: '@timestamp', scale: 'ratio', params: {} },
    n: col('Events', 'count', '___records___'),
  }),
  xy('souqly-ops-alerts-timeline', 'Alert events over time', 'souqly-alerts', col('r', 'count', '___records___'), { breakdown: 'status', size: 4, seriesType: 'bar' }),
];
// the alerts table orders its rows by the Events column
objects.find((o) => o.id === 'souqly-ops-alerts').attributes.state.datasourceStates.formBased.layers.layer1.columns.rule.params.orderBy = { type: 'column', columnId: 'n' };

// dashboard layout (grid is 48 wide)
const old = kept.filter((o) => o.type === 'lens').map((o) => o.id);
const layout = [
  ['souqly-ops-api-status', 8, 5], ['souqly-ops-mysql-status', 8, 5], ['souqly-ops-redis-status', 8, 5], ['souqly-ops-es-status', 8, 5],
  ['souqly-ops-backup-age', 8, 5], ['souqly-ops-disk-free', 8, 5],
  ['souqly-ops-req-rate', 16, 10], ['souqly-ops-p95', 16, 10], ['souqly-ops-5xx', 16, 10],
  ['souqly-ops-threads', 16, 10], ['souqly-ops-slow', 16, 10], ['souqly-ops-lockwaits', 16, 10],
  ['souqly-ops-deadlocks', 16, 10], ['souqly-ops-bphit', 16, 10],
  // the replica lag panel shows a red "Missing field" error while no replica has reported a lag: it is added with WITH_REPLICA=1
  ...(process.env.WITH_REPLICA === '1' ? [['souqly-ops-replag', 16, 10]] : []),
  ['souqly-ops-routes-p95', 24, 12], ['souqly-ops-routes-5xx', 24, 12],
  ['souqly-ops-stores-traffic', 48, 12],
  ['souqly-ops-alerts', 28, 12], ['souqly-ops-alerts-timeline', 20, 12],
  ...old.map((id) => [id, 16, 12]),
];
let x = 0, y = 0, rowH = 0;
const panels = [], references = [];
layout.forEach(([id, w, h], i) => {
  if (x + w > 48) { x = 0; y += rowH; rowH = 0; }
  // metric tiles already print their label, so the panel title is hidden (otherwise it shows twice)
  const vt = [...objects, ...kept].find((o) => o.id === id)?.attributes.visualizationType;
  const embeddableConfig = vt === 'lnsMetric' ? { enhancements: {}, hidePanelTitles: true } : { enhancements: {} };
  panels.push({ type: 'lens', gridData: { x, y, w, h, i: String(i) }, panelIndex: String(i), embeddableConfig, panelRefName: `panel_${i}` });
  references.push({ id, name: `panel_${i}`, type: 'lens' });
  x += w; rowH = Math.max(rowH, h);
});
const dashboard = {
  attributes: {
    description: 'Health of the Souqly platform: API, MySQL, Redis, Elasticsearch, latency, errors, backups, alerts and traffic per store.',
    kibanaSavedObjectMeta: { searchSourceJSON: JSON.stringify({ filter: [], query: { language: 'kuery', query: '' } }) },
    optionsJSON: oldDashboard?.attributes.optionsJSON || '{"useMargins":true,"syncColors":false,"syncCursor":true,"syncTooltips":false,"hidePanelTitles":false}',
    panelsJSON: JSON.stringify(panels), timeRestore: true, timeFrom: 'now-1h', timeTo: 'now', refreshInterval: { pause: false, value: 15000 },
    title: 'Souqly platform health', version: 1,
  },
  coreMigrationVersion: '8.8.0', created_at: now, id: 'souqly-platform-health', managed: false, references, type: 'dashboard', typeMigrationVersion: '10.2.0', updated_at: now, version: 'WzEwLDFd',
};

const out = [...kept.filter((o) => o.type === 'index-pattern'), ...dataViews, ...kept.filter((o) => o.type === 'lens'), ...objects, dashboard];
writeFileSync(file, out.map((o) => JSON.stringify(o)).join('\n') + '\n');
console.log(`wrote ${out.length} saved objects (${panels.length} panels) to monitoring/kibana-dashboard.ndjson`);
