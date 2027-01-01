import {clearCatalogue, loadCatalogue, invalidateCatalogue, catalogueSnapshot} from '../src/utils/itemCatalogue';

afterEach(clearCatalogue);
test('preload and tab share a request and cache even an empty store', async () => {
  const get = jest.fn().mockResolvedValue({data:{docs:[],hasNextPage:false}});
  const preload = loadCatalogue('a',get);
  expect(loadCatalogue('a',get)).toBe(preload);
  await preload;
  await loadCatalogue('a',get);
  expect(get).toHaveBeenCalledTimes(1);
  invalidateCatalogue();
  expect(catalogueSnapshot('a').data.docs).toEqual([]);
  await loadCatalogue('a',get);
  expect(get).toHaveBeenCalledTimes(2);
});
test('a response arriving after logout cannot restore the catalogue', async () => {
  const pending = loadCatalogue('a',async () => ({data:{docs:[{_id:'old'}]}}));
  clearCatalogue();
  expect(await pending).toBeNull();
  expect(catalogueSnapshot('a')).toBeNull();
});
