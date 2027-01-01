import { restoreTaskNavigation } from '../src/utils/taskNavigation';
const session = { taskSessionId: 'task-a', userId: 'user-a', storeId: 'store-a' };
const state = { index: 1, routes: [{ name: 'MainTabs' }, { name: 'OrderDetails', params: { id: 'order-a' } }] };
const snapshot = { ...session, state };
test('restores the same background task and its route parameters', () => { expect(restoreTaskNavigation(snapshot, session)).toEqual(state); });
test.each(['taskSessionId', 'userId', 'storeId'])('does not restore a different %s', field => { expect(restoreTaskNavigation(snapshot, { ...session, [field]: 'different' })).toBeUndefined(); });
test('ignores missing and invalid snapshots', () => { expect(restoreTaskNavigation(null, session)).toBeUndefined(); expect(restoreTaskNavigation({ ...session, state: {} }, session)).toBeUndefined(); });
