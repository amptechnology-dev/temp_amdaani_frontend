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
const result = (id, page = 1) => ({ data: { docs: [{ _id: id }], page, hasNextPage: true } });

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
