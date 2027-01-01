import AsyncStorage from '@react-native-async-storage/async-storage';

const preferences = new Map();

export function saleTaxKey(user) {
  const store = user?.store?._id;
  const id = user?._id || user?.id || user?.userId;
  return store && id ? `saleTax:${store}:${id}` : null;
}

export async function loadSaleTax(key) {
  if (!key || preferences.has(key)) return;
  const value = await AsyncStorage.getItem(key).catch(() => null);
  if (!preferences.has(key) && (value === 'true' || value === 'false')) {
    preferences.set(key, value === 'true');
  }
}

export function rememberSaleTax(key, inclusive) {
  if (!key) return;
  preferences.set(key, inclusive);
  AsyncStorage.setItem(key, String(inclusive)).catch(() => {});
}

export function withSaleTaxDefault(product, key) {
  return preferences.has(key)
    ? {...product, isTaxInclusive: preferences.get(key)}
    : product;
}
