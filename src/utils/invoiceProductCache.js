// Only the current authenticated store's first page is retained, in memory.
let entry = null;
const MAX_AGE = 30000;

export function readInvoiceProducts(key) {
  return key && entry?.key === key && Date.now() - entry.time < MAX_AGE
    ? entry.response : null;
}

export function clearInvoiceProducts() { entry = null; }

export function loadInvoiceProducts(key, fetchPage, force = false) {
  if (!key) return fetchPage();
  if (entry?.key !== key) entry = { key, time: 0, response: null, pending: null };
  const current = entry;
  if (current.pending) return current.pending;
  const cached = !force && readInvoiceProducts(key);
  if (cached) return Promise.resolve(cached);
  current.pending = fetchPage().then(response => {
    if (entry === current && response?.success && Array.isArray(response.data?.docs)) {
      current.response = response;
      current.time = Date.now();
    }
    return response;
  }).finally(() => { current.pending = null; });
  return current.pending;
}
