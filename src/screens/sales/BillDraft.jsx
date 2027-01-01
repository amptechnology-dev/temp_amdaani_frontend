import { needsPaymentCustomer, paymentCustomerMessage } from '../../utils/salePayment';
import SaleBreakdown from './SaleBreakdown';
import PaymentMenu from './PaymentMenu';
import PartySuggestions from '../../components/PartySuggestions';
import {checkSaleStock, managesBatches, needsManualProduct} from '../../utils/batchStockPolicy';
import SalesBatchSelector from '../../components/SalesBatchSelector';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {canAutoPrint, voicePrintMode} from '../../utils/voiceAutoPrint';
import { isService } from '../../utils/itemType';
import BillLineSheet from './BillLineSheet';
import { InlineItemPicker, sameItem } from './InlineItemPicker';
import CustomAlert from '../../components/CustomAlert';
import DraftCapture from './DraftCapture';
import { DraftStockSheets, stockId, useDraftStock } from './DraftStock';
import { useAuth, permissions } from '../../context/AuthContext';
import PhoneContacts from '../../components/VendorContactSuggestions';
import React, { useState } from 'react';
import {
  Alert,
  BackHandler,
  TextInput as Input,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Dimensions,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Button,
  IconButton,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useInvoiceCatalogue } from '../../hooks/useInvoiceCatalogue';
import { calculateSale } from '../../utils/calculateSale';
import api from '../../utils/api';

import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
const money = n => '₹' + Number(n).toFixed(2);
const numeric = value =>
  /^\d*\.?\d*$/.test(value) && Number.isFinite(Number(value));

function Field({ inputRef, label, value, onChangeText, decimal, ...props }) {
  return (
    <TextInput
      ref={inputRef}
      mode="outlined"
      dense
      label={label}
      value={String(value ?? '')}
      activeOutlineColor="#1a73e8"
      theme={{ roundness: 12 }}
      keyboardType={decimal ? 'decimal-pad' : 'default'}
      onChangeText={v => {
        if (!decimal || numeric(v)) onChangeText(v);
      }}
      {...props}
    />
  );
}

// Saved invoices retain their own Formik state, tax calculations and update endpoints.

function PartyFields({
  draft,
  patch,
  t = (word) => word,
  phone,
  setPhone,
  gst,
  setGst,
  addressOpen,
  setAddressOpen,
  onSelectCustomer,
  lookup,
  purchase,
}) {
  const { colors, dark } = useTheme();
  const blue = dark ? '#91c5ff' : '#1766d6';
  const [activeField, setActiveField] = useState('');
  const [requested, setRequested] = useState(false);
  const {records, loading, error, retry} = useInvoiceCatalogue('customer', requested);
  const focus = field => {
    setActiveField(field);
    if (!lookup) setRequested(true);
    if (field === 'name') lookup?.focusName();
    else lookup?.focusPhone();
  };
  const suggestions = field => {
    if (activeField !== field) return null;
    if (lookup) return lookup.inlineSuggestions ?? null;
    if (error) return <Button onPress={retry}>Retry loading customers</Button>;
    if (loading) return <Text>Loading customers…</Text>;
    return <PartySuggestions records={records}
      query={field === 'name' ? draft.customerName : draft.customerMobile}
      onSelect={row => { setActiveField(''); onSelectCustomer(row); }} />;
  };
  const nameFocused = activeField === 'name';
  const floatName = nameFocused || !!draft.customerName;
  const nameBackground = { backgroundColor: colors.background };
  const muted = { color: colors.onSurfaceVariant };
  const line = { borderColor: colors.outlineVariant };
  const chip = (title, onPress) => (
    <Button
      compact
      mode="outlined"
      textColor={blue}
      style={[line, { backgroundColor: colors.surface }]}
      labelStyle={s.smallButtonLabel}
      contentStyle={{ height: 30 }}
      onPress={onPress}
    >
      {title}
    </Button>
  );

  return (
    <>
      <View style={{ marginTop: 8 }}>
        <View style={[s.row, s.box, nameBackground, {
          borderRadius: 12,
          borderColor: nameFocused ? '#1a73e8' : colors.outline,
          borderWidth: nameFocused ? 2 : 1,
          paddingHorizontal: nameFocused ? 12 : 13,
          height: 46,
        }]}>
          <Input
            style={[s.page, s.bold, { height: 44, padding: 0, color: colors.onSurface }]}
            ref={lookup?.nameRef}
            onFocus={() => focus('name')}
            onBlur={() => { setActiveField(''); lookup?.blurName(); }}
            placeholderTextColor={muted.color}
            placeholder={floatName ? '' : purchase ? 'Vendor Name' : t('Customer Name')}
            accessibilityLabel={purchase ? 'Vendor Name' : t('Customer Name')}
            value={draft.customerName || ''}
            onChangeText={(customerName) => patch({ customerName, customer: null })}
          />
          <PhoneContacts
            compact
            onSelect={({ name, number }) => {
              if (!/^\d{10}$/.test(number))
                return Alert.alert('Choose a 10-digit mobile number');
              if (lookup) {
                lookup.contact({ name, number });
                setPhone(true);
                return;
              }
              if (number !== draft.customerMobile) {
                patch({
                  customer: null,
                  customerName: name === number ? '' : name,
                  customerMobile: number,
                  customerAddress: '',
                  deliveryAddress: '',
                  customerState: '',
                  customerCity: '',
                  customerPostalCode: '',
                  customerGstNumber: '',
                });
                setGst(false);
              }
              setPhone(true);
            }}
          />
        </View>
        {floatName && <Text pointerEvents="none"
          style={{
            position: 'absolute',
            top: -8,
            left: 10,
            paddingHorizontal: 4,
            fontSize: 11,
            lineHeight: 15,
            color: nameFocused ? '#1a73e8' : muted.color,
            ...nameBackground,
          }}
        >
          {purchase ? 'Vendor Name' : t('Customer Name')}
        </Text>}
      </View>
      {suggestions('name')}
      {(!phone || !gst) && (
        <View style={s.right}>
          {!phone && chip('+ ' + t('Phone'), () => setPhone(true))}
          {!gst && chip('+ GST', () => setGst(true))}
        </View>
      )}
      {phone && (
        <View ref={lookup?.phoneAnchor} collapsable={false}>
          <Field
            inputRef={lookup?.phoneRef}
            onFocus={() => focus('phone')}
            onBlur={() => { setActiveField(''); lookup?.blurPhone(); }}
            label={t('Phone')}
            keyboardType="phone-pad"
            maxLength={10}
            value={draft.customerMobile}
            right={
              <TextInput.Icon
                icon="close"
                size={18}
                accessibilityLabel="Remove phone"
                forceTextInputFocus={false}
                onPress={() => {
                  patch({ customer: null, customerMobile: '' });
                  setPhone(false);
                }}
              />
            }
            onChangeText={(v) =>
              patch({
                customer: null,
                customerMobile: v.replace(/\D/g, ''),
              })
            }
          />
          {suggestions('phone')}
        </View>
      )}
      {gst && (
        <Field
          label="GSTIN"
          autoCapitalize="characters"
          maxLength={15}
          value={draft.customerGstNumber}
          right={
            <TextInput.Icon
              icon="close"
              size={18}
              accessibilityLabel="Remove GSTIN"
              forceTextInputFocus={false}
              onPress={() => {
                patch({ customerGstNumber: '' });
                setGst(false);
              }}
            />
          }
          onChangeText={(v) => patch({ customerGstNumber: v.toUpperCase() })}
        />
      )}
      {addressOpen &&
        [
          ['customerAddress', 'Address'],
          ...(purchase
            ? []
            : [['deliveryAddress', 'Delivery address (optional)']]),
          ['customerCity', 'City'],
          ['customerState', 'State'],
          ['customerPostalCode', 'Postal code'],
        ].map(([field, label]) => (
          <Field
            key={field}
            label={label}
            value={String(draft[field] || '')}
            keyboardType={
              field === 'customerPostalCode' ? 'number-pad' : 'default'
            }
            onChangeText={(v) => patch({ [field]: v })}
          />
        ))}
      <Button
        compact
        icon={addressOpen ? 'chevron-up' : 'chevron-down'}
        contentStyle={{ height: 30 }}
        labelStyle={s.smallButtonLabel}
        onPress={() => setAddressOpen((open) => !open)}
      >
        Address details
      </Button>
    </>
  );
}

export function InvoiceParty({
  purchase,
  values,
  setFieldValue,
  nameRef,
  phoneRef,
  onName,
  onPhone,
  onContact,
  focus,
  blur,
  setLayout,
  inlineSuggestions,
  onTaxChange,
}) {
  const draft = {
    customerName: purchase ? values.vendorName : values.partyName,
    customerMobile: purchase ? values.vendorNumber : values.contactNumber,
    customerGstNumber: values.gstNumber,
    customerAddress: values.address,
    deliveryAddress: values.deliveryAddress,
    customerCity: values.city,
    customerState: values.state,
    customerPostalCode: values.postalCode,
  };
  const [phone, setPhone] = useState(!!draft.customerMobile);
  const [gst, setGst] = useState(!!values.gstNumber);
  const [addressOpen, setAddressOpen] = useState(
    !!(
      values.address ||
      values.deliveryAddress ||
      values.city ||
      values.state ||
      values.postalCode
    ),
  );
  React.useEffect(() => {
    if (draft.customerMobile) setPhone(true);
  }, [draft.customerMobile]);
  React.useEffect(() => {
    if (values.gstNumber) setGst(true);
  }, [values.gstNumber]);
  const fields = {
    customerAddress: 'address',
    deliveryAddress: 'deliveryAddress',
    customerCity: 'city',
    customerPostalCode: 'postalCode',
    customerState: 'state',
    customerGstNumber: 'gstNumber',
  };
  const patch = (changes) => {
    if ('customerName' in changes) return onName(changes.customerName);
    if ('customerMobile' in changes) return onPhone(changes.customerMobile);
    for (const [key, value] of Object.entries(changes)) {
      const field = fields[key];
      if (!field) continue;
      setFieldValue(field, value);
      if (field === 'gstNumber' || field === 'state') onTaxChange(field, value);
    }
  };
  const open = (ref, type) => {
    if (setLayout) ref.current?.measureInWindow?.((x, y, width, height) =>
      setLayout({ x, y: y + height, width, height }),
    );
    focus(type);
  };
  const phoneAnchor = React.useRef(null);
  const lookup = {
    inlineSuggestions,
    nameRef,
    phoneRef,
    phoneAnchor,
    contact: onContact,
    focusName: () => open(nameRef, 'name'),
    blurName: () => blur('name'),
    focusPhone: () => open(phoneAnchor, 'mobile'),
    blurPhone: () => blur('mobile'),
  };
  return (
    <PartyFields
      {...{
        purchase,
        draft,
        patch,
        phone,
        setPhone,
        gst,
        setGst,
        addressOpen,
        setAddressOpen,
        lookup,
      }}
    />
  );
}

function SaleLineBatch({item, index, setItems, revision}) {
  const {authState} = useAuth();
  const id = stockId(item);
  if (!id || isService(item) || !managesBatches(authState?.user?.store?.settings)) return null;
  return <SalesBatchSelector key={id} revision={revision} item={item} onSelect={fields =>
    setItems(rows => rows.map((row, i) => i === index && stockId(row) === id
      ? {...row, ...fields} : row))
  } />;
}

function addDraftProduct(navigation, item, index, setItems, onChange) {
  const id = stockId(item);
  const apply = product => {
    setItems(rows => rows.map((row, i) => {
      if (i !== index) return row;
      const qty = row.qty ?? row.quantity ?? 1;
      const price = row.voiceRate != null && row.sellingPrice !== ''
        ? row.sellingPrice
        : product.sellingPrice ?? row.sellingPrice;
      return {...row, ...product, product: product._id, productId: product._id,
        isNewProduct: false, qty, quantity: qty, sellingPrice: price, price};
    }));
    onChange?.(product._id);
  };
  // Voice parsing can already have created a catalogue entry.
  navigation.push('AddItem', id ? {
    item: {...item, id, _id: id, ...(item.voiceRate != null && Number.isFinite(item.catalogueRate)
      ? {sellingPrice: item.catalogueRate, price: item.catalogueRate} : {})}, onDraftItemUpdated: apply,
  } : {
    name: item.name, voicePrice: item.sellingPrice, draftUnit: item.unit,
    type: item.type, onItemCreated: apply,
  });
}

function NewProductAction({navigation, item, index, setItems, onChange}) {
  const {hasPermission} = useAuth();
  if (!navigation || !hasPermission(permissions.CAN_MANAGE_PRODUCTS)) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={'Add new item ' + item.name}
      hitSlop={7} style={({pressed}) => [s.addProduct, pressed && {opacity:0.65}]}
      onPress={event => {
        event?.stopPropagation?.();
        addDraftProduct(navigation, item, index, setItems, onChange);
      }}>
      <Icon name="plus" size={17} color="white" />
    </Pressable>
  );
}

// Measure only the part of the scroll viewport actually covered by the keyboard.
function usePaymentScroll(scroll, offset) {
  const [padding, setPadding] = useState(0);
  const top = React.useRef(null);
  const field = React.useRef(null);
  const reveal = React.useCallback(() => {
    const input = field.current;
    const view = scroll.current;
    if (!input || !view || top.current == null) return;
    view.getNativeScrollRef?.()?.measureInWindow?.((x, y, w, h) => {
      if (field.current !== input || top.current == null || !h) return;
      const covered = Math.max(0, y + h - top.current);
      setPadding(covered);
      const inner = view.getInnerViewRef?.();
      if (!inner) return;
      input.measureLayout?.(inner, (left, rowY, width, height) => {
        if (field.current !== input || top.current == null || !height) return;
        const target = Math.ceil(rowY + height + 16 - (h - covered));
        if (target > offset.current + 1) view.scrollTo({y: target, animated: true});
      }, () => {});
    });
  }, [scroll, offset]);
  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', ({endCoordinates}) => {
      top.current = endCoordinates.screenY;
      reveal();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      top.current = null;
      setPadding(0);
    });
    return () => { field.current = null; show.remove(); hide.remove(); };
  }, [reveal]);
  const focus = event => {
    field.current = Input.State.currentlyFocusedInput() || event?.currentTarget;
    top.current = Keyboard.metrics?.()?.screenY ?? top.current;
    reveal();
  };
  const blur = () => { field.current = null; };
  return {focus, blur, reveal, padding};
}

export function BillDraftEditor({ editDraft, onVoiceEdit, navigation, previewOpen, computedItems, purchase, party, partyAction, items, setItems, onChange, onEdit,
  picker, pickerState, payment, paymentAction, footer, lineDetails, loading, extra }) {
  const localPicker = useState(false);
  const [picking, setPicking] = pickerState ?? localPicker;
  const draftScroll = React.useRef(null);
  const offset = React.useRef(0);
  const payScroll = usePaymentScroll(draftScroll, offset);
  const positions = React.useRef({rows: [], top: 0, height: Infinity});
  const active = React.useRef(null);
  const [overlap, setOverlap] = useState(0);
  const reveal = React.useCallback((animated = true) => {
    const pos = positions.current;
    const row = pos.rows[active.current];
    if (!row || active.current == null) return;
    // All offsets are local layout coordinates, independent of native scrolling.
    const bottom = pos.card + row.item + row.details + row.barcode;
    const visible = Math.min(pos.height, pos.keyboardTop - pos.top);
    const y = Math.ceil(bottom + 12 - visible);
    if (visible > 0 && y > offset.current + 1) {
      draftScroll.current?.scrollTo({y, animated});
    }
  }, []);
  const syncViewport = React.useCallback(() => {
    draftScroll.current?.getNativeScrollRef()?.measureInWindow((x, top, width, height) => {
      if (!draftScroll.current || !height) return;
      const pos = positions.current;
      Object.assign(pos, {top, height});
      setOverlap(pos.open ? Math.max(0, top + height - pos.keyboardTop) : 0);
      if (pos.open) reveal(false);
    });
  }, [reveal]);
  React.useEffect(() => {
    if (!purchase) return;
    const pos = positions.current;
    const show = Keyboard.addListener('keyboardDidShow', ({endCoordinates}) => {
      pos.open = true;
      pos.keyboardTop = endCoordinates.screenY;
      pos.lastHeight = endCoordinates.height;
      syncViewport();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      pos.open = false;
      setOverlap(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, [purchase, syncViewport]);
  const record = (index, key) => ({nativeEvent: {layout}}) => {
    const rows = positions.current.rows;
    if (!rows[index]) rows[index] = {};
    rows[index][key] = layout.y + (key === 'barcode' ? layout.height : 0);
    if (active.current === index) reveal(false);
  };
  const barcodeFocus = index => ({
    onDetailsLayout: record(index, 'details'),
    onBarcodeLayout: record(index, 'barcode'),
    onBarcodeFocus: () => {
      active.current = index;
      const pos = positions.current;
      const screen = Dimensions.get('screen').height;
      pos.keyboardTop = Keyboard.metrics()?.screenY ?? screen - (pos.lastHeight || screen * 0.42);
      reveal();
    },
    onBarcodeBlur: () => {
      if (active.current === index) active.current = null;
    },
  });
  const { colors, dark } = useTheme();
  const blue = dark ? '#91c5ff' : '#1766d6';
  const card = [s.card, { backgroundColor: colors.surface,
    borderColor: dark ? colors.outlineVariant : '#e3eaf4' }];
  const heading = (icon, label) => (
    <View style={s.heading}>
      <View style={[s.symbol, { backgroundColor: dark ? '#17355c' : '#e7f1ff' }]}>
        <Icon name={icon} color={blue} size={15} />
      </View>
      <Text style={s.title}>{label}</Text>
    </View>
  );
  React.useEffect(() => {
    if (!picking) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicking(false);
      return true;
    });
    return () => sub.remove();
  }, [picking, setPicking]);
  if (loading) return picker;
  if (picking) return (
    <View style={s.page}>
      {picker}
      <Button mode="contained" style={{ margin: 12 }} onPress={() => setPicking(false)}>
        Done · {items.length} items
      </Button>
    </View>
  );
  return (
    <View style={s.page}>
    <ScrollView keyboardShouldPersistTaps="handled"
      ref={draftScroll}
      onLayout={() => { if (purchase) syncViewport(); payScroll.reveal(); }}
      onContentSizeChange={() => { if (positions.current.open) reveal(false); payScroll.reveal(); }}
      onScrollBeginDrag={() => { active.current = null; }}
      keyboardDismissMode="none"
      onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: dark ? colors.background : '#f4f7fc' }}
      contentContainerStyle={purchase ? {padding: 10, gap: 10, paddingBottom: 10 + overlap} : {padding: 12, gap: 12, paddingBottom: 32 + payScroll.padding}}>
      <View style={[card, { paddingVertical: 8, paddingHorizontal: 12, gap: 4 }]}>
        {party}
        {partyAction}
      </View>
      {extra}
        <DraftCapture editDraft={editDraft} onVoiceEdit={onVoiceEdit} previewOpen={previewOpen} items={items} setItems={setItems} purchase={purchase} onApply={() => onChange()} />
      <View style={card} onLayout={purchase ? e => { positions.current.card = e.nativeEvent.layout.y; } : undefined}>
        <View style={s.row}>
          {heading('package-variant-closed', 'Items · ' + items.length)}
          <Button mode="contained" compact buttonColor="#1a73e8" textColor="white"
            style={{borderRadius: 9}} contentStyle={{height: 32}} labelStyle={s.smallButtonLabel}
            onPress={() => { Keyboard.dismiss(); setPicking(true); }}>+ Add item</Button>
        </View>
        {items.map((item, index) => (
          <View key={String(item._id || item.productId || item.name) + ':' + index}
            onLayout={purchase ? record(index, 'item') : undefined}
            style={[s.item, purchase && {paddingTop: 8, paddingBottom: 12, paddingHorizontal: 0}, { borderColor: colors.outlineVariant },
              index === items.length - 1 && {borderBottomWidth: 0, paddingBottom: 0}]}>
            <View style={s.row}>
              <Pressable style={s.page} accessibilityRole="button"
                accessibilityLabel={'Edit ' + item.name} onPress={() => onEdit(item)}>
                <View style={s.row}>
                  <View style={[s.page, s.productName]}>
                    <Text style={[s.bold, {flexShrink:1}]}>{item.name}{isService(item) ? ' · Service' : ''}</Text>
                    {!purchase && item.isNewProduct && <NewProductAction
                      {...{navigation, item, index, setItems, onChange}} />}
                  </View>
                  {computedItems?.[index]?.total != null && <Text style={s.bold}>{money(computedItems[index].total)}</Text>}
                </View>
                <View style={[s.row, purchase && {marginTop: 5, flexWrap: 'wrap'}]}>
                  {purchase ? (
                    <View style={s.purchasePrices}>
                      <Text style={[s.purchaseRate, {color: colors.onSurfaceVariant}]}>
                        {item.qty ?? item.quantity} {item.unit}
                        <Text style={{color: colors.outline}}> × </Text>
                        <Text style={{fontWeight: '700', color: blue}}>
                          {money(item.costPrice ?? item.price ?? item.rate ?? 0)}
                        </Text>
                      </Text>
                      {Number(item.mrp) > 0 && (
                        <View style={[s.mrpTag, {backgroundColor: dark ? '#27354A' : '#EFF4FA'}]}>
                          <Text style={[s.mrpCaption, {color: colors.onSurfaceVariant}]}>MRP</Text>
                          <Text style={[s.mrpValue, {color: colors.onSurface}]}>{money(item.mrp)}</Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    <Text style={[s.detail, s.page, {color: colors.onSurfaceVariant}]}>
                      {item.qty} {item.unit} × {money(item.sellingPrice ?? item.price ?? 0)}
                    </Text>
                  )}
                  <Text style={[s.detail, purchase && {marginTop: 0}, {color: colors.onSurfaceVariant}]}>
                    GST {((purchase ? item.purchaseGstRate : item.gstRate) ?? item.gstRate ?? 0)}%
                  </Text>
                </View>
                {!!(item.hsn || Number(purchase ? item.purchaseDiscount : item.discountPrice ?? item.discount)) && (
                  <Text style={[s.detail, {color: colors.onSurfaceVariant}]}>
                    {[
                      item.hsn && 'HSN/SAC ' + item.hsn,
                      Number(purchase ? item.purchaseDiscount : item.discountPrice ?? item.discount) > 0 &&
                        'Discount ' + money(purchase ? item.purchaseDiscount : item.discountPrice ?? item.discount),
                    ].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </Pressable>
              <IconButton icon="pencil-outline" style={{margin: 0, width: 26, height: 26}} size={14} hitSlop={8}
                iconColor={blue} onPress={() => onEdit(item)}
                accessibilityLabel={'Edit details for ' + item.name} />
              <IconButton icon="delete-outline" style={{margin: 0, width: 26, height: 26}} size={15} hitSlop={8}
                iconColor={colors.error}
                accessibilityLabel={'Delete ' + item.name}
                onPress={() => {
                  onChange();
                  setItems(rows => rows.filter((_, i) => i !== index));
                }} />
            </View>
            {!purchase && <SaleLineBatch item={item} index={index} setItems={setItems} />}
            {lineDetails?.(item, index, barcodeFocus(index))}
          </View>
        ))}
      </View>
      {!!payment && <View style={card}>
        <View style={s.row}>{heading('wallet-outline', 'Payment')}{paymentAction}</View>
        {typeof payment === 'function' ? payment(payScroll) : payment}
      </View>}
    </ScrollView>
    {footer}
    </View>
  );
}

export default function BillDraft({ navigation, route }) {
  const key = route.params.imageDraft ? 'imageDraft' : 'voiceDraft';
  const original = route.params[key];
  const [draft, setDraft] = useState(original);
  const [items, setItems] = useState(original.items);
  const { authState, isStockEnabled, hasPermission } = useAuth();
  const strictStock = managesBatches(authState?.user?.store?.settings);
  const checkingStock = React.useRef(false);
  const [busyStock,setBusyStock] = useState(false);
  const [checkingPrint, setCheckingPrint] = useState(() =>
    key === 'voiceDraft' && canAutoPrint(original) && !(strictStock && original.items.some(needsManualProduct)));
  const paymentScroll = React.useRef(null);
  const paymentOffset = React.useRef(0);
  const payScroll = usePaymentScroll(paymentScroll, paymentOffset);
  const inventory = useDraftStock(items, (isStockEnabled || strictStock) && !checkingPrint);

  const [nextInvoiceNo, setNextInvoiceNo] = useState('');
  const invoicePrefix = authState?.user?.store?.settings?.invoicePrefix || 'INV';
  const invoiceStartNo = authState?.user?.store?.settings?.invoiceStartNumber || 1;
  React.useEffect(() => {
    if (checkingPrint || draft.invoiceNumber) return;
    let active = true;
    const load = async () => {
      try {
        const res = await api.get('/invoice/last');
        if (!active) return;
        const now = new Date();
        const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        const fy = String(year).slice(-2) + String(year + 1).slice(-2);
        const last = res?.success && res?.data?.invoiceNumber;
        let next = invoiceStartNo;
        if (last) {
          const parts = last.split('-');
          const sameYear = parts.length < 3 || parts[parts.length - 2] === fy;
          next = sameYear ? Number(parts[parts.length - 1]) + 1 : 1;
        }
        setNextInvoiceNo(`${invoicePrefix}-${fy}-${next}`);
      } catch {}
    };
    load();
    const unsubscribe = navigation.addListener?.('focus', load);
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [navigation, invoicePrefix, invoiceStartNo, checkingPrint, draft.invoiceNumber]);
  const canAdjust =
    (isStockEnabled || strictStock) && hasPermission(permissions.CAN_MANAGE_STOCKS);
  const quantities = new Map();
  for (const item of items) {
    const id = stockId(item);
    if (id) quantities.set(id, (quantities.get(id) || 0) + Number(item.qty));
  }
  const serviceLine = item => isService(item) || isService(inventory.stock[stockId(item)]);
  const stockReview = items.filter(item => {
    if (serviceLine(item)) return false;
    const id = stockId(item);
    const available = inventory.stock[id]?.currentStock ?? item.currentStock;
    return (
      (item.isNewProduct &&
        (!id || available == null || item.sellingPrice === '')) ||
      (isStockEnabled &&
        available != null &&
        Number(available) < quantities.get(id))
    );
  });
  function stockNumbers(item) {
    const id = stockId(item);
    const stock = inventory.stock[id]?.currentStock ?? item.currentStock;
    const sold = quantities.get(id) ?? Number(item.qty);
    const after = Number((stock - sold).toFixed(6));
    return {stock, sold, after};
  }
  function shortage(item) {
    const id = stockId(item);
    const available = inventory.stock[id]?.currentStock ?? item.currentStock;
    if (!id || available == null) return 0;
    return Math.max(0, Number((quantities.get(id) - available).toFixed(6)));
  }
  function stockMessage(item) {
    const id = stockId(item);
    const issue = draft.stockIssues?.find(row => row?.productId === id);
    if (!issue || (issue.requested != null && Number(issue.requested) !== quantities.get(id)) ||
        (issue.shortfall != null && Number(issue.shortfall) !== shortage(item))) return null;
    return issue.message;
  }
  function stockRow(item, index) {
    const id = stockId(item);
    const record = inventory.stock[id];
    const available = record?.currentStock ?? item.currentStock;
    const short = shortage(item) > 0;
    const retry = id && record?.error && available == null;
    const label = retry ? 'Retry' : 'Adjust Stock';
    return (
      <View style={[s.row, { minHeight: 32 }]}>
        <Text
          style={[
            s.page,
            s.small,
            { fontSize: 11, color: short ? colors.error : colors.onSurfaceVariant },
          ]}
        >
          {!id
            ? 'Not in item list'
            : retry
            ? 'Stock unavailable'
            : available == null
            ? 'Checking stock…'
            : available + ' in stock' + (item.unit ? ' · ' + item.unit : '')}
        </Text>
        {!!id && (retry || canAdjust) && (
          <View>
          <Button
            compact
            style={{ borderRadius: 9 }}
            contentStyle={{ height: 30 }}
            labelStyle={s.smallButtonLabel}
            mode="contained-tonal"
            icon={retry ? 'refresh' : 'tune'}
            accessibilityLabel={label + ' for ' + item.name}
            onPress={() =>
              retry
                ? inventory.refresh(id)
                : inventory.adjust(item, shortage(item))
            }
          >
            {label}
          </Button>
          {short && <View pointerEvents="none" testID={'stock-short-' + id} style={{
            position: 'absolute', top: 0, right: 0, width: 9, height: 9,
            borderRadius: 5, backgroundColor: '#E52539', borderWidth: 1.5, borderColor: colors.surface,
          }} />}
          </View>
        )}
      </View>
    );
  }
  const [picker, setPicker] = useState('');
  const picking = picker === 'product';
  const storeId = authState?.user?.store?._id;
  const catalogue = useInvoiceCatalogue(
    'product',
    picking,
    true,
    storeId && authState.accessToken
      ? storeId + ':' + authState.accessToken
      : null,
  );
  function closePicker() {
    Keyboard.dismiss();
    setPicker('');
  }
  React.useEffect(() => {
    if (!picking) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      closePicker();
      return true;
    });
    return () => back.remove();
  }, [picking, navigation]);
  const [addressOpen, setAddressOpen] = useState(!!(original.customerAddress || original.deliveryAddress || original.customerCity || original.customerState || original.customerPostalCode));
  const [dateOpen, setDateOpen] = useState(false);
  const [manualIndexOpen, setManualIndexOpen] = useState(null);
  const [phone, setPhone] = useState(!!original.customerMobile);
  const [gst, setGst] = useState(!!original.customerGstNumber);
  const [discount, setDiscount] = useState(original.discountTotal || '');
  const [charge, setCharge] = useState(original.additionalChargesTotal || '');
  const [full, setFull] = useState(original.paymentStatus === 'paid');
  const [received, setReceived] = useState(original.amountPaid ?? 0);
  const { colors, dark } = useTheme();
  const blue = dark ? '#91c5ff' : '#1766d6';
  const line = { borderColor: colors.outlineVariant };
  const panel = { backgroundColor: dark ? colors.surfaceVariant : '#f2f7ff' };
  const patch = changes => setDraft(old => ({ ...old, ...changes }));
  const calc = calculateSale(
    items,
    draft.type === 'gst',
    { type: 'flat', value: Number(discount) },
    draft.isIgst,
    Number(charge),
  );
  const total = calc.netTotal;
  const paid = full ? total : Number(received);
  const needsCustomerFor = amountPaid => needsPaymentCustomer({
    paid: amountPaid, total, customer: draft.customer,
    name: draft.customerName, mobile: draft.customerMobile,
  });
  const missingCustomer = needsCustomerFor(paid);
  const [customerPrompt, setCustomerPrompt] = useState(false);
  const dismissCustomerPrompt = () => setCustomerPrompt(false);
  const requestCustomer = () => {
    Keyboard.dismiss();
    setCustomerPrompt(true);
  };
  const showCustomerFields = () => {
    dismissCustomerPrompt();
    setPhone(true);
    paymentScroll.current?.scrollTo?.({y: 0, animated: true});
  };
  const date = draft.invoiceDate ? new Date(draft.invoiceDate) : new Date();
  const method = draft.paymentMethod || 'cash';
  const chip = (title, onPress) => (
    <Button
      compact
      mode="outlined"
      textColor={blue}
      style={[line, { backgroundColor: colors.surface }]}
      labelStyle={s.smallButtonLabel}
      contentStyle={{ height: 30 }}
      onPress={onPress}
    >
      {title}
    </Button>
  );
  function selectCustomer(row) {
    patch({
      customer: row._id,
      customerName: row.name,
      customerMobile: row.mobile,
      customerGstNumber: row.gstNumber,
      customerAddress: row.address,
      deliveryAddress: row.deliveryAddress,
      customerState: row.state,
      customerCity: row.city,
      customerPostalCode: row.postalCode || '',
    });
    setPhone(!!row.mobile);
    setGst(!!row.gstNumber);
  }
  function saveLine(item) {
    setItems(rows =>
      editor.index === rows.length
        ? [...rows, item]
        : rows.map((r, i) => (i === editor.index ? item : r)),
    );
    setEditor(null);
  }
  async function preview(autoMode = null) {
    Keyboard.dismiss();
    if (checkingStock.current) return;
    if (missingCustomer) {
      return requestCustomer();
    }
    const manualIndex = strictStock ? items.findIndex(needsManualProduct) : -1;
    if (manualIndex >= 0) {
      setManualIndexOpen(manualIndex);
      return;
    }
    if (!items.length)
      return Alert.alert('No items', 'Please add at least one item.');
    if (
      items.some(
        i =>
          !(Number(i.qty) > 0) ||
          (i.sellingPrice !== '' && !numeric(i.sellingPrice)) ||
          Number(i.sellingPrice) < Number(i.discountPrice || 0),
      )
    )
      return Alert.alert(
        'Check items',
        'Add an item and check each quantity, price and discount.',
      );
    if (draft.customerMobile && !/^\d{10}$/.test(draft.customerMobile))
      return Alert.alert('Enter a 10-digit phone number');
    if (
      draft.customerGstNumber &&
      !/^[A-Z0-9]{15}$/.test(draft.customerGstNumber)
    )
      return Alert.alert('Enter a 15-character GSTIN');
    if (
      !Number.isFinite(total) ||
      Number(discount) > calc.subtotal ||
      !Number.isFinite(paid) ||
      paid > total
    )
      return Alert.alert(
        'Check amounts',
        'Check the discount and amount received against the total.',
      );
    const next = {
      ...draft,
      items: calc.computedItems.map(i => ({
        ...i,
        ...(serviceLine(i) && {type: 'service'}),
        quantity: i.qty,
        sellingPrice: i.price,
      })),
      grandTotal: total,
      subTotal: calc.subtotal,
      gstTotal: calc.totalTax,
      roundOff: calc.roundOff,
      discountTotal: Number(discount),
      additionalChargesTotal: Number(charge),
      additionalCharges: Number(charge)
        ? [{ name: 'Additional charge', amount: Number(charge) }]
        : [],
      paymentMethod: method,
      amountPaid: paid,
      amountDue: total - paid,
      paymentStatus: paid === total ? 'paid' : paid ? 'partial' : 'unpaid',
    };
    const proceed = () => navigation.push('NewSale', {
      mode: 'create',
      ...(autoMode && {autoPrintMode: autoMode}),
      draftChannel: 'draftItems:' + route.key,
      reviewedDraft: {
        ...next,
        billingSource: original.manual ? draft.billingSource : key === 'imageDraft' ? 'image' : 'voice',
        allowNegativeStock: !strictStock,
      },
    });
    if (strictStock) {
      checkingStock.current = true;
      setBusyStock(true);
      try {
        const checked = await checkSaleStock(items, api);
        if (!navigation.isFocused()) return;
        if (checked.shortItems.length) {
          setStockPrompt({shortItems:checked.shortItems, strict:true});
          return;
        }
        next.items = next.items.map((row,index) => ({...row,...checked.fields[index]}));
        proceed();
        return true;
      } catch (error) {
        Alert.alert('Check stock',error.message);
        return;
      } finally {
        checkingStock.current = false;
        setBusyStock(false);
      }
    }
    if (autoMode) {
      proceed();
      return true;
    }
    const shortItems = [...new Map(
      stockReview.filter(item => shortage(item) > 0).map(item => [stockId(item), item]),
    ).values()];
    if (!shortItems.length) {
      proceed();
      return true;
    }
    setStockPrompt({shortItems, proceed});
  }
  const initialPrint = React.useRef({preview, user:authState?.user});
  React.useEffect(() => {
    if (!checkingPrint) return;
    let active = true;
    const initial = initialPrint.current;
    let leftDraft = false;
    const blur = navigation.addListener('blur', () => { leftDraft = true; active = false; });
    const unsubscribe = navigation.addListener('focus', () => {
      if (!leftDraft) return;
      setCheckingPrint(false);
    });
    voicePrintMode(AsyncStorage, initial.user).then(async mode => {
      if (!active) return;
      if (!mode || !navigation.isFocused() || !(await initial.preview(mode))) { if (active) setCheckingPrint(false); }
    });
    return () => { active = false; blur(); unsubscribe(); };
  }, [checkingPrint, navigation]);
  const [stockPrompt, setStockPrompt] = useState(null);
  const dismissStock = () => setStockPrompt(null);
  const [language, setLanguage] = useState('English');
  const [editor, setEditor] = useState(null);
  const t = word => translations[language]?.[word] || word;
  const muted = { color: dark ? '#c5cbd5' : '#646d7c' };
  const accent = { color: blue };
  const blueTint = { backgroundColor: dark ? '#17355c' : '#e7f1ff' };
  const canvas = { backgroundColor: dark ? colors.background : '#f4f7fc' };
  const card = [
    s.card,
    {
      backgroundColor: colors.surface,
      borderColor: dark ? colors.outlineVariant : '#e3eaf4',
    },
  ];
  const heading = (icon, label) => (
    <View style={s.heading}>
      <View style={[s.symbol, blueTint]}>
        <Icon name={icon} color={blue} size={15} />
      </View>
      <Text style={s.title}>{label}</Text>
    </View>
  );
  const surface = { backgroundColor: colors.surface };
  const dateLabel = [date.getDate(), date.getMonth() + 1, date.getFullYear()]
    .map(v => String(v).padStart(2, '0'))
    .join('/');
  const amount = (value, editable = false, balance = false) => (
    <View style={[s.amount, editable && [s.received, line, panel]]}>
      <Text style={muted}>₹</Text>
      {editable ? (
        <Input
          onFocus={payScroll.focus}
          onBlur={payScroll.blur}
          accessibilityLabel={t('Received')}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={[s.value, muted]}
          value={String(value)}
          onChangeText={v => {
            if (numeric(v)) {
              if (needsCustomerFor(Number(v))) return requestCustomer();
              setFull(false);
              setReceived(v);
            }
          }}
        />
      ) : (
        <Text style={[s.value, balance && accent]}>
          {Number(value.toFixed(2))}
        </Text>
      )}
    </View>
  );
  if (checkingPrint) return <SafeAreaView style={[s.page, surface, {justifyContent:'center',alignItems:'center'}]}>
    <Text>Preparing invoice…</Text>
  </SafeAreaView>;
  return (
    <SafeAreaView style={[s.page, surface]}>
      <KeyboardAvoidingView
        style={s.page}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[s.row, s.header, line]}>
          <IconButton
            icon="arrow-left"
            accessibilityLabel="Back"
            onPress={() => (picking ? closePicker() : navigation.goBack())}
            style={{ margin: 0 }}
          />
          <View style={s.page}>
            <Text style={s.screenTitle}>{t('New Sale')}</Text>
          </View>
          <Pressable
            style={[s.pill, blueTint]}
            accessibilityLabel={t('Change language')}
            onPress={() =>
              Alert.alert(
                t('Change language'),
                null,
                ['English', 'हिन्दी', 'বাংলা'].map(l => ({
                  text: l,
                  onPress: () => setLanguage(l),
                })),
                { cancelable: true },
              )
            }
          >
            <Icon name="translate" color={blue} size={16} />
            <Text style={[s.small, accent]}>{language}</Text>
            <Icon name="chevron-down" size={14} color={blue} />
          </Pressable>
        </View>
        {picking ? (
          <InlineItemPicker
            catalogue={catalogue}
            voiceItems={items}
            cartItems={items}
            setCartItems={setItems}
            hideReviewBar
            onEditItem={item => {
              Keyboard.dismiss();
              const index = items.findIndex(row => sameItem(row, item));
              setEditor({ index: index < 0 ? items.length : index, item });
            }}
          />
        ) : (
          <ScrollView
            style={canvas}
            ref={paymentScroll}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            onLayout={payScroll.reveal}
            onContentSizeChange={payScroll.reveal}
            onScroll={event => { paymentOffset.current = event.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
            contentContainerStyle={{ padding: 10, gap: 10, paddingBottom: 16 + payScroll.padding }}
          >
            <View style={[s.row, { paddingHorizontal: 6, minHeight: 30 }]}>
              <View style={[s.heading, s.page]}>
                <Icon name="lock-outline" size={15} color={blue} />
                <Text style={[s.bold, accent]} numberOfLines={1} adjustsFontSizeToFit>
                  {draft.invoiceNumber || nextInvoiceNo || 'Auto'}
                </Text>
              </View>
              <Pressable
                onPress={() => setDateOpen(true)}
                style={s.heading}
                hitSlop={8}
              >
                <Icon name="calendar-month-outline" color={blue} size={16} />
                <Text style={[s.small, muted]}>{dateLabel}</Text>
              </Pressable>
            </View>

            <View style={card}>
              <PartyFields {...{draft, patch, t, phone, setPhone, gst, setGst, addressOpen, setAddressOpen}}
                onSelectCustomer={selectCustomer} />
            </View>
            <DraftCapture items={items} setItems={setItems}
              editDraft={{
                ...draft, invoiceNumber: draft.invoiceNumber || nextInvoiceNo,
                items: calc.computedItems, subTotal: calc.subtotal, gstTotal: calc.totalTax,
                discountTotal: Number(discount), additionalChargesTotal: Number(charge),
                additionalCharges: Number(charge) ? [{name:'Additional charge', amount:Number(charge)}] : [],
                roundOff: calc.roundOff, grandTotal: total, amountPaid: paid,
                amountDue: total - paid, paymentMethod: method,
                paymentStatus: paid === total ? 'paid' : paid ? 'partial' : 'unpaid',
              }}
              onVoiceEdit={capture => {
                setDraft(old => ({...old, ...capture, billingSource: old.billingSource || 'voice'}));
                if (capture.customerMobile) setPhone(true);
                if (capture.customerGstNumber) setGst(true);
                if (capture.customerAddress || capture.deliveryAddress) setAddressOpen(true);
                if (capture.discountTotal != null) setDiscount(capture.discountTotal || '');
                if (capture.additionalChargesTotal != null) setCharge(capture.additionalChargesTotal || '');
                if (capture.amountPaid != null) {
                  setFull(capture.paymentStatus === 'paid');
                  setReceived(capture.amountPaid);
                }
              }}
              onApply={capture => {
              setDraft(old => ({
                ...old,
                billingSource: old.billingSource || (capture.fromImage ? 'image' : 'voice'),
                stockIssues: [...(capture.stockIssues || []), ...(old.stockIssues || [])],
              }));
            }} />
            <View style={card}>
              <View style={s.sectionRow}>
                {heading(
                  'package-variant-closed',
                  t('Items') + ' · ' + items.length,
                )}
                <View style={s.right}>
                  <Button
                    compact
                    mode="contained"
                    buttonColor="#1a73e8"
                    textColor="white"
                    contentStyle={{ height: 32 }}
                    labelStyle={s.smallButtonLabel}
                    style={{ borderRadius: 9 }}
                    onPress={() => {
                      Keyboard.dismiss();
                      setPicker('product');
                    }}
                  >
                    + {t('Add item')}
                  </Button>
                </View>
              </View>
              {canAdjust && items.some(item => !serviceLine(item)) && (
                <Text style={[muted, s.small, { fontSize: 11 }]}>
                  Stock adjustments save immediately, even if you discard the
                  sale.
                </Text>
              )}
              <View>
                {items.map((item, i) => (
                  <View key={i} style={[s.item, line]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Edit') + ' ' + item.name}
                      onPress={() => setEditor({ index: i, item })}
                      style={s.row}
                    >
                      <View style={s.page}>
                        <View
                          style={[
                            s.row,
                            { justifyContent: 'flex-start', flexWrap: 'wrap' },
                          ]}
                        >
                          <View style={s.productName}>
                            <Text style={[s.bold, {flexShrink:1}, (stockReview.includes(item) || !stockId(item)) && { color: colors.error }]}>{item.name}{serviceLine(item) ? ' · Service' : ''}</Text>
                            {(item.isNewProduct || needsManualProduct(item)) && (
                              <NewProductAction {...{navigation, item, setItems}} index={i} onChange={inventory.refresh} />
                            )}
                          </View>
                          {item.isNewProduct && (
                            <View style={[s.badge, blueTint]}>
                              <Text style={s.small}>
                                <Text style={accent}>● </Text>
                                {t('New item')}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={[muted, s.detail]}>
                          {item.qty} ×{' '}
                          {item.sellingPrice === ''
                            ? 'Enter price'
                            : money(item.sellingPrice)}
                          {item.discountPrice
                            ? ' − ' + money(item.discountPrice) + '/unit'
                            : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={s.bold}>
                          {money(calc.computedItems[i].total)}
                        </Text>
                        <Text style={[muted, s.detail]}>
                          {t('Tax')} (
                          {draft.type === 'gst' ? item.gstRate || 0 : 0}%)
                        </Text>
                      </View>
                      <Icon name="pencil-outline" size={15} color={blue} />
                    </Pressable>
                    {!serviceLine(item) && <SaleLineBatch item={item} index={i} setItems={setItems} revision={inventory.revisions[stockId(item)]} />}
                    <View style={s.row}>
                      <View style={s.page}>{(isStockEnabled || strictStock) && !serviceLine(item) && stockRow(item, i)}</View>
                      <IconButton icon="delete-outline" iconColor={colors.error}
                        size={17}
                        style={{ margin: 0, width: 30, height: 30 }}
                        hitSlop={8}
                        accessibilityLabel={'Delete ' + item.name}
                        onPress={() => setItems(rows => rows.filter((_, index) => index !== i))} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
            <View style={card}>
              <View style={s.sectionRow}>
                {heading('wallet-outline', t('Payment'))}
                <PaymentMenu value={method} t={t} onChange={paymentMethod =>
                  patch({paymentMethod, ...(paymentMethod === 'cash' && {paymentNote:''})})} />
              </View>

              {!!draft.sourceProforma && <>
                <Field label="Remarks" value={draft.remarks} onChangeText={remarks => patch({remarks})} />
                {method !== 'cash' && <Field label="Payment reference (optional)" value={draft.paymentNote}
                  onChangeText={paymentNote => patch({paymentNote})} />}
              </>}
              {(discount === '' || charge === '') && (
                <View style={[s.right, { justifyContent: 'flex-start' }]}>
                  {discount === '' &&
                    chip('+ ' + t('Extra Discount'), () => setDiscount('0'))}
                  {charge === '' &&
                    chip('+ ' + t('Additional charge'), () => setCharge('0'))}
                </View>
              )}
              {discount !== '' && (
                <Field
                  decimal
                  onFocus={payScroll.focus}
                  onBlur={payScroll.blur}
                  selectTextOnFocus
                  label={t('Extra Discount') + ' ₹'}
                  value={discount}
                  onChangeText={v => setDiscount(v || 0)}
                  right={
                    <TextInput.Icon
                      icon="close"
                      onPress={() => setDiscount('')}
                    />
                  }
                />
              )}
              {charge !== '' && (
                <Field
                  decimal
                  onFocus={payScroll.focus}
                  onBlur={payScroll.blur}
                  selectTextOnFocus
                  label={t('Additional charge') + ' ₹'}
                  value={charge}
                  onChangeText={v => setCharge(v || 0)}
                  right={
                    <TextInput.Icon
                      icon="close"
                      onPress={() => setCharge('')}
                    />
                  }
                />
              )}
              <SaleBreakdown calc={calc} t={t} />
              <View style={s.row}>
                <Pressable
                  style={s.row}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: full }}
                  hitSlop={8}
                  onPress={() => {
                    setFull(!full);
                    setReceived(0);
                  }}
                >
                  <Icon
                    name={full ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    color={full ? blue : muted.color}
                    size={18}
                  />
                  <Text style={[s.bold, muted]}>{t('Received')}</Text>
                </Pressable>
                {amount(full ? total : received, true)}
              </View>
              {missingCustomer && (
                <Text accessibilityLiveRegion="polite" style={[s.small, {color: colors.error}]}>
                  {paymentCustomerMessage}
                </Text>
              )}
              <View
                style={[s.row, blueTint, { borderRadius: 9, padding: 8 }]}
              >
                <Text style={[s.bold, accent]}>{t('Balance due')}</Text>
                {amount(total - paid, false, true)}
              </View>
            </View>
            {original.fromImage && !!original.extractedText && (
              <Button
                textColor={blue}
                onPress={() =>
                  Alert.alert('Original input', original.extractedText)
                }
              >
                View original text
              </Button>
            )}
          </ScrollView>
        )}
        <View style={[s.row, line, s.footer]}>
          <View style={s.page}>
            <Text style={[s.small, muted]}>{t('Total amount')}</Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[s.screenTitle, accent]}
            >
              {money(total)}
            </Text>
          </View>
          <Button
            mode="contained"
            icon={picking ? 'check' : 'arrow-right'}
            buttonColor="#1a73e8"
            textColor="white"
            style={[s.action, s.shadow]}
            labelStyle={s.actionLabel}
            contentStyle={{ height: 42, flexDirection: 'row-reverse' }}
            loading={busyStock} disabled={busyStock}
            onPress={picking ? closePicker : () => { preview(); }}
          >
            {t(picking ? 'Done' : 'Preview')}
          </Button>
        </View>
      </KeyboardAvoidingView>
      {customerPrompt && (
        <Modal transparent visible statusBarTranslucent onRequestClose={dismissCustomerPrompt}>
          <CustomAlert
            inline visible type="info" icon="account-plus-outline"
            title="Customer required"
            message={paymentCustomerMessage}
            onDismiss={dismissCustomerPrompt}
            actions={[
              {label: 'Cancel', mode: 'outlined', color: colors.onSurface, onPress: dismissCustomerPrompt},
              {label: 'Add customer', mode: 'contained', color: blue, onPress: showCustomerFields},
            ]}
          />
        </Modal>
      )}
      {manualIndexOpen != null && items[manualIndexOpen] && (
        <Modal transparent visible statusBarTranslucent onRequestClose={() => setManualIndexOpen(null)}>
          <CustomAlert inline visible stacked type="info" icon="package-variant-plus"
            title="Add product manually"
            message={hasPermission(permissions.CAN_MANAGE_PRODUCTS)
              ? 'Complete the product details and confirm the batch before billing.'
              : 'Ask someone with permission to add products to complete this item.'}
            onDismiss={() => setManualIndexOpen(null)}
            actions={[
              ...(hasPermission(permissions.CAN_MANAGE_PRODUCTS) ? [{
                label:'Add New Item', mode:'contained', color:'#1a73e8',
                onPress:() => {
                  setManualIndexOpen(null);
                  addDraftProduct(navigation, items[manualIndexOpen], manualIndexOpen, setItems);
                },
              }] : []),
              {label:'Cancel', mode:'outlined', color:colors.onSurface, onPress:() => setManualIndexOpen(null)},
            ]}>
            <View style={[blueTint, {borderRadius:12, padding:12, gap:4}]}>
              <Text style={s.bold}>{items[manualIndexOpen].name}</Text>
              <Text style={accent}>{items[manualIndexOpen].qty} {items[manualIndexOpen].unit}</Text>
            </View>
          </CustomAlert>
        </Modal>
      )}
      {stockPrompt && (
        <Modal transparent visible onRequestClose={dismissStock} statusBarTranslucent>
          <CustomAlert
            inline visible stacked type="warning"
            title="Insufficient stock"
            message={stockPrompt.strict ? 'Adjust stock or reduce the quantity before billing.' : 'Continuing will leave the following items with negative stock.'}
            onDismiss={dismissStock}
            actions={[
              ...(canAdjust ? [{
                label: 'Adjust Stock', mode: 'contained', color: '#1a73e8',
                onPress: () => {
                  const first = stockPrompt.shortItems[0];
                  dismissStock();
                  inventory.adjust(first, stockPrompt.strict ? first.sold - first.stock : shortage(first));
                },
              }] : []),
              ...(stockPrompt.strict ? [] : [{
                label: 'Continue anyways', mode: 'outlined', color: blue,
                onPress: () => { dismissStock(); stockPrompt.proceed(); },
              }]),
              {label: 'Cancel', mode: 'outlined', color: colors.onSurface, onPress: dismissStock},
            ]}
          >
            <ScrollView style={{maxHeight: 176, marginTop: 14}} contentContainerStyle={{gap: 8}}>
              {stockPrompt.shortItems.map(item => {
                const {stock, sold, after} = stockPrompt.strict ? {...item,after:item.stock-item.sold} : stockNumbers(item);
                const message = stockMessage(item);
                return (
                  <View key={stockId(item) + (item.batchNo || '')} style={[canvas, {borderRadius: 14, padding: 12, gap: 8}]}>
                    <Text style={{fontWeight:'700', color:colors.onSurface}}>{item.name}{stockPrompt.strict && item.batchNo ? ' · ' + item.batchNo : ''}</Text>
                    <View style={{flexDirection:'row'}}>
                      {[['In stock', stock], ['In sale', sold], ['After sale', after]].map(([label, value]) => (
                        <View key={label} style={{flex:1, gap:3}}>
                          <Text style={[muted, {fontSize:12}]}>{label}</Text>
                          <Text style={{fontWeight:'700', color:label === 'After sale' ? colors.error : colors.onSurface}}>{value}</Text>
                        </View>
                      ))}
                    </View>
                    {!!message && <Text style={[muted, {fontSize:13}]}>{message}</Text>}
                  </View>
                );
              })}
            </ScrollView>
          </CustomAlert>
        </Modal>
      )}
      {canAdjust && inventory.selection && (
        <DraftStockSheets
          select={inventory.select}
          selection={inventory.selection}
          refresh={inventory.refresh}
        />
      )}
      {dateOpen && (
        <DateTimePicker
          value={date}
          mode="date"
          onChange={(_, d) => {
            setDateOpen(false);
            if (d) patch({ invoiceDate: d.toISOString() });
          }}
        />
      )}
      {!!editor && (
        <BillLineSheet
          item={editor.item}
          gst={draft.type === 'gst'}
          onClose={() => setEditor(null)}
          onSave={saveLine}
          t={t}
          onRemove={() => {
            setItems(items.filter((_, i) => i !== editor.index));
            setEditor(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  productName: {flexDirection:'row', alignItems:'center', gap:6, maxWidth:'100%'},
  addProduct: {width:23, height:23, borderRadius:12, backgroundColor:'#1a73e8',
    alignItems:'center', justifyContent:'center'},
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  header: {
    paddingVertical: 4,
    paddingRight: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  screenTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
  card: { padding: 12, borderRadius: 16, borderWidth: 1, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  symbol: {
    height: 26,
    width: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '700' },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    gap: 12,
  },
  page: { flex: 1 },
  bold: { fontWeight: '700', fontSize: 13 },
  small: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  purchasePrices: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  purchaseRate: { fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
  mrpTag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, maxWidth: '100%' },
  mrpCaption: { fontSize: 10, fontWeight: '600', letterSpacing: 0.4 },
  mrpValue: { fontSize: 12, fontWeight: '600', flexShrink: 1, fontVariant: ['tabular-nums'] },
  detail: { fontSize: 11, marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  right: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 7,
    flexWrap: 'wrap',
  },
  pad: { paddingHorizontal: 18, paddingVertical: 15, gap: 10 },
  box: { borderWidth: 1, borderRadius: 9, overflow: 'hidden' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 9,
    minHeight: 32,
  },
  badge: { borderRadius: 14, paddingHorizontal: 8, paddingVertical: 2 },
  item: {
    paddingHorizontal: 4,
    paddingVertical: 6,
    minHeight: 44,
    borderBottomWidth: 1,
    justifyContent: 'center',
  },
  received: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    minHeight: 34,
  },
  amount: {
    width: '38%',
    flexDirection: 'row',
    alignItems: 'center',

    minHeight: 25,
  },
  value: {
    flex: 1,
    textAlign: 'right',
    fontWeight: '700',
    fontSize: 14,
    padding: 0,
  },
  action: { flex: 1.3, borderRadius: 12 },
  actionLabel: { fontSize: 14, fontWeight: '700' },
  shadow: {
    shadowColor: '#1766d6',
    shadowRadius: 10,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  smallButtonLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    marginVertical: 0,
    marginHorizontal: 10,
  },
});
const translations = {
  हिन्दी: {
    Customer: 'ग्राहक',
    Items: 'वस्तुएँ',
    Payment: 'भुगतान',
    Preview: 'पूर्वावलोकन',
    'New Sale': 'नई बिक्री',
    'Change language': 'भाषा बदलें',
    'Customer Name': 'ग्राहक का नाम',
    Phone: 'फ़ोन',
    'New item': 'नई वस्तु',
    Tax: 'कर',
    Qty: 'मात्रा',
    Price: 'मूल्य',
    'Add item': 'वस्तु जोड़ें',
    Discount: 'छूट',
    'Extra Discount': 'अतिरिक्त छूट',
    'Additional charge': 'अतिरिक्त शुल्क',
    'Amount payable': 'देय राशि',
    'Round off': 'पूर्णांकन',
    'Total amount': 'कुल राशि',
    Received: 'प्राप्त',
    'Balance due': 'बकाया',
    'Payment type': 'भुगतान का तरीका',
    Cash: 'नकद',
    Card: 'कार्ड',
    Cheque: 'चेक',
    'Bank transfer': 'बैंक ट्रांसफर',
    Edit: 'बदलें',
    Done: 'हो गया',
    Save: 'सहेजें',
  },
  বাংলা: {
    Customer: 'ক্রেতা',
    Items: 'পণ্য',
    Payment: 'পেমেন্ট',
    Preview: 'প্রিভিউ',
    'New Sale': 'নতুন বিক্রি',
    'Change language': 'ভাষা বদলান',
    'Customer Name': 'ক্রেতার নাম',
    Phone: 'ফোন',
    'New item': 'নতুন পণ্য',
    Tax: 'কর',
    Qty: 'পরিমাণ',
    Price: 'দাম',
    'Add item': 'পণ্য যোগ করুন',
    Discount: 'ছাড়',
    'Extra Discount': 'অতিরিক্ত ছাড়',
    'Additional charge': 'অতিরিক্ত খরচ',
    'Amount payable': 'প্রদেয় টাকা',
    'Round off': 'রাউন্ড অফ',
    'Total amount': 'মোট টাকা',
    Received: 'প্রাপ্ত',
    'Balance due': 'বাকি',
    'Payment type': 'পেমেন্ট পদ্ধতি',
    Cash: 'নগদ',
    Card: 'কার্ড',
    Cheque: 'চেক',
    'Bank transfer': 'ব্যাঙ্ক ট্রান্সফার',
    Edit: 'সম্পাদনা',
    Done: 'সমাপ্ত',
    Save: 'সংরক্ষণ',
  },
};