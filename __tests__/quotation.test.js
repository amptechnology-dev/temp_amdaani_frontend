import {
  approveQuotation,
  fetchQuotationDocument,
  quotationInvoiceParams,
  nextQuote,
  matchQuotes,
  lineAmount,
  quotePayload,
  quotationHtml,
} from '../src/utils/quotation';
test('loads the selected document and prevents printing another store’s details', async () => {
  const quote = { _id: 'q1', store: 's1', items: [] };
  const store = { _id: 's1' };
  const api = {
    get: jest.fn(async path => ({ success: true, data: path === '/store' ? store : quote })),
  };
  await expect(fetchQuotationDocument(api, 'q1')).resolves.toEqual({ quote, store });
  expect(api.get).toHaveBeenCalledWith('/quotation/id/q1');
  expect(api.get).toHaveBeenCalledWith('/store');
  store._id = 's2';
  await expect(fetchQuotationDocument(api, 'q1')).rejects.toThrow(/store/);
});
test.each(['a4', 'a5'])('prints mixed GST amounts and store branding in %s', size => {
  const html = quotationHtml(
    {
      ...draft,
      grandTotal: 2533,
      items: [
        ...draft.items,
        { quantity: 1, sellingPrice: 200, isTaxInclusive: true, gstRate: 5, name: 'Tea' },
      ],
    },
    { settings: { watermarkType: 'image' }, watermarkImageUrl: 'https://example.com/logo.png' },
    size,
  );
  expect(html).toContain(size === 'a5' ? 'A5 landscape' : 'A4 portrait');
  for (const value of [
    '190.48',
    '111.10',
    '9.52',
    '120.62',
    '2533.00',
    'https://example.com/logo.png',
  ])
    expect(html).toContain(value);
});
test('approved quotation opens an editable invoice with the quoted rate and original MRP', () => {
  const quote = {
    _id: 'q',
    quotationNumber: 'QT-1002',
    customerName: 'Customer',
    status: 'approved',
    items: [
      {
        product: 'p',
        quantity: 2,
        productPrice: 2222,
        sellingPrice: 2000,
        gstRate: 5,
        isTaxInclusive: false,
      },
    ],
  };
  const params = quotationInvoiceParams(quote);
  expect(params.mode).toBe('create');
  expect(params.sourceOrder).toBeUndefined();
  expect(params.sourceQuotation).toMatchObject({
    ...quote,
    items: [{ ...quote.items[0], productId: 'p', mrp: 2222 }],
  });
  expect(() => quotationInvoiceParams({ ...quote, status: 'pending' })).toThrow();
  expect(() => quotationInvoiceParams({ ...quote, isInvoiceCreated: true })).toThrow();
  expect(() => quotationInvoiceParams({ ...quote, items: [] })).toThrow();
});
test('approval changes filters without losing the staff name', async () => {
  const q = { _id: 'id1', status: 'pending', userId: { name: 'Staff' } };
  const api = {
    put: jest.fn().mockResolvedValue({
      success: true,
      data: { _id: 'id1', status: 'approved', userId: 'staff-id' },
    }),
  };
  const result = await approveQuotation(api, q);
  expect(api.put).toHaveBeenCalledWith('/quotation/approve/id1');
  expect(matchQuotes([result], 'staff', 'approved')).toEqual([result]);
  expect(matchQuotes([result], '', 'pending')).toEqual([]);
  await expect(approveQuotation(api, result)).rejects.toThrow();
  await expect(approveQuotation(api, { ...q, isInvoiceCreated: true })).rejects.toThrow();
  expect(api.put).toHaveBeenCalledTimes(1);
});
test('failed approval leaves the quote pending', async () => {
  const q = { _id: 'id1', status: 'pending' };
  const api = { put: jest.fn().mockResolvedValue({ success: false, message: 'Denied' }) };
  await expect(approveQuotation(api, q)).rejects.toThrow('Denied');
  expect(q.status).toBe('pending');
});
const draft = {
  customer: { _id: 'c' },
  quotationNumber: 'QT-1002',
  quotationDate: '2026-12-15',
  validTill: '2026-12-16',
  items: [{ product: 'p', name: 'Oil', quantity: '1', sellingPrice: '2222', gstRate: 5 }],
};
test('only sends IDs, dates, number, price and quantity', () => {
  expect(quotePayload(draft)).toEqual({
    ...draft,
    customer: 'c',
    items: [{ product: 'p', quantity: 1, sellingPrice: 2222 }],
  });
  expect(nextQuote([draft])).toBe('QT-1003');
  expect(nextQuote([])).toBe('QT-1001');
});
test('rejects invalid dates, blank prices and zero quantities', () => {
  expect(() => quotePayload({ ...draft, validTill: '2026-12-01' })).toThrow();
  for (const change of [{ sellingPrice: '' }, { quantity: '0' }])
    expect(() => quotePayload({ ...draft, items: [{ ...draft.items[0], ...change }] })).toThrow();
});
test('handles inclusive and exclusive GST', () => {
  expect(lineAmount(draft.items[0])).toBeCloseTo(2333.1);
  expect(lineAmount({ ...draft.items[0], isTaxInclusive: true })).toBe(2222);
});
test('invoiced flag overrides approved and search includes staff', () => {
  const q = {
    ...draft,
    status: 'approved',
    isInvoiceCreated: true,
    userId: { name: 'Shop staff' },
  };
  expect(matchQuotes([q], 'STAFF', 'invoiced')).toEqual([q]);
  expect(matchQuotes([q], '', 'approved')).toEqual([]);
  expect(matchQuotes([q], '#qt-1002', 'all')).toEqual([q]);
});
test('escapes printed customer data', () => {
  expect(quotationHtml({ ...draft, customerName: 'A <B>' })).toContain('A &lt;B&gt;');
});
