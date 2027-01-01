// One in-memory catalogue per authenticated store, shared across tab remounts.
let current;
const listeners = new Set();
export function subscribeCatalogue(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function catalogueKey(user) {
  const store = user?.store;
  return store?._id
    ? [user._id, store._id, store.currentFinancialYear].join(':')
    : null;
}
export function catalogueSnapshot(key) {
  return key && current?.key === key ? current.data : null;
}
export function clearCatalogue() {
  current = null;
  listeners.forEach(listener => listener());
}
export function invalidateCatalogue() {
  if (current) current = { key: current.key, data: current.data, stale: true };
}
export async function readCatalogue(get, valid) {
  const docs = [];
  const ids = new Set();
  let nextPage = 1;
  while (valid()) {
    const response = await get(`/product?page=${nextPage}&limit=100`);
    if (!valid()) return null;
    if (!Array.isArray(response?.data?.docs))
      throw new Error('Invalid item response');
    const batch = response.data.docs.filter(item => {
      if (ids.has(item._id)) return false;
      ids.add(item._id);
      return true;
    });
    docs.push(...batch);
    const more =
      response.data.hasNextPage ?? nextPage < response.data.totalPages;
    if (!more) return { data: { docs, page: nextPage, hasNextPage: false } };
    // A repeated/empty page must not replace good data with an incomplete list.
    if (!batch.length) throw new Error('Item pagination did not advance');
    nextPage += 1;
  }
  return null;
}

export function loadCatalogue(key, get, force = false) {
  if (current?.key !== key) current = { key, data: null };
  const entry = current;
  if (entry.pending) return entry.pending;
  if (!force && entry.data && !entry.stale) return Promise.resolve(entry.data);
  entry.stale = true;
  entry.pending = readCatalogue(get, () => entry === current)
    .then(result => {
      if (entry !== current || !result) {
        return current?.key === key && current.stale
          ? loadCatalogue(key, get)
          : null;
      }
      entry.data = result;
      entry.stale = false;
      listeners.forEach(listener => listener());
      return result;
    })
    .finally(() => {
      entry.pending = null;
    });
  return entry.pending;
}
export function isFreshCatalogue(key) {
  return current?.key === key && !!current.data && !current.stale;
}
