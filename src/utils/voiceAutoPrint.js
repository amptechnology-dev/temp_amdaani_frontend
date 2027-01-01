export function voicePrintKey(user) {
  return user?.store?._id && user?._id
    ? 'voiceAutoPrint:' + user.store._id + ':' + user._id
    : null;
}

export function canAutoPrint(draft) {
  return (
    !!draft?.freshVoiceSale &&
    !draft.manual &&
    !draft.fromImage &&
    !(draft.unresolved || []).some(
      message =>
        !draft.stockIssues?.some(
          issue =>
            issue.message &&
            issue.message === message &&
            draft.items?.some(
              item => (item.product || item.productId) === issue.productId,
            ),
        ),
    ) &&
    !!draft.items?.length &&
    draft.items.every(
      item =>
        (item.product || item.productId) &&
        Number(item.qty) > 0 &&
        item.sellingPrice != null &&
        String(item.sellingPrice).trim() !== '' &&
        Number.isFinite(Number(item.sellingPrice)) &&
        Number(item.sellingPrice) >= Number(item.discountPrice || 0),
    )
  );
}

export async function voicePrintMode(storage, user) {
  const key = voicePrintKey(user);
  if (!key) return null;
  try {
    if ((await storage.getItem(key)) !== 'true') return null;
    const mode =
      (await storage.getItem('printMode')) ||
      user.store.settings?.printMode ||
      'a4';
    return ['a4', 'a5', 'thermal'].includes(mode) ? mode : null;
  } catch {
    return null;
  }
}
