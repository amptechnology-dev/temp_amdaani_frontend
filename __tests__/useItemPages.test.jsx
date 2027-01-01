/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { useItemPages } from '../src/hooks/useItemPages';
import api from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
let list;
const transform = item => ({ id: item._id });
function Probe() { list = useItemPages(transform); return null; }
function CatalogueProbe() { list = useItemPages(transform, true); return null; }
const result = (id, page = 1) => ({ data: { docs: [{ _id: id }], page, hasNextPage: true } });

test('scan lookup receives a complete snapshot and no result on request failure', async () => {
  api.get.mockReset();
  api.get.mockResolvedValueOnce(result('one')).mockResolvedValueOnce({ data: { docs: [{ _id: 'two' }], hasNextPage: false } });
  let renderer, snapshot;
  act(() => { renderer = create(<CatalogueProbe />); });
  await act(async () => { snapshot = await list.fetchItems(); });
  expect(snapshot).toEqual([{ id: 'one' }, { id: 'two' }]);
  api.get.mockRejectedValueOnce(new Error('Offline'));
  await act(async () => { snapshot = await list.fetchItems(); });
  expect(snapshot).toBeUndefined();
  expect(list.items).toEqual([{ id: 'one' }, { id: 'two' }]);
  act(() => renderer.unmount());
  api.get.mockReset();
});

test('shares duplicate requests and keeps loaded content visible during refresh', async () => {
  let finish;
  api.get.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  let renderer;
  act(() => { renderer = create(<Probe />); });
  let request;
  act(() => { request = list.fetchItems(); list.fetchItems(); });
  expect(api.get).toHaveBeenCalledTimes(1);
  await act(async () => { finish(result('first')); await request; });
  act(() => { request = list.fetchItems(); });
  expect(list.loading).toBe(false);
  expect(list.items).toEqual([{ id: 'first' }]);
  await act(async () => { finish(result('updated')); await request; });
  expect(list.items).toEqual([{ id: 'updated' }]);
  act(() => renderer.unmount());
});

test('an old pagination response cannot overwrite a newer refresh', async () => {
  const pending = [];
  api.get.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  let renderer;
  act(() => { renderer = create(<Probe />); });
  let more, refresh;
  act(() => { more = list.fetchItems(2, true); refresh = list.fetchItems(); });
  await act(async () => { pending[1](result('new')); await refresh; });
  await act(async () => { pending[0](result('stale', 2)); await more; });
  expect(list.items).toEqual([{ id: 'new' }]);
  expect(list.currentPage).toBe(1);
  act(() => renderer.unmount());
});

test('publishes all categories/products together and retains the snapshot throughout refresh', async () => {
  const pending = [];
  api.get.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  let renderer, request;
  act(() => { renderer = create(<CatalogueProbe />); });
  act(() => { request = list.fetchItems(); });
  await act(async () => { pending.shift()(result('first')); });
  expect(list.items).toEqual([]);
  expect(list.loading).toBe(true);
  expect(api.get).toHaveBeenLastCalledWith('/product?page=2&limit=100');
  await act(async () => {
    pending.shift()({ data: { docs: [{ _id: 'second' }], page: 2, hasNextPage: false } });
    await request;
  });
  expect(list.items).toEqual([{ id: 'first' }, { id: 'second' }]);
  expect(list.hasNextPage).toBe(false);
  act(() => { request = list.fetchItems(); });
  await act(async () => { pending.shift()(result('updated')); });
  expect(list.loading).toBe(false);
  expect(list.items).toEqual([{ id: 'first' }, { id: 'second' }]);
  await act(async () => {
    pending.shift()({ data: { docs: [{ _id: 'third' }], page: 2, hasNextPage: false } });
    await request;
  });
  expect(list.items).toEqual([{ id: 'updated' }, { id: 'third' }]);
  act(() => renderer.unmount());
});

test('a failed later page retains the complete previous catalogue', async () => {
  api.get.mockResolvedValueOnce({ data: { docs: [{ _id: 'saved' }], hasNextPage: false } });
  let renderer;
  act(() => { renderer = create(<CatalogueProbe />); });
  await act(async () => { await list.fetchItems(); });
  api.get.mockResolvedValueOnce(result('partial')).mockRejectedValueOnce(new Error('offline'));
  await act(async () => { await list.fetchItems(); });
  expect(list.items).toEqual([{ id: 'saved' }]);
  expect(list.loading).toBe(false);
  act(() => renderer.unmount());
});

function SessionProbe({store}) {
  list = useItemPages(transform, true, store);
  return null;
}

test('reopening Items uses the session snapshot and explicit refresh replaces it', async () => {
  api.get.mockReset();
  const page = id => ({data:{docs:[{_id:id}],hasNextPage:false}});
  api.get.mockResolvedValueOnce(page('a')).mockResolvedValueOnce(page('b'));
  let renderer;
  act(() => { renderer = create(<SessionProbe store="one" />); });
  await act(async () => { await list.fetchItems(); });
  act(() => renderer.unmount());
  act(() => { renderer = create(<SessionProbe store="one" />); });
  expect(list.loading).toBe(false);
  expect(list.items).toEqual([{id:'a'}]);
  await act(async () => { await list.fetchItems(); });
  expect(api.get).toHaveBeenCalledTimes(1);
  await act(async () => { await list.fetchItems(1,false,true); });
  expect(list.items).toEqual([{id:'b'}]);
  act(() => renderer.update(<SessionProbe store="two" />));
  expect(list.items).toEqual([]);
  act(() => renderer.unmount());
});
