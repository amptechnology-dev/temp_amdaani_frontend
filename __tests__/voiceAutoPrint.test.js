import {
  canAutoPrint,
  voicePrintMode,
  voicePrintKey,
} from '../src/utils/voiceAutoPrint';

const user = {
  _id: 'user',
  store: { _id: 'shop', settings: { printMode: 'a5' } },
};
const item = { product: 'p', qty: 2, sellingPrice: 20 };
const draft = { freshVoiceSale: true, items: [item] };

test('only complete new voice sales can bypass review', () => {
  expect(canAutoPrint(draft)).toBe(true);
  for (const changes of [
    { manual: true },
    { fromImage: true },
    { freshVoiceSale: false },
    { items: [] },
    { unresolved: ['unknown'] },
    { items: [{ ...item, sellingPrice: '' }] },
    { items: [{ ...item, qty: 0 }] },
    { items: [{ ...item, product: null }] },
  ])
    expect(canAutoPrint({ ...draft, ...changes })).toBe(false);
});

test('printing is scoped by store and user, with device format taking priority', async () => {
  const values = new Map();
  const storage = { getItem: async key => values.get(key) };
  expect(await voicePrintMode(storage, user)).toBeNull();
  values.set(voicePrintKey(user), 'true');
  expect(await voicePrintMode(storage, user)).toBe('a5');
  values.set('printMode', 'a4');
  expect(await voicePrintMode(storage, user)).toBe('a4');
  expect(await voicePrintMode(storage, { ...user, _id: 'other' })).toBeNull();
  expect(
    await voicePrintMode(storage, { ...user, store: { _id: 'other' } }),
  ).toBeNull();
  expect(
    await voicePrintMode(
      {
        getItem: async () => {
          throw Error();
        },
      },
      user,
    ),
  ).toBeNull();
});
