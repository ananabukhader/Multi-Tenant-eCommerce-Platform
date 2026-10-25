// Structured JSON logger: prints to console and (if SHIP_LOGS=true) bulk-ships to
// Elasticsearch index souqly-logs-YYYY.MM.DD every 5 s. Never throws.
import { config } from '../config.js';
import { es } from './elastic.js';

let buffer = [];

function write(level, msg, fields = {}) {
  const doc = { '@timestamp': new Date().toISOString(), level, msg, service: 'souqly-api', env: config.env, ...fields };
  (level === 'error' ? console.error : console.log)(JSON.stringify(doc));
  if (config.shipLogs) buffer.push(doc);
}

async function flush() {
  if (!buffer.length) return;
  const docs = buffer;
  buffer = [];
  const index = `souqly-logs-${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}`;
  try {
    await es.bulk({ operations: docs.flatMap((d) => [{ index: { _index: index } }, d]) });
  } catch (err) {
    console.error('[logger] ship failed:', err.message);
  }
}

if (config.shipLogs) setInterval(flush, 5000).unref();

export const logger = {
  info: (msg, f) => write('info', msg, f),
  warn: (msg, f) => write('warn', msg, f),
  error: (msg, f) => write('error', msg, f),
  flush,
};
