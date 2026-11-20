/* eslint-env jest */
import { getProfileProgress } from '../src/utils/profileProgress';

test('empty profiles have no completion', () => {
  expect(getProfileProgress(null)).toBe(0);
  expect(getProfileProgress({})).toBe(0);
});

test('completion is available on first render and stays specific to the current store', () => {
  const user = {
    name: 'Owner', email: 'owner@example.com', phone: '1234567890',
    store: {
      name: 'Store', gstNumber: 'gst', contactNo: '123', email: 'store@example.com', tagline: 'Store tagline',
      address: { street: 'Street', city: 'City', state: 'State', country: 'Country', postalCode: '123' },
      bankDetails: { bankName: 'Bank', accountNo: '123', holderName: 'Owner', ifsc: 'code', branch: 'Branch', upiId: 'upi' },
      settings: { invoicePrefix: 'INV', invoiceTerms: 'Terms', invoiceStartNumber: 1 },
    },
  };
  expect(getProfileProgress(user)).toBe(100);
  expect(getProfileProgress({ ...user, store: {} })).toBe(14);
  expect(getProfileProgress(user)).toBe(100);
});
