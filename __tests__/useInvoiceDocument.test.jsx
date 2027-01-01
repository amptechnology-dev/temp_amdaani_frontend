import React from 'react';
import renderer, { act } from 'react-test-renderer';
import api from '../src/utils/api';
import {
  openInvoice,
  useInvoiceDocument,
} from '../src/hooks/useInvoiceDocument';

jest.mock('../src/utils/api', () => ({ get: jest.fn() }));

const row = {
  _id: 'a',
  invoiceNumber: 'A',
  invoiceDate: '2026-12-14',
  grandTotal: 10,
  items: [{ quantity: 1, sellingPrice: 10 }],
};
let current, tree;
function Screen({ params }) {
  current = useInvoiceDocument(params);
  return null;
}
function mount(params) {
  act(() => {
    tree = renderer.create(<Screen params={params} />);
  });
}
function tap(invoice) {
  const navigation = { isFocused: () => true, navigate: jest.fn() };
  openInvoice(navigation, invoice);
  expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', {
    invoiceId: invoice._id,
    ticket: expect.any(String),
  });
  return navigation.navigate.mock.calls[0][1];
}
beforeEach(() => api.get.mockReset());
afterEach(() => {
  act(() => tree?.unmount());
});

test('a complete row previews immediately and uses just one detail request per tap, even after returning', async () => {
  const nav = { isFocused: () => true, navigate: jest.fn() };
  for (let i = 0; i < 3; i++) {
    let resolve;
    api.get.mockImplementationOnce(
      () =>
        new Promise(done => {
          resolve = done;
        }),
    );
    openInvoice(nav, row);
    expect(nav.navigate).toHaveBeenCalledTimes(i + 1);
    expect(api.get).toHaveBeenCalledTimes(i + 1);
    mount(nav.navigate.mock.calls[i][1]);
    expect(current).toMatchObject({
      loading: false,
      verifying: true,
      invoice: row,
    });
    await act(async () =>
      resolve({ success: true, data: { ...row, amountPaid: 10 } }),
    );
    expect(current).toMatchObject({
      verifying: false,
      invoice: { amountPaid: 10 },
    });
    expect(api.get).toHaveBeenCalledTimes(i + 1);
    act(() => tree.unmount());
  }
});

test('partial rows wait for the actual document and failed requests can retry', async () => {
  let resolve;
  api.get.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  mount(tap({ ...row, items: [] }));
  expect(current.loading).toBe(true);
  expect(current.invoice).toBeNull();
  await act(async () => resolve({ success: false }));
  expect(current.loading).toBe(false);
  api.get.mockResolvedValueOnce({ success: true, data: row });
  await act(async () => current.fetchInvoice());
  expect(current.invoice).toEqual(row);
});

test('late detail response cannot overwrite another invoice', async () => {
  let resolve;
  api.get.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  mount(tap(row));
  const b = { ...row, _id: 'b', invoiceNumber: 'B' };
  api.get.mockResolvedValueOnce({ success: true, data: b });
  await act(async () => tree.update(<Screen params={tap(b)} />));
  await act(async () => resolve({ success: true, data: row }));
  expect(current.invoice).toBe(b);
  expect(api.get).toHaveBeenCalledTimes(2);
});

test('newly saved invoices still open without another request', () => {
  mount({ invoice: row });
  expect(api.get).not.toHaveBeenCalled();
  expect(current.invoice).toBe(row);
});

test('a failed refresh never leaves a stale actionable preview', async () => {
  api.get.mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    tree = renderer.create(<Screen params={tap(row)} />);
  });
  expect(current).toMatchObject({
    invoice: null,
    loading: false,
    verifying: false,
  });
});
