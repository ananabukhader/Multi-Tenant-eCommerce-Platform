// Keyset (cursor) pagination helpers. Cursor is an opaque base64url JSON of the last row's keys.
import { badRequest } from './errors.js';

export function parseLimit(raw, { def = 20, max = 100 } = {}) {
  const n = Number(raw ?? def);
  if (!Number.isInteger(n) || n < 1) return def;
  return Math.min(n, max);
}

export const encodeCursor = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export function decodeCursor(cursor) {
  if (!cursor) return null;
  try { return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); }
  catch { throw badRequest('INVALID_CURSOR', 'Invalid cursor'); }
}

/** Given limit+1 fetched rows, returns { items, nextCursor } using keyFn(lastRow). */
export function page(rows, limit, keyFn) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? encodeCursor(keyFn(items[items.length - 1])) : null };
}
