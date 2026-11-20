/* eslint-env jest */
import { buildStoreSession } from '../src/utils/storeSession';

test('uses the selected store and role rather than the default store in the user', () => {
  const data = {
    user: { _id: 'user', store: 'old-store', role: 'role-id' },
    store: { _id: 'new-store', name: 'Second Store' },
    role: { _id: 'role-id', name: 'owner' },
    tokens: { accessToken: 'new-access', refreshToken: 'new-refresh' },
  };
  const session = buildStoreSession(data);
  expect(session.user.store).toEqual(data.store);
  expect(session.user.role).toEqual(data.role);
  expect(session.accessToken).toBe('new-access');
  expect(session.refreshToken).toBe('new-refresh');
  expect(session.storeSelectionToken).toBeNull();
  expect(session.isAuthenticated).toBe(true);
  expect(data.user.store).toBe('old-store');
});

test('does not authenticate an OTP response that still requires store selection', () => {
  expect(() => buildStoreSession({ storeSelectionToken: 'temporary', stores: [] })).toThrow();
});

test('rejects a partial session without rotating only one token', () => {
  expect(() => buildStoreSession({ user: {}, tokens: { accessToken: 'access' } })).toThrow();
});
