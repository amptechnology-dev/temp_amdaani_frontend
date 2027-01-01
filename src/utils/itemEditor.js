import api from './api';

// Start the edit request on tap, before the form and its selectors mount.
// Only a matching navigation can reuse it. Restored routes fetch fresh data.
let pending;
let sequence = 0;

export function openItemEditor(navigation, item, scanOnOpen = false) {
  if (!item?.id || !navigation.isFocused()) return;
  const editRequest = ++sequence;
  const request = api.get('/product/id/' + item.id);
  // The user can leave before the editor attaches its own error handler.
  request.catch(() => {});
  pending = { id: item.id, editRequest, request };
  navigation.navigate('AddItem', { item, editRequest, ...(scanOnOpen && { scanOnOpen }) });
}

export function loadItemForEdit(id, editRequest) {
  if (pending && pending.id === id && pending.editRequest === editRequest) {
    const { request } = pending;
    pending = null;
    return request;
  }
  return api.get('/product/id/' + id);
}

export function productPrefill(
  data,
  initial,
  current,
  mrpEnabled,
  generatingBarcode,
) {
  const patch = {};
  const batch = data?.openingBatch?.batchNo ?? data?.batchNo;
  if (batch != null && current.batchNo === initial.batchNo)
    patch.batchNo = String(batch);
  for (const field of ['mfgDate', 'expiryDate']) {
    if (current[field] === initial[field]) {
      patch[field] = (data?.openingBatch?.[field] || data?.[field] || '').slice(
        0,
        10,
      );
    }
  }
  if (
    Array.isArray(data?.barcodes) &&
    current.barcodes === initial.barcodes &&
    !generatingBarcode
  ) {
    patch.barcodes = data.barcodes;
  }
  if (mrpEnabled && current.mrp === initial.mrp) {
    patch.mrp = Number(data?.mrp) > 0 ? String(data.mrp) : '';
  }
  return { ...current, ...patch };
}
