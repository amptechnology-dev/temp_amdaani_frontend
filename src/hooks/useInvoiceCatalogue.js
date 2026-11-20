import { useEffect, useState } from 'react';
import api from '../utils/api';

// Owned by the invoice form, so switching between items and preview keeps the catalogue.
export function useInvoiceCatalogue(resource = 'product') {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      let accumulated = [];
      const ids = new Set();
      try {
        for (let page = 1; active; page += 1) {
          const res = await api.get(`/${resource}?page=${page}&limit=100`);
          if (!active) return;
          if (!res?.success || !Array.isArray(res.data?.docs)) throw new Error('Unable to load items');
          const next = res.data.docs.filter(item => {
            if (ids.has(item._id)) return false;
            ids.add(item._id);
            return true;
          });
          accumulated = accumulated.concat(next);
          setRecords(accumulated);
          setLoading(false);
          const more = res.data.hasNextPage ?? (page < res.data.totalPages);
          if (!more || !next.length) break;
          setLoadingMore(true);
        }
      } catch (err) {
        if (active) setError(`Some ${resource === 'customer' ? 'customers' : 'items'} could not load. Retry to search the complete list.`);
      } finally {
        if (active) { setLoading(false); setLoadingMore(false); }
      }
    };
    load();
    return () => { active = false; };
  }, [attempt, resource]);
  return { records, loading, loadingMore, error, retry: () => setAttempt(value => value + 1) };
}
