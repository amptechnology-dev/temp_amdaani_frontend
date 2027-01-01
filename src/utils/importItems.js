// A parse can list the same saved product in both newProducts and invoice.items.
export function importItems(draft) {
  const products = new Map();
  for (const item of draft.newProducts || []) {
    const id = item.productId || item._id;
    if (id) products.set(id, { ...item, id, added: true });
  }
  for (const item of draft.items) {
    const id = item.productId || item.product;
    const saved = products.get(id);
    products.set(id || item, {
      ...saved,
      ...item,
      id,
      added: !!id && (saved?.added || item.isNewProduct === true),
    });
  }
  return [...products.values()];
}
