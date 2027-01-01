import { beginPlanRefresh } from '../src/utils/planRefresh';

test('keeps a verified store active during a background refresh', () => {
  const previous = { storeId: 'store-a', status: 'active' };
  expect(beginPlanRefresh(previous, 'store-a')).toBe(previous);
});

test('requires verification after switching stores', () => {
  expect(beginPlanRefresh({ storeId: 'store-a', status: 'active' }, 'store-b'))
    .toEqual({ storeId: 'store-b', status: 'loading' });
});

test.each(['none', 'error', 'loading'])('does not grant access for status %s', status => {
  expect(beginPlanRefresh({ storeId: 'store-a', status }, 'store-a'))
    .toEqual({ storeId: 'store-a', status: 'loading' });
});
