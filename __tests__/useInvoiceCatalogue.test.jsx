/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { useInvoiceCatalogue } from '../src/hooks/useInvoiceCatalogue';
import api from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
let catalogue;
function Form({ enabled = true }) { catalogue = useInvoiceCatalogue('product', enabled); return null; }

beforeEach(() => jest.clearAllMocks());

test('defers catalogue requests until needed and reuses loaded records on rerender', async () => {
  api.get.mockResolvedValue({ success: true, data: { docs: [{ _id: 'one' }], hasNextPage: false } });
  let renderer;
  await act(async () => { renderer = create(<Form enabled={false} />); });
  expect(api.get).not.toHaveBeenCalled();
  await act(async () => { renderer.update(<Form enabled />); });
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(catalogue.records).toEqual([{ _id: 'one' }]);
  await act(async () => { renderer.update(<Form enabled />); });
  expect(api.get).toHaveBeenCalledTimes(1);
  act(() => renderer.unmount());
});

test('first page becomes usable before remaining pages and duplicates are removed', async () => {
  let finish;
  api.get.mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'one' }], hasNextPage: true } })
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  let renderer;
  await act(async () => { renderer = create(<Form />); });
  expect(catalogue.loading).toBe(false);
  expect(catalogue.loadingMore).toBe(true);
  expect(catalogue.records).toEqual([{ _id: 'one' }]);
  await act(async () => { finish({ success: true, data: { docs: [{ _id: 'one' }, { _id: 'two' }], hasNextPage: false } }); });
  expect(api.get).toHaveBeenNthCalledWith(1, '/product?page=1&limit=50');
  expect(api.get).toHaveBeenNthCalledWith(2, '/product?page=2&limit=50');
  expect(catalogue.records).toHaveLength(2);
  expect(catalogue.loadingMore).toBe(false);
  act(() => renderer.update(<Form />));
  expect(api.get).toHaveBeenCalledTimes(2);
  act(() => renderer.unmount());
});

test('keeps partial results and offers retry after a later page fails', async () => {
  api.get.mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'one' }], hasNextPage: true } })
    .mockRejectedValueOnce(new Error('offline'));
  let renderer;
  await act(async () => { renderer = create(<Form />); });
  expect(catalogue.records).toHaveLength(1);
  expect(catalogue.error).toContain('Retry');
  api.get.mockResolvedValue({ success: true, data: { docs: [{ _id: 'two' }], hasNextPage: false } });
  await act(async () => catalogue.retry());
  expect(catalogue.error).toBe('');
  expect(catalogue.records).toEqual([{ _id: 'two' }]);
  act(() => renderer.unmount());
});

function PagedForm() { catalogue = useInvoiceCatalogue('product', true, true); return null; }

function ScanOnMount({ source }) {
  React.useEffect(() => { source.loadAll(); }, [source.loadAll]);
  return null;
}
function ScannedForm() {
  catalogue = useInvoiceCatalogue('product', true, true);
  return <ScanOnMount source={catalogue} />;
}

test('barcode received on navigation searches pages beyond the first', async () => {
  api.get.mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'one' }], hasNextPage: true } })
    .mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'pepsi', barcodes: ['8902080100415'] }], hasNextPage: false } });
  let renderer;
  await act(async () => { renderer = create(<ScannedForm />); });
  expect(catalogue.records.find(item => item._id === 'pepsi').barcodes).toEqual(['8902080100415']);
  expect(catalogue.hasNextPage).toBe(false);
  act(() => renderer.unmount());
});

test('invoice picker loads only the requested page until searching', async () => {
  api.get.mockImplementation(url => {
    const page = Number(url.match(/page=(\d+)/)[1]);
    return Promise.resolve({ success: true, data: { docs: [{ _id: String(page) }], hasNextPage: page < 3 } });
  });
  let renderer;
  await act(async () => { renderer = create(<PagedForm />); });
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(catalogue.records).toHaveLength(1);
  expect(catalogue.hasNextPage).toBe(true);
  await act(async () => catalogue.loadMore());
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(catalogue.records).toHaveLength(2);
  await act(async () => catalogue.loadAll());
  expect(api.get).toHaveBeenCalledTimes(3);
  expect(catalogue.records).toHaveLength(3);
  expect(catalogue.hasNextPage).toBe(false);
  act(() => renderer.unmount());
});

test('search during the first request continues through remaining pages', async () => {
  let finish;
  api.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'two' }], hasNextPage: false } });
  let renderer;
  await act(async () => { renderer = create(<PagedForm />); });
  await act(async () => { await catalogue.loadAll(); });
  await act(async () => finish({ success: true, data: { docs: [{ _id: 'one' }], hasNextPage: true } }));
  expect(catalogue.records).toHaveLength(2);
  expect(api.get).toHaveBeenCalledTimes(2);
  act(() => renderer.unmount());
});
