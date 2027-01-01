import { mergeProfileSession } from '../src/utils/mergeProfileSession';

const original = {
  isAuthenticated: true,
  accessToken: 'expired-access',
  refreshToken: 'old-refresh',
  user: { _id: 'user-a', store: { _id: 'store-a' } },
};

test('profile save preserves tokens refreshed while the request was running', () => {
  const current = { ...original, accessToken: 'new-access', refreshToken: 'new-refresh' };
  const profile = { ...original.user, name: 'Updated profile' };
  expect(mergeProfileSession(current, original, profile)).toEqual({ ...current, user: profile });
});

test('late profile response does not restore a logged-out session', () => {
  const current = { isAuthenticated: false, user: null };
  expect(mergeProfileSession(current, original, original.user)).toBe(current);
});

test('late profile response does not overwrite the selected store', () => {
  const current = { ...original, user: { ...original.user, store: { _id: 'store-b' } } };
  expect(mergeProfileSession(current, original, original.user)).toBe(current);
});
