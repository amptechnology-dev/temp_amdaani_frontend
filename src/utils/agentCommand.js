import AsyncStorage from '@react-native-async-storage/async-storage';

export const agentKey = user =>
  user?._id ? 'voiceAgent:' + user._id + ':' + (user.store?._id || '') : null;
export const setAgentEnabled = (key, value) =>
  key && AsyncStorage.setItem(key, value ? '1' : '0');
export const agentEnabled = async key =>
  !!key && (await AsyncStorage.getItem(key)) === '1';

// Only accept the name at the beginning, including common speech recognizer spellings.
export function agentCommand(words) {
  const match = words
    .trim()
    .match(
      /^(?:(?:hey|ok|okay)[,\s]+)?(?:a+[\s-]*m[\s-]*da+[\s-]*(?:ni|nee|ny)|आमदनी|आमदानी|आम दानी|আমদানি|আমদানী|আম দানি)(?=$|[\s,.!?।:—-])[\s,.!?।:—-]*/i,
    );
  return match ? words.trim().slice(match[0].length).trim() : null;
}
const shortcuts = new Map([
  ['dashboard', 'Dashboard'],
  ['home', 'Dashboard'],
  ['menu', 'Menu'],
  ['invoice', 'Invoice'],
  ['invoices', 'Invoice'],
  ['invoice list', 'Invoice'],
  ['items', 'Item'],
  ['item', 'Item'],
  ['settings', 'Settings'],
  ['reports', 'Report'],
  ['report', 'Report'],
  ['gst report', 'GstReport'],
  ['sales report', 'SalesReport'],
  ['purchase report', 'PurchaseReport'],
]);

export function pageShortcut(text) {
  const name = text
    .toLowerCase()
    .trim()
    .replace(/^(?:(?:please|open|show me|show|go to|the)\s+)+/, '')
    .replace(/[.!?।]+$/, '')
    .replace(
      /(?:\s+(?:ka|page|kholo|khol|do|toh?|please|dikhao|का|पेज|खोलो|तो|খোলো|পেজ))+$/,
      '',
    );
  return shortcuts.get(name);
}

export function reportsRequest(text) {
  return /^(?:(?:open|show|show me|go to|please)\s+)*(?:the\s+)?(?:reports?|रिपोर्ट्स|रिपोर्ट|রিপোর্ট)(?:\s+(?:ka|page|kholo|khol|do|toh?|please|dikhao|का|पेज|खोलो|तो|খোলো|পেজ))*[.?!।]*$/i.test(
    text,
  );
}
