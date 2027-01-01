import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import api from '../utils/api';
import { readInvoiceProducts, loadInvoiceProducts } from '../utils/invoiceProductCache';

// Owned by the invoice form, so switching between items and preview keeps the catalogue.
export function useInvoiceCatalogue(resource = 'product', enabled = true, paged = false, cacheKey = null) {
  const cached = resource === 'product' ? readInvoiceProducts(cacheKey) : null;
  const [records, setRecords] = useState(() => cached?.data?.docs || []);
  const [loading, setLoading] = useState(!cached);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(() => Boolean(
    cached?.data?.hasNextPage ?? (cached?.data?.totalPages > 1),
  ));
  const nextBatch = useRef(null);
  const drainRequested = useRef(false);
  const loadMore = useCallback(() => nextBatch.current?.(false), []);
  const loadAll = useCallback(() => {
    drainRequested.current = true;
    return nextBatch.current?.(true);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let accumulated = [];
    const ids = new Set();
    let page = 1;
    let busy = false;
    let moreAvailable = true;
    let drain = !paged || drainRequested.current;
    setLoading(!(resource === 'product' && readInvoiceProducts(cacheKey)));
    setError('');
    const load = async (all = !paged) => {
      drain = drain || all;
      if (busy || !moreAvailable) return;
      busy = true;
      if (page > 1) setLoadingMore(true);
      try {
        while (active && moreAvailable) {
          // Keep the first usable product batch small, with a consistent page
          // size afterwards so pagination never skips or repeats offsets.
          const limit = resource === 'product' ? 50 : 100;
          const fetchPage = () => api.get(`/${resource}?page=${page}&limit=${limit}`);
          const res = resource === 'product' && page === 1
            ? await loadInvoiceProducts(cacheKey, fetchPage, attempt > 0)
            : await fetchPage();
          if (!active) return;
          if (!res?.success || !Array.isArray(res.data?.docs)) throw new Error('Unable to load items');
          const next = res.data.docs.filter(item => {
            if (ids.has(item._id)) return false;
            ids.add(item._id);
            return true;
          });
          if (page > 1 && !next.length) throw new Error('Item pagination did not advance');
          accumulated = accumulated.concat(next);
          setRecords(accumulated);
          setLoading(false);
          const more = res.data.hasNextPage ?? (page < res.data.totalPages);
          moreAvailable = Boolean(more && next.length);
          setHasNextPage(moreAvailable);
          page += 1;
          if (!moreAvailable || !drain) break;
          setLoadingMore(true);
        }
      } catch (err) {
        if (active) setError(`Some ${resource === 'customer' ? 'customers' : 'items'} could not load. Retry to search the complete list.`);
      } finally {
        busy = false;
        if (active) { setLoading(false); setLoadingMore(false); }
      }
    };
    nextBatch.current = load;
    load();
    return () => { active = false; nextBatch.current = null; };
  }, [attempt, resource, enabled, paged, cacheKey]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return useMemo(() => ({ records, loading, loadingMore, error, hasNextPage, loadMore, loadAll, retry }),
    [records, loading, loadingMore, error, hasNextPage, loadMore, loadAll, retry]);
}
