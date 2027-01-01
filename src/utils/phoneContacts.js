export const normalizeContactNumber = value => {
  const digits = (value || '').replace(/\D/g, '');
  if (digits.length === 14 && digits.startsWith('0091')) return digits.slice(4);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
};

export const contactPhoneRows = contacts => {
  const seen = new Set();
  return contacts.flatMap(contact => {
    const name = contact.displayName ||
      [contact.givenName, contact.middleName, contact.familyName].filter(Boolean).join(' ');
    return (contact.phoneNumbers || []).flatMap(phone => {
      const number = normalizeContactNumber(phone.number);
      const key = `${name}:${number}`;
      if (!number || seen.has(key)) return [];
      seen.add(key);
      return [{ key, name: name || number, number, label: phone.label || '' }];
    });
  }).sort((a, b) => a.name.localeCompare(b.name));
};

export const filterPhoneContacts = (contacts, query) => {
  const nameQuery = query.trim().toLowerCase();
  const digits = query.replace(/\D/g, '');
  return contacts.filter(contact => !nameQuery ||
    contact.name.toLowerCase().includes(nameQuery) ||
    (digits && contact.number.includes(digits)));
};
