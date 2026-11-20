/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { useDashboardData } from '../src/hooks/useDashboardData';
import api from '../src/utils/api';

jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
let value;
function Probe() { value = useDashboardData(); return null; }
const response = url => ({ success: true, data: url.includes('/transactions') ? [] : { docs: [{ _id: url, totalDue: '12', pendingInvoiceCount: 2 }] } });

test('coalesces overlapping refreshes and retains loaded content on subsequent visits', async () => {
  const pending = [];
  api.get.mockImplementation(url => new Promise(resolve => pending.push(() => resolve(response(url)))));
  let renderer;
  act(() => { renderer = create(<Probe />); });
  let request;
  act(() => { request = value.refresh(); value.refresh(true); });
  expect(api.get).toHaveBeenCalledTimes(4);
  expect(value.loading).toBe(true);
  await act(async () => { pending.splice(0).forEach(resolve => resolve()); await request; });
  expect(value.loading).toBe(false);
  expect(value.refreshing).toBe(false);
  expect(value.dueSummary.totalDue).toBe(12);
  const invoices = value.invoicesData;
  act(() => { request = value.refresh(); });
  expect(value.loading).toBe(false);
  expect(value.invoicesData).toBe(invoices);
  await act(async () => { pending.splice(0).forEach(resolve => resolve()); await request; });
  act(() => renderer.unmount());
});

test('one failed endpoint does not discard successful results', async () => {
  api.get.mockImplementation(url => url.startsWith('/product') ? Promise.reject(new Error('offline')) : Promise.resolve(response(url)));
  let renderer;
  act(() => { renderer = create(<Probe />); });
  await act(async () => { await value.refresh(); });
  expect(value.invoicesData).toHaveLength(1);
  expect(value.dueSummary.totalDue).toBe(12);
  expect(value.loading).toBe(false);
  act(() => renderer.unmount());
});
