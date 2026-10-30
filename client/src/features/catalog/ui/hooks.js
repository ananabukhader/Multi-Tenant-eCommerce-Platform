import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from './i18n.js';

/** Readable message for an ApiError (or a network failure). */
export function errorMessage(err) {
  if (!err) return '';
  switch (err.code) {
    case 'NOT_FOUND': return t('It may have been removed, or the link is wrong.');
    case 'SEARCH_UNAVAILABLE': return t('Search is temporarily unavailable. Please try again in a moment.');
    case 'PAGE_TOO_DEEP': return t('Only the first 10,000 results can be paged through. Narrow your search.');
    case 'INSUFFICIENT_STOCK': return t('Not enough stock for that quantity.');
    case 'CART_QUANTITY_LIMIT': return t('That is more than one cart can hold for this product.');
    case 'VALIDATION_ERROR': return t('Some of the filters are not valid.');
    default:
      // No JSON error body (e.g. the dev proxy answering 500/502 because the API is down) = the server is not reachable.
      if (!err.status || err.code === 'HTTP_ERROR') return t('Could not reach the server. Check that it is running.');
      return t('Something went wrong. Please try again.');
  }
}

/** Runs an async call and tracks loading / error. Previous data stays on screen while a refetch runs. */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => { if (alive) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (alive) setState({ data: null, loading: false, error }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}

/**
 * Cursor-paginated list: first page on mount / when deps change, then loadMore() appends the next page.
 * fetchPage(cursor) must resolve to { items, nextCursor }.
 */
export function useCursorList(fetchPage, deps) {
  const [state, setState] = useState({ items: [], nextCursor: null, loading: true, loadingMore: false, error: null, loaded: false });
  const generation = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const loadFirst = useCallback(() => {
    const gen = ++generation.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchRef.current(undefined)
      .then((page) => { if (gen === generation.current) setState({ items: page.items, nextCursor: page.nextCursor, loading: false, loadingMore: false, error: null, loaded: true }); })
      .catch((error) => { if (gen === generation.current) setState({ items: [], nextCursor: null, loading: false, loadingMore: false, error, loaded: true }); });
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(loadFirst, deps);

  const stateRef = useRef(state);
  stateRef.current = state;

  const loadMore = useCallback(() => {
    const { nextCursor, loadingMore } = stateRef.current;
    if (!nextCursor || loadingMore) return;
    const gen = generation.current;
    stateRef.current = { ...stateRef.current, loadingMore: true };
    setState((s) => ({ ...s, loadingMore: true }));
    fetchRef.current(nextCursor)
      .then((page) => { if (gen === generation.current) setState((p) => ({ ...p, items: [...p.items, ...page.items], nextCursor: page.nextCursor, loadingMore: false })); })
      .catch((error) => { if (gen === generation.current) setState((p) => ({ ...p, loadingMore: false, error })); });
  }, []);

  return { ...state, hasMore: !!state.nextCursor, loadMore, reload: loadFirst };
}

export function useDebounce(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Souqly` : 'Souqly';
  }, [title]);
}

const RECENT_KEY = 'souqly.recently-viewed';

function readRecent() {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.map(Number).filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

/** Ids of the last products this browser opened (kept only in this browser). */
export function useRecentlyViewed() {
  const [ids, setIds] = useState(readRecent);
  const track = useCallback((productId) => {
    setIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  }, []);
  return { ids, track };
}
