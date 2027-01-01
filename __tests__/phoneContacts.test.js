import { contactPhoneRows, filterPhoneContacts, normalizeContactNumber } from '../src/utils/phoneContacts';

test('normalizes Indian country prefixes without truncating landlines or foreign numbers', () => {
  expect(normalizeContactNumber('+91 98765-43210')).toBe('9876543210');
  expect(normalizeContactNumber('0091 9876543210')).toBe('9876543210');
  expect(normalizeContactNumber('033 2345 6789')).toBe('03323456789');
  expect(normalizeContactNumber('+44 7700 900123')).toBe('447700900123');
});

test('keeps multiple numbers, removes duplicates, and searches names and digits', () => {
  const rows = contactPhoneRows([
    { givenName: 'Ravi', familyName: 'Shah', phoneNumbers: [
      { number: '+91 9876543210', label: 'mobile' },
      { number: '9876543210' },
      { number: '03323456789', label: 'work' },
    ] },
    { displayName: 'No phone', phoneNumbers: [] },
  ]);
  expect(rows).toHaveLength(2);
  expect(filterPhoneContacts(rows, 'ravi')).toHaveLength(2);
  expect(filterPhoneContacts(rows, '98765')[0].number).toBe('9876543210');
  expect(filterPhoneContacts(rows, 'missing')).toHaveLength(0);
});
