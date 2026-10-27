import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cursor-paginated list. `fetchPage({ ...filters, cursor })` must resolve to { data, meta: { nextCursor } }.
 * Changing `filters` reloads from the first page; answers of outdated requests are ignored.
 */
export function usePagedList(fetchPage, filters) {
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const key = JSON.stringify(filters);

  const load = useCallback(async (cursor) => {
    const request = ++latest.current;
    setLoading(true);
    setError('');
    try {
      const { data, meta } = await fetchPage({ ...JSON.parse(key), cursor });
      if (request !== latest.current) return;
      setItems((prev) => (cursor ? [...prev, ...data] : data));
      setNextCursor(meta?.nextCursor ?? null);
    } catch (err) {
      if (request === latest.current) setError(err.message);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [fetchPage, key]);

  useEffect(() => { load(null); }, [load]);

  const loadMore = () => nextCursor && load(nextCursor);
  const patchItem = (id, patch) => setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  return { items, loading, error, hasMore: Boolean(nextCursor), loadMore, patchItem };
}
