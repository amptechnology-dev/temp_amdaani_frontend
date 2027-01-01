import { clearInvoiceProducts, readInvoiceProducts, loadInvoiceProducts } from '../src/utils/invoiceProductCache';

const response = { success: true, data: { docs: [{ _id: 'one' }], hasNextPage: false } };
beforeEach(() => clearInvoiceProducts());

test('invoice opening shares an in-flight preload and then reuses its result', async () => {
  let finish;
  const fetchPage = jest.fn(() => new Promise(resolve => { finish = resolve; }));
  const preload = loadInvoiceProducts('session-a', fetchPage);
  expect(loadInvoiceProducts('session-a', fetchPage)).toBe(preload);
  finish(response);
  await preload;
  expect(readInvoiceProducts('session-a')).toBe(response);
  await expect(loadInvoiceProducts('session-a', fetchPage)).resolves.toBe(response);
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

test('never exposes another session or a late response after clearing', async () => {
  let finish;
  const pending = loadInvoiceProducts('session-a', () => new Promise(resolve => { finish = resolve; }));
  clearInvoiceProducts();
  finish(response);
  await pending;
  expect(readInvoiceProducts('session-a')).toBeNull();
  await loadInvoiceProducts('session-b', () => Promise.resolve(response));
  expect(readInvoiceProducts('session-a')).toBeNull();
});

test('expires old prices and invalidates after product edits', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
  const fetchPage = jest.fn().mockResolvedValue(response);
  await loadInvoiceProducts('session-a', fetchPage);
  clock.mockReturnValue(31001);
  expect(readInvoiceProducts('session-a')).toBeNull();
  await loadInvoiceProducts('session-a', fetchPage);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  clearInvoiceProducts();
  expect(readInvoiceProducts('session-a')).toBeNull();
  clock.mockRestore();
});
