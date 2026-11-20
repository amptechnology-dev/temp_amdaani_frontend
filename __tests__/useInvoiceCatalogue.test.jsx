/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { useInvoiceCatalogue } from '../src/hooks/useInvoiceCatalogue';
import api from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
let catalogue;
function Form() { catalogue = useInvoiceCatalogue(); return null; }

beforeEach(() => jest.clearAllMocks());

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
