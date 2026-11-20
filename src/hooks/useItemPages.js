import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../utils/api';
import Toast from 'react-native-toast-message';

export function useItemPages(transformItem) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const active = useRef(true);
  const loaded = useRef(false);
  const pending = useRef(null);
  const generation = useRef(0);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; generation.current += 1; };
  }, []);

  const fetchItems = useCallback((page = 1, append = false) => {
    if (pending.current) {
      if (append || !pending.current.append) return pending.current.promise;
      // A first-page refresh supersedes an older load-more response.
    }
    const request = ++generation.current;
    if (append) setLoadingMore(true);
    else { setLoading(!loaded.current); setLoadingMore(false); }
    const promise = api.get(`/product?page=${page}&limit=30`).then(response => {
      if (!active.current || request !== generation.current) return;
      if (!Array.isArray(response?.data?.docs)) throw new Error('Invalid item response');
      const transformed = response.data.docs.map(transformItem);
      setItems(previous => {
        if (!append) return transformed;
        const ids = new Set(previous.map(item => item.id));
        return previous.concat(transformed.filter(item => !ids.has(item.id)));
      });
      loaded.current = true;
      setCurrentPage(Number(response.data.page) || page);
      setHasNextPage(Boolean(response.data.hasNextPage));
    }).catch(() => {
      if (active.current && request === generation.current) {
        Toast.show({ type: 'error', text1: 'Unable to refresh items', text2: 'Pull down to retry. Loaded items are retained.' });
      }
    }).finally(() => {
      if (request === generation.current) {
        pending.current = null;
        if (active.current) { setLoading(false); setLoadingMore(false); }
      }
    });
    pending.current = { append, promise };
    return promise;
  }, [transformItem]);
  return { items, loading, loadingMore, currentPage, hasNextPage, fetchItems };
}
