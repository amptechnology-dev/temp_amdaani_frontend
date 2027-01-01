/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import SalesBatchSelector from '../src/components/SalesBatchSelector';
import { salesBatchFields, salesProductId } from '../src/utils/salesBatch';
import api from '../src/utils/api';

let mockSettings = {batchTracking:true};
jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({authState:{user:{store:{settings:mockSettings}}}}),
}));
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/ActivityIndicator', () => 'ActivityIndicator');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));

beforeEach(() => jest.clearAllMocks());

test('hides the saved zero-stock batch when editing', async () => {
  api.get.mockResolvedValue({ success: true, data: [{ _id: 'batch1', batchNo: 'B261205-3IMU', quantity: 0, expiryDate: null }] });
  let view;
  await act(async () => { view = create(<SalesBatchSelector item={{ product: 'product1', batch: 'batch1' }} onSelect={jest.fn()} />); });
  expect(api.get).toHaveBeenCalledWith('/batch/product/product1', expect.objectContaining({ params: { include: 'batch1' } }));
  expect(view.toJSON()).toBeNull();
  act(() => view.unmount());
});

test('shows an error and retries the batch lookup', async () => {
  api.get.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ success: true, data: [] });
  let view;
  await act(async () => { view = create(<SalesBatchSelector item={{ _id: 'product1' }} onSelect={jest.fn()} />); });
  expect(JSON.stringify(view.toJSON())).toContain('Offline');
  await act(async () => { view.root.findAllByType('Button').find(button => button.props.children === 'Retry batches').props.onPress(); });
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(view.toJSON())).not.toContain('Offline');
  act(() => view.unmount());
});

test('invoice payload preserves batch identity and nullable dates', () => {
  const item = { _id: 'invoiceLine', product: 'product1', batch: 'batch1', batchNo: 'B261205-3IMU', expiryDate: null, mfgDate: null };
  expect(salesProductId(item)).toBe('product1');
  expect(salesBatchFields(item)).toEqual({ batch: 'batch1', batchNo: 'B261205-3IMU', expiryDate: null, mfgDate: null });
  expect(salesBatchFields({})).toEqual({});
});

test.each([1, -2])('allows a new sale with %s batch stock but avoids expired batches', async quantity => {
  api.get.mockResolvedValue({success:true, data:[
    {_id:'empty', batchNo:'empty', quantity:'0'},
    {_id:'expired', quantity:10, isExpired:true},
    {_id:'usable', quantity, isExpired:false},
  ]});
  const onSelect = jest.fn();
  let view;
  await act(async () => {
    view = create(<SalesBatchSelector item={{product:'product1', batchNo:'empty'}} onSelect={onSelect} />);
  });
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({batch:'usable'}));
  act(() => view.unmount());
});

test('reloading the same product after an adjustment reveals replenished stock', async () => {
  const item = {product:'p',batch:'b',unit:'Piece'};
  const onSelect = jest.fn();
  const render = revision => <SalesBatchSelector item={item} revision={revision} onSelect={onSelect} />;
  const response = quantity => ({success:true,data:[{_id:'b',batchNo:'B-123',quantity}]});
  api.get.mockResolvedValueOnce(response(0)).mockResolvedValueOnce(response(25));
  let view;
  await act(async () => { view = create(render(0)); });
  expect(view.toJSON()).toBeNull();
  await act(async () => { view.update(render(1)); });
  expect(JSON.stringify(view.toJSON())).toContain('B-123');
  expect(JSON.stringify(view.toJSON())).toContain('25');
  expect(onSelect).not.toHaveBeenCalled();
  act(() => view.unmount());
});

test('switching off both tracking modes removes retry and skips future requests', async () => {
  let view;
  const render = () => <SalesBatchSelector item={{product:'p'}} onSelect={jest.fn()} />;
  try {
    mockSettings = {batchNumberTracking:true};
    api.get.mockRejectedValueOnce(new Error('Unavailable'));
    await act(async () => { view = create(render()); });
    expect(view.root.findAllByProps({children:'Retry batches'})).toHaveLength(1);
    mockSettings = {batchTracking:false,batchNumberTracking:false,stockManagement:true};
    await act(async () => { view.update(render()); });
    expect(view.toJSON()).toBeNull();
    await act(async () => { view.unmount(); view = create(render()); });
    expect(view.toJSON()).toBeNull();
    expect(api.get).toHaveBeenCalledTimes(1);
  } finally {
    mockSettings = {batchTracking:true};
    act(() => view?.unmount());
  }
});
