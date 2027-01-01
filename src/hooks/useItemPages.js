import {
  isFreshCatalogue,
  catalogueSnapshot,
  subscribeCatalogue,
  loadCatalogue,
  readCatalogue,
} from '../utils/itemCatalogue';
import {
  useMemo,
  useSyncExternalStore,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import api from '../utils/api';
import Toast from 'react-native-toast-message';

export function useItemPages(
  transformItem,
  completeCatalogue = false,
  key = null,
) {
  const snapshot = useSyncExternalStore(subscribeCatalogue, () =>
    catalogueSnapshot(key),
  );
  const transform = useMemo(() => {
    let source, result;
    return response => {
      if (response !== source) {
        result = response.data.docs.map(transformItem);
        source = response;
      }
      return result;
    };
  }, [transformItem]);
  const cached = snapshot && transform(snapshot);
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
    pending.current = null;
    loaded.current = false;
    setLoading(true);
    return () => {
      active.current = false;
      generation.current += 1;
    };
  }, [key]);

  const fetchItems = useCallback(
    (page = 1, append = false, force = false) => {
      if (key && !force && isFreshCatalogue(key))
        return Promise.resolve(transform(catalogueSnapshot(key)));
      if (pending.current && !key) {
        if (append || !pending.current.append) return pending.current.promise;
        // A first-page refresh supersedes an older load-more response.
      }
      const request = ++generation.current;
      if (append) setLoadingMore(true);
      else {
        setLoading(!loaded.current);
        setLoadingMore(false);
      }
      // Category filtering is local: never expose a partial catalogue as though
      // it were complete. Build the next snapshot off-screen and commit once.
      const readPage = async () => {
        if (!completeCatalogue)
          return api.get(`/product?page=${page}&limit=30`);
        const get = url => api.get(url);
        if (key) return loadCatalogue(key, get, force);
        return readCatalogue(
          get,
          () => active.current && request === generation.current,
        );
      };
      const promise = readPage()
        .then(response => {
          if (!response || !active.current || request !== generation.current)
            return;
          if (!Array.isArray(response?.data?.docs))
            throw new Error('Invalid item response');
          const transformed = transform(response);
          if (!key)
            setItems(previous => {
              if (!append) return transformed;
              const ids = new Set(previous.map(item => item.id));
              return previous.concat(
                transformed.filter(item => !ids.has(item.id)),
              );
            });
          loaded.current = true;
          setCurrentPage(Number(response.data.page) || page);
          setHasNextPage(Boolean(response.data.hasNextPage));
          return transformed;
        })
        .catch(() => {
          if (active.current && request === generation.current) {
            Toast.show({
              type: 'error',
              text1: 'Unable to refresh items',
              text2: 'Pull down to retry. Loaded items are retained.',
            });
          }
        })
        .finally(() => {
          if (request === generation.current) {
            pending.current = null;
            if (active.current) {
              setLoading(false);
              setLoadingMore(false);
            }
          }
        });
      pending.current = { append, promise };
      return promise;
    },
    [transform, completeCatalogue, key],
  );
  return {
    items: key ? cached ?? EMPTY : items,
    loading: !cached && loading,
    loadingMore,
    currentPage,
    hasNextPage,
    fetchItems,
  };
}

const EMPTY = [];
