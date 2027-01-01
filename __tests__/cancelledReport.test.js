import {
  cancelledReportRows,
  cancelledReportRange,
  escapeReportText,
} from '../src/utils/cancelledReport';
test('accepts the supplied empty response and rejects errors', () => {
  expect(cancelledReportRows({ success: true, data: [] }, false)).toEqual([]);
  expect(() =>
    cancelledReportRows({ success: false, message: 'Failed' }, true),
  ).toThrow('Failed');
  expect(() => cancelledReportRows({ success: true, data: {} }, false)).toThrow(
    'Unexpected',
  );
});
test('maps sales and purchase parties without mixing them', () => {
  const response = {
    success: true,
    data: [
      {
        _id: '1',
        invoiceNumber: 'INV-1',
        customerName: 'Customer',
        vendorName: 'Vendor',
        customerMobile: '111',
        vendorMobile: '222',
        grandTotal: 125,
        cancelledAt: '2026-12-02',
        cancelReason: 'Duplicate',
      },
    ],
  };
  expect(cancelledReportRows(response, false)[0]).toMatchObject({
    party: 'Customer',
    phone: '111',
    amount: 125,
    reason: 'Duplicate',
  });
  expect(cancelledReportRows(response, true)[0]).toMatchObject({
    party: 'Vendor',
    phone: '222',
  });
});
test('uses inclusive local-day timestamps and rejects reversed dates', () => {
  const start = new Date(2026, 11, 1, 12);
  const end = new Date(2026, 11, 2, 12);
  const range = cancelledReportRange(start, end);
  expect(new Date(range.startDate).getHours()).toBe(0);
  expect(new Date(range.endDate).getHours()).toBe(23);
  expect(new Date(range.endDate).getMilliseconds()).toBe(999);
  expect(() => cancelledReportRange(end, start)).toThrow();
  expect(start.getHours()).toBe(12);
});
test('escapes dynamic PDF content', () => {
  expect(escapeReportText('<script> & "')).toBe('&lt;script&gt; &amp; &quot;');
});
