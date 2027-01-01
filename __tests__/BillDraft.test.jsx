jest.mock('../src/components/BottomSheet/ItemHsnPicker', () => 'ItemHsnPicker');
/* eslint-env jest */
import React from 'react';
import { Alert } from 'react-native';
import { act, create } from 'react-test-renderer';
import BillDraft, { BillDraftEditor, InvoiceParty } from '../src/screens/sales/BillDraft';
import BillLineSheet from '../src/screens/sales/BillLineSheet';
import { calculateSale } from '../src/utils/calculateSale';

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-image-picker', () => ({}));
jest.mock('../src/components/CustomAlert', () => 'StockAlert');
jest.mock('../src/components/VendorContactSuggestions', () => 'PhoneContacts');
jest.mock('../src/hooks/useScrollChrome', () => ({ useChromeInsets: () => 0 }));
jest.mock('../src/components/TourTarget', () => ({ TourTarget: 'TourTarget' }));
jest.mock('../src/components/PurchaseRateInfo', () => 'PurchaseRateInfo');
jest.mock('../src/components/SalesBatchSelector', () => 'Batch');
jest.mock('../src/components/BarcodeScannerModal', () => 'Scanner');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({}),
  useRoute: () => ({}),
}));
jest.mock('react-native-toast-message', () => ({}));
jest.mock('react-native-paper/lib/module/components/Surface', () => 'Surface');
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock(
  'react-native-paper/lib/module/components/ActivityIndicator',
  () => 'ActivityIndicator',
);
jest.mock('../src/components/VoiceSearch', () => ({
  VoiceSearchInput: 'VoiceSearch',
}));
jest.mock('../src/hooks/useInvoiceCatalogue', () => ({
  useInvoiceCatalogue: () => ({
    records: [{ _id: 'p', name: 'Pen', sellingPrice: 15, hsn: '1234' }],
  }),
}));
let mockBatchManaged = false;
let mockStockEnabled = false;
let mockManage = false;
const mockGet = jest.fn();
jest.mock('../src/utils/api', () => ({ get: (...args) => mockGet(...args) }));
jest.mock(
  '../src/components/BottomSheet/AdjustStocksBottmSheet',
  () => 'AdjustStock',
);
jest.mock(
  '../src/components/BottomSheet/SelectStockReasonBottomSheet',
  () => 'StockReason',
);
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
}));
jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    authState: {user:{_id:'operator',store:{_id:'store',settings:{batchTracking:mockBatchManaged}}}},
    isStockEnabled: mockStockEnabled,
    hasPermission: () => mockManage,
  }),
  permissions: {},
}));
jest.mock('@react-native-community/datetimepicker', () => 'Date');
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'Safe' }));
jest.mock(
  'react-native-paper/lib/module/components/Button/Button',
  () => 'Button',
);
jest.mock('react-native-paper/lib/module/components/Checkbox', () => ({
  Android: 'Checkbox',
}));
jest.mock(
  'react-native-paper/lib/module/components/IconButton/IconButton',
  () => 'IconButton',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'Text',
);
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () =>
  Object.assign(
    function Input() {
      return null;
    },
    { Icon: 'Icon' },
  ),
);
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));

test('inclusive tax and a line discount match the New Sale totals', async () => {
  const onSave = jest.fn();
  let tree;
  await act(async () => {
    tree = create(
      <BillLineSheet
        gst
        t={s => s}
        onSave={onSave}
        item={{
          name: 'Bhimbar',
          qty: 2,
          sellingPrice: 100,
          gstRate: 5,
          isTaxInclusive: true,
        }}
      />,
    );
  });
  const field = accessibilityLabel =>
    tree.root.findByProps({ accessibilityLabel });
  act(() => field('Discount percent').props.onChangeText('10'));
  expect(field('Discount amount').props.value).toBe('19.05');
  const labels = tree.root
    .findAllByType('Text')
    .map(node => node.props.children);
  expect(labels).toEqual(
    expect.arrayContaining(['₹190.48', '₹8.57', '₹180.00']),
  );
  act(() => tree.root.findByProps({ children: 'Save' }).props.onPress());
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ discountPrice: 10, total: 180 }),
  );
  act(() => tree.unmount());
});
test('Add item opens the invoice picker and Done retains quantities in New Sale', async () => {
  let tree;
  const navigation = { push: jest.fn() };
  await act(async () => {
    tree = create(
      <BillDraft
        navigation={navigation}
        route={{ params: { voiceDraft: { items: [] } } }}
      />,
    );
  });
  const press = label =>
    act(() =>
      tree.root
        .findAllByType('Button')
        .find(b => [b.props.children].flat().join('') === label)
        .props.onPress(),
    );
  press('+ Add item');
  expect(tree.root.findByType('VoiceSearch').props.placeholder).toContain(
    'SKU',
  );
  const row = tree.root.find(
    node => node.props.product?.name === 'Pen' && !!node.props.onSetQty,
  );
  act(() => row.props.onSetQty(row.props.product, 3));
  press('Done');
  expect(
    tree.root.findByProps({ accessibilityLabel: 'Edit Pen' }),
  ).toBeTruthy();
  press('Preview');
  expect(navigation.push.mock.calls[0][1].reviewedDraft.grandTotal).toBe(45);
  act(() => tree.unmount());
});
test.each(['voiceDraft', 'imageDraft'])(
  '%s waits for edits before opening preview',
  async key => {
    const navigation = { push: jest.fn() };
    const draft = {
      type: 'gst',
      paymentStatus: 'paid',
      invoiceNumber: 'INV-25',
      items: [{ name: 'Cycle', qty: 2, sellingPrice: 6000, gstRate: 18 }],
    };
    let tree;
    await act(async () => {
      tree = create(
        <BillDraft
          navigation={navigation}
          route={{ params: { [key]: draft } }}
        />,
      );
    });
    expect(navigation.push).not.toHaveBeenCalled();
    const button = text =>
      tree.root.findAllByType('Button').find(b => b.props.children === text);
    act(() =>
      tree.root
        .findByProps({ accessibilityLabel: 'Customer Name' })
        .props.onChangeText('Example'),
    );
    act(() =>
      tree.root
        .findByProps({ accessibilityLabel: 'Edit Cycle' })
        .props.onPress(),
    );
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Rate (price/unit)' }).props
        .value,
    ).toBe('6000');
    act(() => button('Save').props.onPress());
    expect(navigation.push).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({accessibilityLabel:'Edit invoice number'})).toHaveLength(0);
    expect(tree.root.findByProps({children:'INV-25'})).toBeTruthy();
    act(() => button('+ Extra Discount').props.onPress());
    act(() => tree.root.findByProps({label:'Extra Discount ₹'}).props.onChangeText('10'));
    act(() => button('+ Additional charge').props.onPress());
    act(() =>
      tree.root
        .findByProps({ label: 'Additional charge ₹' })
        .props.onChangeText('25'),
    );
    act(() => button('Preview').props.onPress());
    expect(navigation.push).toHaveBeenCalledWith(
      'NewSale',
      expect.objectContaining({
        reviewedDraft: expect.objectContaining({
          customerName: 'Example',
          invoiceNumber: 'INV-25',
          discountTotal: 10,
          additionalChargesTotal: 25,
          grandTotal: 14175,
          amountPaid: 14175,
        }),
      }),
    );
    act(() => tree.unmount());
  },
);
test('sample invoice keeps zero prices and per unit discounts', () => {
  const result = calculateSale(
    [
      { qty: 10, sellingPrice: 10, discount: 2, gstRate: 12 },
      { qty: 2, sellingPrice: 0 },
      { qty: 2, sellingPrice: 6000, gstRate: 18 },
      { qty: 15, sellingPrice: 0 },
    ],
    true,
  );
  expect(result.netTotal).toBe(14250);
  expect(result.roundOff).toBe(0.4);
  expect(result.totalTax).toBeCloseTo(2169.6);
});

test('New Sale shows stock review after loading new items and opens their editor', async () => {
  const item = {
    product: 'p',
    name: 'Tea',
    qty: 2,
    price: 12,
    sellingPrice: 12,
    isNewProduct: true,
  };
  let tree;
  await act(async () => {
    tree = create(
      <BillDraft
        navigation={{ push: jest.fn() }}
        route={{ params: { voiceDraft: { items: [item] } } }}
      />,
    );
  });
  await act(async () => {
    tree.root
      .findByProps({ accessibilityLabel: 'Edit Tea' })
      .props.onPress();
  });
  expect(tree.root.findByType(BillLineSheet).props.item).toBe(item);
  act(() => tree.unmount());
});

test.each([true, false])(
  'stock is per product and changes require management access (%s)',
  async manage => {
    mockStockEnabled = true;
    mockManage = manage;
    let stock = 1;
    mockGet.mockImplementation(async path => ({
      success: true,
      data: { currentStock: path.endsWith('/b') ? stock : 13, costPrice: 7 },
    }));
    const items = ['Tea', 'Milk'].map((name, i) => ({
      product: i ? 'b' : 'a',
      name,
      qty: 2,
      price: 12,
      sellingPrice: 12,
    }));
    let tree;
    await act(async () => {
      tree = create(
        <BillDraft
          navigation={{ push: jest.fn() }}
          route={{ params: { imageDraft: { items } } }}
        />,
      );
    });
    const row = name =>
      tree.root.findAllByProps({
        accessibilityLabel: 'Adjust Stock for ' + name,
      });
    expect(row('Tea')).toHaveLength(manage ? 1 : 0);
    expect(row('Milk')).toHaveLength(manage ? 1 : 0);
    expect(tree.root.findByProps({ children: '1 in stock' })).toBeTruthy();
    if (manage) {
      expect(tree.root.findByProps({testID:'stock-short-b'})).toBeTruthy();
      await act(async () => row('Milk')[0].props.onPress());
      const sheet = tree.root.findByType('AdjustStock');
      expect(sheet.props.productId).toBe('b');
      expect(sheet.props.initialQuantity).toBe('1');
      expect(sheet.props.initialSnapIndex).toBe(0);
      expect(sheet.props.costPrice).toBe(7);
      stock = 9;
      await act(async () => sheet.props.onStockAdjusted());
      expect(tree.root.findByProps({ children: '9 in stock' })).toBeTruthy();
      expect(tree.root.findByProps({ children: '13 in stock' })).toBeTruthy();
      expect(
        tree.root.findAllByProps({ accessibilityLabel: '1 warning' }),
      ).toHaveLength(0);
    }
    act(() => tree.unmount());
    mockStockEnabled = false;
  },
);

test.each(['voiceDraft', 'imageDraft'])('%s warnings allow an empty preview', async key => {
  const navigation = { push: jest.fn() };
  const draft = {items: [], warnings: ['Piece used'], unresolved: ['Check quantity']};
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params: {[key]: draft}}} />);
  });
  expect(tree.root.findAllByProps({accessibilityLabel: '2 warnings'})).toHaveLength(0);
  expect(tree.root.findAllByProps({children:'Piece used'})).toHaveLength(0);
  act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
  expect(navigation.push).toHaveBeenCalledWith('NewSale', expect.objectContaining({
    reviewedDraft: expect.objectContaining({items: [], grandTotal: 0, billingSource:key === "voiceDraft" ? "voice" : "image", allowNegativeStock:true}),
  }));
  act(() => tree.unmount());
});

test.each([0, -3])('stock %s allows preview without adjusting inventory', async currentStock => {
  mockStockEnabled = true;
  mockManage = false;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockResolvedValue({success:true, data:{currentStock}});
  const navigation = {push:jest.fn()};
  const items = [{product:'tea', name:'Tea', qty:2, sellingPrice:10, price:10}];
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params:{voiceDraft:{items}}}} />);
  });
  expect(tree.root.findByProps({children:currentStock + ' in stock'})).toBeTruthy();
  act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
  expect(navigation.push).not.toHaveBeenCalled();
  const {actions} = tree.root.findByType('StockAlert').props;
  expect(actions.some(a => a.label === 'Adjust Stock')).toBe(false);
  act(() => actions.find(a => a.label === 'Continue anyways').onPress());
  expect(navigation.push.mock.calls[0][1].reviewedDraft.allowNegativeStock).toBe(true);
  expect(navigation.push.mock.calls[0][1].reviewedDraft.items[0].quantity).toBe(2);
  alert.mockRestore();
  act(() => tree.unmount());
});

test('image shortage prompt opens stock adjustment with the shortfall and can reopen', async () => {
  mockStockEnabled = true;
  mockManage = true;
  mockGet.mockResolvedValue({success:true,data:{currentStock:0}});
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const navigation = {push:jest.fn()};
  const message = 'Do you want to add 4 Piece to stock?';
  const imageDraft = {
    items:[{product:'bag', name:'Beej Bag', qty:4, price:20, sellingPrice:20}],
    stockIssues:[{productId:'bag', shortfall:4, requested:4, message}],
  };
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params:{imageDraft}}} />);
  });
  act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
  const {actions} = tree.root.findByType('StockAlert').props;
  expect(tree.root.findByProps({children:message})).toBeTruthy();
  act(() => actions.find(a => a.label === 'Adjust Stock').onPress());
  const sheet = tree.root.findByType('AdjustStock');
  expect(sheet.props.initialQuantity).toBe('4');
  act(() => sheet.props.onChange(-1));
  expect(tree.root.findAllByType('AdjustStock')).toHaveLength(0);
  act(() => tree.root.findByProps({accessibilityLabel:'Adjust Stock for Beej Bag'}).props.onPress());
  expect(tree.root.findByType('AdjustStock').props.productId).toBe('bag');
  expect(navigation.push).not.toHaveBeenCalled();
  alert.mockRestore();
  act(() => tree.unmount());
});

test.each([true, false])('saved invoice draft preserves controls and removes only selected line (purchase %s)', purchase => {
  const rows = [{name:'Tea', qty:2, price:5}, {name:'Pen', qty:1, price:3}];
  const setItems = jest.fn();
  const onEdit = jest.fn();
  let tree;
  act(() => {
    tree = create(<BillDraftEditor purchase={purchase} items={rows} setItems={setItems}
      onChange={jest.fn()} onEdit={onEdit} party={<Party />} partyAction={<Details />} payment={<Payment />} picker={<Picker />} />);
  });
  function Details() { return null; }
  function Party() { return null; }
  expect(tree.root.findAll(n => n.type === Party || n.type === Details).map(n => n.type)).toEqual([Party, Details]);
  function Payment() { return null; }
  function Picker() { return null; }
  act(() => tree.root.findByProps({accessibilityLabel:'Edit Tea'}).props.onPress());
  expect(onEdit).toHaveBeenCalledWith(rows[0]);
  act(() => tree.root.findByProps({accessibilityLabel:'Delete Pen'}).props.onPress());
  expect(setItems.mock.calls[0][0](rows)).toEqual([rows[0]]);
  act(() => tree.root.findByProps({children:'+ Add item'}).props.onPress());
  expect(tree.root.findByType(Picker)).toBeTruthy();
  act(() => tree.root.findByType('Button').props.onPress());
  expect(tree.root.findByType(Party)).toBeTruthy();
  expect(tree.root.findByType(Payment)).toBeTruthy();
  act(() => tree.unmount());
});

test('deleting a draft item updates the preview without removing other products', async () => {
  const navigation = {push:jest.fn()};
  const items = ['Tea','Coffee'].map(name => ({name,product:name,qty:1,price:10,sellingPrice:10}));
  mockStockEnabled = false;
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params:{voiceDraft:{items}}}} />);
  });
  act(() => tree.root.findByProps({accessibilityLabel:'Delete Tea'}).props.onPress());
  act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
  const {reviewedDraft} = navigation.push.mock.calls[0][1];
  expect(reviewedDraft.items.map(row => row.name)).toEqual(['Coffee']);
  expect(reviewedDraft.grandTotal).toBe(10);
  act(() => tree.unmount());
});

test('a zero-stock service reaches preview without an inventory adjustment', async () => {
  mockStockEnabled = true;
  mockManage = true;
  mockGet.mockClear();
  const navigation = {push:jest.fn()};
  const items = [{name:'Repair',type:'service',product:'repair',qty:1,currentStock:0,price:551,sellingPrice:551}];
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params:{voiceDraft:{items}}}} />);
  });
  expect(tree.root.findAllByProps({accessibilityLabel:'Adjust Stock for Repair'})).toHaveLength(0);
  expect(mockGet.mock.calls.filter(([path]) => path !== '/invoice/last')).toEqual([]);
  act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
  expect(navigation.push.mock.calls[0][1].reviewedDraft.items[0].type).toBe('service');
  act(() => tree.unmount());
});

test.each(['voiceDraft', 'imageDraft'])('%s keeps customer and delivery details in preview', async key => {
  const navigation = { push: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{params: {[key]: {items: [{name: 'Tea', qty: 1, sellingPrice: 20}]}}}} />);
  });
  const press = label => act(() => {
    tree.root.findAllByType('Button').find(b => b.props.children === label).props.onPress();
  });
  press('Address details');
  const controls = tree.root.findAll(n => n.props.label === 'Postal code' || n.props.children === 'Address details');
  expect(controls[controls.length - 1].props.children).toBe('Address details');
  for (const [label, value] of Object.entries({
    Address: 'Main Road', 'Delivery address (optional)': 'Market Lane',
    City: 'Kolkata', State: 'West Bengal', 'Postal code': '700003',
  })) {
    act(() => tree.root.findByProps({label}).props.onChangeText(value));
  }
  press('Preview');
  expect(navigation.push.mock.calls[0][1].reviewedDraft).toMatchObject({
    customerAddress: 'Main Road', deliveryAddress: 'Market Lane',
    customerCity: 'Kolkata', customerState: 'West Bengal', customerPostalCode: '700003',
  });
  act(() => tree.unmount());
});

test('Phone and GSTIN close independently and reopen empty', async () => {
  const voiceDraft = {items: [], customerMobile: '9876543210', customerGstNumber: '19ABCDE1234F1Z5'};
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={{}} route={{params: {voiceDraft}}} />);
  });
  for (const [label, button] of [['Phone', '+ Phone'], ['GSTIN', '+ GST']]) {
    act(() => tree.root.findByProps({label}).props.right.props.onPress());
    expect(tree.root.findAllByProps({label})).toHaveLength(0);
    act(() => tree.root.findByProps({children: button}).props.onPress());
    expect(tree.root.findByProps({label}).props.value).toBe('');
  }
  act(() => tree.unmount());
});

test.each([true,false])('inline details keep party fields separate (purchase %s)', purchase => {
  const setFieldValue=jest.fn(), onPhone=jest.fn(), onTaxChange=jest.fn();
  const values={vendorName:'Supplier',partyName:'Buyer',vendorNumber:'9876543210',contactNumber:'9123456789',
    gstNumber:'19ABCDE1234F1Z5',address:'Main Road',deliveryAddress:'Market Lane',postalCode:'700003',panNumber:'ABCDE1234F'};
  let tree;
  act(()=>{tree=create(<InvoiceParty {...{purchase,values,setFieldValue,onPhone,onTaxChange}} />);});
  const field=label=>tree.root.findByProps({label});
  expect(field('Phone').props.value).toBe(purchase ? values.vendorNumber : values.contactNumber);
  expect(tree.root.findAllByProps({label:'Delivery address (optional)'}).length > 0).toBe(!purchase);
  act(()=>field('Postal code').props.onChangeText('700004'));
  expect(setFieldValue).toHaveBeenCalledWith('postalCode','700004');
  act(()=>tree.root.findByProps({children:'Address details'}).props.onPress());
  expect(setFieldValue).toHaveBeenCalledTimes(1);
  act(()=>field('GSTIN').props.right.props.onPress());
  expect(setFieldValue).toHaveBeenLastCalledWith('gstNumber','');
  expect(onPhone).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});

jest.mock('../src/screens/sales/DraftCaptureButton', () => 'InlineCapture');

test.each(['a4', 'a5', null])('new voice sale respects automatic printing mode %s', async mode => {
  const storage = require('@react-native-async-storage/async-storage');
  storage.getItem.mockImplementation(async key => key === 'printMode' ? mode : String(!!mode));
  const navigation = {push:jest.fn(), isFocused:()=>true, addListener:()=>()=>{}};
  const {parseVoiceInvoice} = require('../src/utils/voiceInvoice');
  const voiceDraft = await parseVoiceInvoice({post:async () => ({success:true,data:{
    transcript:'20 books at 70rs each',
    invoice:{paymentStatus:'paid',grandTotal:1000,amountPaid:1000,items:[
      {product:'p',name:'Book',quantity:20,sellingPrice:50,total:1000}
    ]},
  }})},'file://bill.m4a',null,false,true);
  voiceDraft.freshVoiceSale = true;
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={navigation} route={{key:'test',params:{voiceDraft}}} />);
  });
  if (mode) {
    expect(navigation.push).toHaveBeenCalledTimes(1);
    expect(navigation.push).toHaveBeenCalledWith('NewSale',expect.objectContaining({
      autoPrintMode:mode,
      reviewedDraft:expect.objectContaining({billingSource:'voice',grandTotal:1400,amountPaid:1400,
        items:[expect.objectContaining({product:'p',sellingPrice:70,quantity:20,total:1400})]}),
    }));
  } else expect(navigation.push).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});

test.each([0,-5])('voice printing continues when stock is %s',async currentStock=>{
  mockStockEnabled=true;
  const storage=require('@react-native-async-storage/async-storage');
  storage.getItem.mockImplementation(async key=>key==='printMode'?'a5':'true');
  const navigation={push:jest.fn(),isFocused:()=>true,addListener:()=>()=>{}};
  const message='Insufficient stock';
  const voiceDraft={freshVoiceSale:true,paymentStatus:'paid',
    items:[{product:'p',name:'Pen',qty:35,sellingPrice:10,currentStock}],
    stockIssues:[{productId:'p',available:currentStock,requested:35,message}],unresolved:[message]};
  let tree;
  await act(async()=>{tree=create(<BillDraft navigation={navigation} route={{key:'test',params:{voiceDraft}}}/>);});
  expect(navigation.push).toHaveBeenCalledWith('NewSale',expect.objectContaining({
    autoPrintMode:'a5',reviewedDraft:expect.objectContaining({allowNegativeStock:true,billingSource:'voice',grandTotal:350})
  }));
  act(()=>tree.unmount());
  mockStockEnabled=false;
});

test.each([25,24,0])('batch voice printing checks 25 pencil boxes against %s',async quantity=>{
  mockBatchManaged=true;
  mockManage=true;
  mockStockEnabled=true;
  const storage=require('@react-native-async-storage/async-storage');
  storage.getItem.mockImplementation(async key=>key==='printMode'?'a5':'true');
  mockGet.mockImplementation(async path=>({success:true,data:path.startsWith('/batch/')?[{_id:'box',batchNo:'001',quantity}]:{currentStock:quantity}}));
  const navigation={push:jest.fn(),isFocused:()=>true,addListener:()=>()=>{}};
  const voiceDraft={freshVoiceSale:true,paymentStatus:'paid',items:[{product:'p',name:'Pencil box',qty:25,sellingPrice:10}]};
  let tree;
  try {
    await act(async()=>{tree=create(<BillDraft navigation={navigation} route={{key:'batch',params:{voiceDraft}}}/>);});
    if(quantity===25) {
      expect(navigation.push).toHaveBeenCalledWith('NewSale',expect.objectContaining({
        autoPrintMode:'a5',reviewedDraft:expect.objectContaining({allowNegativeStock:false,items:[expect.objectContaining({batch:'box',quantity:25})]})
      }));
    } else {
      expect(navigation.push).not.toHaveBeenCalled();
      const {actions}=tree.root.findByType('StockAlert').props;
      expect(actions.map(a=>a.label)).toEqual(['Adjust Stock','Cancel']);
    }
  } finally {
    act(()=>tree?.unmount());
    mockStockEnabled=false;
    mockBatchManaged=false;
  }
});

test('second purchase barcode scrolls on focus and clears the keyboard after resize', () => {
  const {ScrollView, Keyboard, View} = require('react-native');
  const listeners = jest.spyOn(Keyboard, 'addListener');
  const metrics = jest.spyOn(Keyboard, 'metrics').mockReturnValue({screenY: 500});
  const rows = [{name:'Tea', qty:1}, {name:'Coffee', qty:1}];
  const fields = [];
  let tree;
  act(() => {
    tree = create(<BillDraftEditor purchase items={rows}
      lineDetails={(_, i, field) => { fields[i] = field; return null; }} />);
  });
  try {
    const scroll = tree.root.findByType(ScrollView);
    const scrollTo = jest.fn();
    scroll.props.ref.current = {scrollTo, getNativeScrollRef: () => ({
      measureInWindow: cb => cb(0, 100, 360, 600),
    })};
    scroll.props.onLayout();
    const layout = (y, height = 50) => ({nativeEvent:{layout:{y, height}}});
    let item = tree.root.findByProps({accessibilityLabel:'Delete Coffee'});
    while (item.type !== View || !item.props.onLayout) item = item.parent;
    let card = item.parent;
    while (card.type !== View || !card.props.onLayout) card = card.parent;
    card.props.onLayout(layout(200));
    item.props.onLayout(layout(250));
    fields[1].onDetailsLayout(layout(60));
    fields[1].onBarcodeLayout(layout(40));
    fields[1].onBarcodeFocus();
    expect(scrollTo).toHaveBeenCalledWith({y:212, animated:true});
    const show = data => listeners.mock.calls.forEach(([event, fn]) => { if (event === 'keyboardDidShow') fn(data); });
    act(() => show({endCoordinates:{screenY:450, height:350}}));
    expect(scrollTo).toHaveBeenCalledWith({y:262, animated:false});
  } finally {
    listeners.mockRestore();
    metrics.mockRestore();
    act(() => tree.unmount());
  }
});

test('new invoice suggests saved customers on focus and floats the name label only once', async () => {
  const Suggestions = require('../src/components/PartySuggestions').default;
  let tree;
  await act(async () => {
    tree = create(<BillDraft navigation={{push:jest.fn()}}
      route={{params:{voiceDraft:{items:[]}}}} />);
  });
  const name = () => tree.root.findByProps({accessibilityLabel:'Customer Name'});
  expect(name().props.placeholder).toBe('Customer Name');
  expect(tree.root.findAllByProps({accessibilityLabel:'Select customer'})).toHaveLength(0);
  act(() => name().props.onFocus());
  expect(name().props.placeholder).toBe('');
  expect(tree.root.findByType(Suggestions).props.query).toBeFalsy();
  act(() => tree.root.findByType(Suggestions).props.onSelect({
    _id:'customer-1', name:'Rina', mobile:'9876543210',
  }));
  expect(name().props.value).toBe('Rina');
  act(() => tree.root.findByProps({label:'Phone'}).props.onFocus());
  expect(tree.root.findByType(Suggestions).props.query).toBe('9876543210');
  act(() => tree.unmount());
});

test.each([[null, null], ['saved-id', null], ['saved-id', 5]])('voice item opens the item form directly and retains quantity (%s, rate %s)', async (id, voiceRate) => {
  mockManage = true;
  mockBatchManaged = true;
  const navigation = {push: jest.fn()};
  const item = {name:'Pencil', unit:'Piece', qty:25, sellingPrice:5, voiceRate, catalogueRate:6, isNewProduct:true, productId:id};
  let tree;
  try {
    await act(async () => {
      tree = create(<BillDraft navigation={navigation}
        route={{params:{voiceDraft:{items:[item], freshVoiceSale:true}}}} />);
    });
    const add = () => tree.root.findAllByProps({accessibilityLabel:'Add new item Pencil'})[0];
    act(() => add().props.onPress());
    const [route, params] = navigation.push.mock.calls[0];
    expect(route).toBe('AddItem');
    if (voiceRate) expect(params.item.sellingPrice).toBe(6);
    if (id) expect(params.item._id).toBe(id);
    else expect(params).toMatchObject({name:'Pencil', voicePrice:5, draftUnit:'Piece'});
    act(() => (params.onItemCreated || params.onDraftItemUpdated)({_id:id || 'new-id', name:'Pencil', sellingPrice:6}));
    expect(add()).toBeUndefined();
    act(() => tree.root.findByProps({accessibilityLabel:'Edit Pencil'}).props.onPress());
    expect(tree.root.findByType(BillLineSheet).props.item).toMatchObject({qty:25, sellingPrice:voiceRate ?? 6, isNewProduct:false});
    expect(tree.root.findAllByProps({placeholder:'Search items'})).toHaveLength(0);
  } finally {
    mockManage = false;
    mockBatchManaged = false;
    act(() => tree?.unmount());
  }
});

jest.mock('react-native-paper/lib/module/components/Menu/Menu', () => {
  const Menu = ({anchor, visible, children}) => visible ? children : anchor;
  Menu.Item = 'MenuItem';
  return Menu;
});

test('payment dropdown selects a method and closes', () => {
  const PaymentMenu = require('../src/screens/sales/PaymentMenu').default;
  const change = jest.fn();
  let tree;
  act(() => { tree = create(<PaymentMenu value="cash" onChange={change} />); });
  expect(tree.root.findAllByType('MenuItem')).toHaveLength(0);
  act(() => tree.root.findByProps({accessibilityLabel:'Payment type Cash'}).props.onPress());
  expect(tree.root.findAllByType('MenuItem')).toHaveLength(5);
  act(() => tree.root.findByProps({title:'Bank transfer'}).props.onPress());
  expect(change).toHaveBeenCalledWith('bank_transfer');
  expect(tree.root.findAllByType('MenuItem')).toHaveLength(0);
  act(() => tree.unmount());
});

test.each([[100,0,900],[0,100,1100],[100,50,950]])('sale breakdown shows discount %s and charge %s', (discount, charge, payable) => {
  const Breakdown = require('../src/screens/sales/SaleBreakdown').default;
  const calc = calculateSale([{qty:1, sellingPrice:1000}], false, {type:'flat', value:discount}, false, charge);
  let tree;
  act(() => { tree = create(<Breakdown calc={calc} />); });
  const labels = tree.root.findAllByType('Text').map(n => n.props.children).flat();
  expect(labels).toEqual(expect.arrayContaining(['Total amount', '1000.00', 'Amount payable', payable.toFixed(2)]));
  expect(labels.includes('− ')).toBe(!!discount);
  expect(labels.includes('+ ')).toBe(!!charge);
  act(() => tree.unmount());
});

test('proforma opens an editable manual sale and carries the source through preview', async () => {
  const {proformaInvoiceParams} = require('../src/utils/proforma');
  const params = proformaInvoiceParams({_id:'pi', proformaNumber:'PI-1002', customer:'customer',
    customerName:'Buyer', items:[{name:'Tea', product:'tea', quantity:2, sellingPrice:50}]});
  const navigation = {push:jest.fn()};
  let tree;
  await act(async () => { tree = create(<BillDraft navigation={navigation} route={{params}} />); });
  expect(navigation.push).not.toHaveBeenCalled();
  expect(tree.root.findByProps({label:'Remarks'}).props.value).toBe('Created from proforma PI-1002');
  await act(async () => { await tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress(); });
  const preview = navigation.push.mock.calls[0][1].reviewedDraft;
  expect(preview).toMatchObject({sourceProforma:'pi', customer:'customer', grandTotal:100, amountPaid:100});
  expect(preview.billingSource).toBeUndefined();
  act(() => tree.unmount());
});

test('saving stock for an existing voice product refreshes the total and batch', async () => {
  mockManage = mockStockEnabled = mockBatchManaged = true;
  let stock = 0;
  mockGet.mockImplementation(async () => ({success:true,data:{currentStock:stock}}));
  const navigation = {push:jest.fn()};
  const item = {name:'Pencil',qty:2,sellingPrice:5,isNewProduct:true,productId:'p'};
  let tree;
  try {
    await act(async () => {
      tree = create(<BillDraft navigation={navigation} route={{params:{voiceDraft:{items:[item]}}}} />);
    });
    expect(tree.root.findByProps({children:'0 in stock'})).toBeTruthy();
    act(() => tree.root.findAllByProps({accessibilityLabel:'Add new item Pencil'})[0].props.onPress());
    stock = 25;
    await act(async () => navigation.push.mock.calls[0][1].onDraftItemUpdated({_id:'p',name:'Pencil'}));
    expect(tree.root.findByProps({children:'25 in stock'})).toBeTruthy();
    expect(tree.root.findByType('Batch').props.revision).toBe(1);
    await act(async () => tree.root.findByProps({accessibilityLabel:'Adjust Stock for Pencil'}).props.onPress());
    stock = 30;
    await act(async () => tree.root.findByType('AdjustStock').props.onStockAdjusted());
    expect(tree.root.findByProps({children:'30 in stock'})).toBeTruthy();
    expect(tree.root.findByType('Batch').props.revision).toBe(2);
  } finally {
    mockManage = mockStockEnabled = mockBatchManaged = false;
    act(() => tree?.unmount());
  }
});

test('payment fields clear an overlay keyboard and refocus without another keyboard event', () => {
  const {ScrollView, Keyboard, TextInput} = require('react-native');
  const listeners = jest.spyOn(Keyboard, 'addListener');
  const metrics = jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  const input = jest.spyOn(TextInput.State, 'currentlyFocusedInput');
  const scrollTo = jest.fn();
  let tree, controls;
  try {
    act(() => {
      tree = create(<BillDraftEditor items={[]} payment={props => {controls = props; return null;}} />);
    });
    const scroll = tree.root.findByType(ScrollView);
    scroll.props.ref.current = {scrollTo, getInnerViewRef: () => ({}), getNativeScrollRef: () => ({
      measureInWindow: cb => cb(0, 100, 360, 600),
    })};
    const focus = y => {
      input.mockReturnValue({measureLayout: (_, cb) => cb(0, y, 100, 40)});
      act(() => controls.focus());
    };
    focus(500);
    act(() => listeners.mock.calls.forEach(([event, fn]) => {
      if (event === 'keyboardDidShow') fn({endCoordinates:{screenY:450, height:350}});
    }));
    expect(scrollTo).toHaveBeenCalledWith({y:206, animated:true});
    expect(controls.padding).toBe(250);
    focus(600);
    expect(scrollTo).toHaveBeenCalledWith({y:306, animated:true});
  } finally {
    act(() => tree?.unmount());
    input.mockRestore();
    metrics.mockRestore();
    listeners.mockRestore();
  }
});

test('customer suggestions scroll past the first five and load the next group', () => {
  const {ScrollView} = require('react-native');
  const Suggestions = require('../src/components/PartySuggestions').default;
  const records = Array.from({length:45}, (_,i) => ({name:'Customer '+i, _id:String(i)}));
  let tree;
  act(() => {tree = create(<Suggestions records={records} onSelect={jest.fn()} />);});
  expect(tree.root.findByProps({children:'Customer 6'})).toBeTruthy();
  act(() => tree.root.findByType(ScrollView).props.onScroll({nativeEvent:{
    contentOffset:{y:1050}, contentSize:{height:1260}, layoutMeasurement:{height:210},
  }}));
  expect(tree.root.findByProps({children:'Customer 44'})).toBeTruthy();
  act(() => tree.unmount());
});

test('new partial payment prompts before preview and accepts an existing customer without a phone', async () => {
  const navigation = {push:jest.fn()};
  const alert = jest.spyOn(Alert,'alert').mockImplementation(() => {});
  const draft = {paymentStatus:'partial',amountPaid:100,items:[
    {product:'p',name:'Book',qty:1,sellingPrice:416},
  ]};
  let tree;
  try {
    for (const customer of [null, 'existing']) {
      await act(async () => {
        tree = create(<BillDraft navigation={navigation} route={{params:{voiceDraft:{
          ...draft,customer,customerName:customer ? 'Raju Samanta' : '',
        }}}} />);
      });
      act(() => tree.root.findAllByType('Button').find(b => b.props.children === 'Preview').props.onPress());
      if (!customer) {
        expect(tree.root.findByType('StockAlert').props.title).toBe('Customer required');
        expect(navigation.push).not.toHaveBeenCalled();
      } else {
        expect(navigation.push.mock.calls[0][1].reviewedDraft).toMatchObject({amountPaid:100,amountDue:316});
      }
      act(() => tree.unmount());
    }
  } finally { alert.mockRestore(); }
});

test('blocks entering a partial amount until a customer is added', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const voiceDraft = {paymentStatus:'paid',items:[{name:'Book',product:'book',qty:1,sellingPrice:416}]};
  let tree;
  try {
    await act(async () => {
      tree = create(<BillDraft navigation={{push:jest.fn()}} route={{params:{voiceDraft}}} />);
    });
    const received = () => tree.root.findByProps({accessibilityLabel:'Received'});
    act(() => received().props.onChangeText('100'));
    expect(tree.root.findByType('StockAlert').props.title).toBe('Customer required');
    expect(received().props.value).toBe('416');
    const {actions} = tree.root.findByType('StockAlert').props;
    expect(actions.map(action => action.label)).toEqual(['Cancel', 'Add customer']);
    act(() => actions[1].onPress());
    expect(tree.root.findAllByType('StockAlert')).toHaveLength(0);
    expect(alert).not.toHaveBeenCalled();
  } finally {
    act(() => tree?.unmount());
    alert.mockRestore();
  }
});

test('purchase header back closes the picker and retains invoice items', () => {
  const items = [{name:'Tea', qty:2, price:5}];
  function Picker() { return null; }
  let tree, back;
  function PurchaseDraft() {
    const state = React.useState(false);
    back = () => state[1](false);
    return <BillDraftEditor purchase items={items} pickerState={state} picker={<Picker />} />;
  }
  act(() => { tree = create(<PurchaseDraft />); });
  act(() => tree.root.findByProps({children:'+ Add item'}).props.onPress());
  expect(tree.root.findAllByType(Picker)).toHaveLength(1);
  act(back);
  expect(tree.root.findAllByType(Picker)).toHaveLength(0);
  expect(tree.root.findByProps({accessibilityLabel:'Edit Tea'})).toBeTruthy();
  act(() => tree.unmount());
});
