import {mergeNotifications} from '../src/utils/notificationInbox';

const first = {id:'a', title:'First', time:1};
test('foreground, tap and background copies retain one read notification', () => {
  const rows = mergeNotifications([], [first, {...first, read:true}, first]);
  expect(rows).toEqual([{...first, read:true}]);
  expect(mergeNotifications(rows,[first])).toEqual(rows);
});
test('ignores empty pushes and retains newest 100 in reverse chronological order', () => {
  const items = Array.from({length:105}, (_, time) => ({id:String(time), time, body:'Update'}));
  const rows = mergeNotifications([], [...items, {id:'empty', time:999}]);
  expect(rows).toHaveLength(100);
  expect(rows[0].time).toBe(104);
  expect(rows[99].time).toBe(5);
});
