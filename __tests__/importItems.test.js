import { importItems } from '../src/utils/importItems';
test('deduplicates server-created items and separates existing and unsaved products', () => {
  const rows = importItems({
    newProducts: [{ productId: '1', name: 'Pen', price: 10 }],
    items: [
      { product: '1', name: 'Pen', isNewProduct: true },
      { productId: '2', name: 'Book' },
      { name: 'Paper', isNewProduct: true },
    ],
  });
  expect(rows).toMatchObject([
    { id: '1', price: 10, added: true },
    { id: '2', added: false },
    { name: 'Paper', added: false },
  ]);
});
