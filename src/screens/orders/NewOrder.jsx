import { isService } from '../../utils/itemType';
import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchInput } from '../../components/VoiceSearch';
import { View, FlatList, StyleSheet, TouchableOpacity, Pressable, Dimensions, Keyboard, KeyboardAvoidingView } from 'react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, TextInput, Button, IconButton, Icon, Portal, Surface, TouchableRipple, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { useNavigation } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import api from '../../utils/api';
import { useAuth, permissions } from '../../context/AuthContext';
import PurchaseRateInfo from '../../components/PurchaseRateInfo';
import { useRefreshStoreSettings } from '../../hooks/useRefreshStoreSettings';
import { useInvoiceCatalogue } from '../../hooks/useInvoiceCatalogue';

const todayStr = () => new Date().toISOString().slice(0, 10);
const { height: screenHeight } = Dimensions.get('window');

const NewOrder = ({quotation}) => {
  const quote=quotation?.quote;
  const documentName=quotation?.proforma ? 'Proforma' : quotation ? 'Quotation' : 'Order';
  useRefreshStoreSettings();
  const theme = useTheme();
  const navigation = useNavigation();

  const { authState, hasPermission, isStockEnabled } = useAuth();
  const cacheKey =
    authState.accessToken && authState.user?.store?._id
      ? `${authState.user.store._id}:${authState.accessToken}`
      : null;
  const customerCat = useInvoiceCatalogue('customer', !quotation);
  const productCat = useInvoiceCatalogue('product', true, false, cacheKey);
  const customers = quotation?.customers.rows ?? customerCat.records;
  const products = productCat.records;

  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState(todayStr());
  const [deliveryDate, setDeliveryDate] = useState('');

  const [customer, setCustomer] = useState(quote ? {
    _id:quote.customer?._id || quote.customer, name:quote.customerName,mobile:quote.customerMobile,
    address:quote.customerAddress, deliveryAddress:quote.deliveryAddress, gstNumber:quote.customerGstNumber,
  } : null);
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerField, setCustomerField] = useState('mobile');
  const fieldsRef = useRef(null);
  const overlayRef = useRef(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });

  const [productQuery, setProductQuery] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(!!quotation?.proforma);
  const [editingItem, setEditingItem] = useState(null);
  const [createdProducts, setCreatedProducts] = useState([]);
  const [items, setItems] = useState(()=>quote?.items.map(i=>({...i,product:i.product?._id||i.product,sellingPrice:String(i.sellingPrice)}))||[]);
  const [saving, setSaving] = useState(false);

  const isQuotation = Boolean(quotation);
  // Next order number = highest existing ORD-<n> plus one
  useEffect(() => {
    if (isQuotation) return;
    let active = true;
    (async () => {
      try {
        const res = await api.get('/order', {
          params: { limit: 1000, sort: '-createdAt' },
        });
        const docs = res?.data?.docs || [];
        const max = docs.reduce((m, o) => {
          const n = parseInt(String(o.orderNumber || '').replace(/\D/g, ''), 10);
          return Number.isFinite(n) && n > m ? n : m;
        }, 0);
        if (active) setOrderNumber(`ORD-${max + 1}`);
      } catch (e) {
        // leave it empty so it can be typed in by hand
      }
    })();
    return () => {
      active = false;
    };
  }, [isQuotation]);

  const openCustomerDropdown = field => {
    setCustomerField(field);
    setCustomerOpen(true);
  };
  const positionDropdown = () => {
    overlayRef.current?.measureInWindow((left, top) => {
      fieldsRef.current?.measureInWindow((x, y, width, height) => {
        setDropdownPos({ top: y + height - top, left: x - left, width });
      });
    });
  };

  const customerMatches = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      c =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.mobile || '').includes(q),
    );
  }, [customerQuery, customers]);

  const productMatches = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const catalogue = [
      ...createdProducts,
      ...products.filter(p => !createdProducts.some(c => c._id === p._id)),
    ];
    if (quotation?.proforma && quote?.items) {
      // Keep original lines visible even if the product is no longer listed.
      const original = new Map(quote.items.map(i => [i.product?._id || i.product, i]));
      const available = new Set(catalogue.map(p => p._id));
      for (const [id, item] of original) {
        if (!available.has(id)) catalogue.push({...item, _id:id});
      }
      catalogue.sort((a,b) => Number(original.has(b._id)) - Number(original.has(a._id)));
    }
    if (!q) return catalogue;
    return catalogue.filter(p =>
      [p.name, p.sku, p.hsnCode, p.hsn].some(value =>
        String(value || '').toLowerCase().includes(q),
      ),
    );
  }, [productQuery, products, createdProducts, quotation?.proforma, quote]);

  const addProduct = p => {
    setItems(prev => {
      const existing = prev.find(i => i.product === p._id);
      if (existing) {
        return prev.map(i =>
          i.product === p._id ? { ...i, quantity: Number(i.quantity) + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          product: p._id,
          ...(isService(p) && {type: 'service'}),
          name: p.name,
          unit: p.unit,
          ...(quotation ? { hsn:p.hsn, gstRate:p.gstRate, isTaxInclusive:p.isTaxInclusive } : {}),
          productPrice: p.sellingPrice,
          sellingPrice: String(p.sellingPrice ?? ''),
          quantity: 1,
        },
      ];
    });
  };

  const updateItem = (id, patch) =>
    setItems(prev => prev.map(i => (i.product === id ? { ...i, ...patch } : i)));
  const removeItem = id => setItems(prev => prev.filter(i => i.product !== id));

  const lineTotal = i => quotation ? quotation.lineAmount(i) || 0 : (parseFloat(i.sellingPrice) || 0) * i.quantity;
  const grandTotal = items.reduce((s, i) => s + lineTotal(i), 0);

  const handleSave = async () => {
    if (quotation) return quotation.save(customer,items);
    if (!customer) {
      Toast.show({ type: 'error', text1: 'Select a customer' });
      return;
    }
    if (!orderNumber.trim()) {
      Toast.show({ type: 'error', text1: 'Order number is required' });
      return;
    }
    if (!items.length) {
      Toast.show({ type: 'error', text1: 'Add at least one item' });
      return;
    }
    setSaving(true);
    try {
      await api.post('/order', {
        customer: customer._id,
        deliveryAddress: customer.deliveryAddress || '',
        orderNumber: orderNumber.trim(),
        orderDate,
        deliveryDate: deliveryDate || null,
        items: items.map(i => ({
          product: i.product,
          sellingPrice: parseFloat(i.sellingPrice) || 0,
          quantity: i.quantity,
        })),
      });
      Toast.show({ type: 'success', text1: 'Order saved' });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: e?.message || 'Failed to save order' });
    } finally {
      setSaving(false);
    }
  };

  const inputProps = {
    mode: 'outlined',
    dense: true,
    style: styles.input,
    outlineStyle: { borderRadius: 12 },
  };

  const clearCustomer = () => {
    setCustomer(null);
    setCustomerQuery('');
  };
  const selectCustomer = c => {
    Keyboard.dismiss();
    setCustomer(c);
    setCustomerQuery('');
    setCustomerOpen(false);
  };
  const changeCustomer = (text, field) => {
    setCustomer(null);
    setCustomerField(field);
    setCustomerQuery(text);
    setCustomerOpen(true);
  };

  const header = (
    <View>
      <View style={styles.fields}>
        {quotation?.proforma && <Button compact icon="account-plus-outline"
          style={{alignSelf:'flex-end'}} onPress={() => {
            setCustomerOpen(false);
            navigation.push('AddParty', {onCustomerCreated:selectCustomer});
          }}>Add Customer</Button>}
        <TourTarget hint="Look up the customer by name or mobile number." targetRef={fieldsRef}>
          <VoiceSearchInput
            searchBar
            mode="outlined"
            label="Customer Mobile"
            placeholder="Customer mobile"
            keyboardType="phone-pad"
            maxLength={10}
            theme={{ roundness: 12 }}
            style={styles.customerInput}
            left={<TextInput.Icon icon="phone" />}
            right={customer || customerQuery ? <TextInput.Icon icon="close" onPress={clearCustomer} /> : null}
            value={customer?.mobile || (customerField === 'mobile' ? customerQuery : '')}
            onFocus={() => openCustomerDropdown('mobile')}
            onChangeText={text => changeCustomer(text, 'mobile')}
          />
          <VoiceSearchInput
            searchBar
            mode="outlined"
            label="Customer Name"
            placeholder="Customer name"
            maxLength={30}
            theme={{ roundness: 12 }}
            style={styles.customerInput}
            left={<TextInput.Icon icon="account" />}
            right={customer || customerQuery ? <TextInput.Icon icon="close" onPress={clearCustomer} /> : null}
            value={customer?.name || (customerField === 'name' ? customerQuery : '')}
            onFocus={() => openCustomerDropdown('name')}
            onChangeText={text => changeCustomer(text, 'name')}
          />
        </TourTarget>

        {quotation?.proforma && detailsOpen && quotation.details}
        <TourTarget hint="Search for an item by name, SKU or HSN to add it to this order.">
        <VoiceSearchInput
          searchBar
          {...inputProps}
          placeholder="Search items by name, SKU or HSN"
          value={productQuery}
          onChangeText={setProductQuery}
          left={<TextInput.Icon icon="magnify" />}
          right={productQuery ? <TextInput.Icon icon="close" onPress={() => setProductQuery('')} /> : null}
        />
        </TourTarget>
        {!!quotation?.customers.error && <Button icon="refresh" onPress={quotation.customers.retry}>Retry loading customers</Button>}
        {hasPermission(permissions.CAN_MANAGE_PRODUCTS) && (
          <Button
            mode="contained"
            icon="plus-circle-outline"
            style={styles.createButton}
            onPress={() =>
              navigation.push('AddItem', {
                name: productQuery,
                onItemCreated: product => {
                  setCreatedProducts(previous => [product, ...previous.filter(p => p._id !== product._id)]);
                  if(quotation)setProductQuery('');
                  addProduct(product);
                },
              })
            }
          >
            Create Item
          </Button>
        )}
        {detailsOpen && !quotation?.proforma && (quotation ? quotation.details : (
          <View style={styles.details}>
            <TextInput {...inputProps} label="Order Number *" value={orderNumber} onChangeText={setOrderNumber} />
            <TourTarget hint="Enter the order and delivery dates in year-month-day format." style={styles.dates}>
              <TextInput
                {...inputProps}
                style={styles.dateInput}
                label="Order Date *"
                value={orderDate}
                onChangeText={setOrderDate}
                placeholder="YYYY-MM-DD"
              />
              <TextInput
                {...inputProps}
                style={styles.dateInput}
                label="Delivery Date"
                value={deliveryDate}
                onChangeText={setDeliveryDate}
                placeholder="YYYY-MM-DD"
              />
            </TourTarget>
          </View>
        ))}
      </View>
      <View style={styles.listHeading}>
        <Text variant="labelLarge">Items</Text>
        <TourTarget as={TouchableOpacity} hint="Open order details to change the number and dates." onPress={() => setDetailsOpen(value => !value)} accessibilityRole="button">
          <Text style={{ color: theme.colors.primary }}>{documentName} details {detailsOpen ? '⌃' : '⌄'}</Text>
        </TourTarget>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Navbar
        title={(quote?'Edit ':'New ')+documentName}
        rightComponent={
          <TouchableOpacity onPress={() => setDetailsOpen(value => !value)} style={styles.orderNumber}>
            <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{documentName} Number</Text>
            <Text variant="labelMedium">{(quotation ? quotation.number : orderNumber) || 'Enter number'}</Text>
          </TouchableOpacity>
        }
      />
      <KeyboardAvoidingView enabled={isQuotation} style={styles.container} behavior="padding">
      <FlatList
        data={productMatches}
        keyExtractor={product => String(product._id)}
        extraData={[items, editingItem]}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
        renderItem={({ item: product }) => {
          const selected = items.find(i => i.product === product._id);
          const quantity = selected?.quantity || 0;
          const stock = product.currentStock;
          const lowStock = Number(stock) <= 5;
          const price = Number(selected?.sellingPrice ?? product.sellingPrice ?? 0);
          return (
            <View style={{ borderBottomWidth: 1, borderColor: theme.colors.outlineVariant }}>
              <View style={styles.productRow}>
                <TouchableOpacity
                  style={styles.productInfo}
                  accessibilityLabel={selected ? 'Edit price for ' + product.name : 'Add ' + product.name}
                  onPress={() => {
                    if (!selected) addProduct(product);
                    setEditingItem(editingItem === product._id ? null : product._id);
                  }}
                >
                  <Text numberOfLines={2} style={styles.productName}>{product.name}{isService(product) ? ' · Service' : ''}</Text>
                  <Text style={[styles.price, { color: theme.colors.primary }]}>
                    ₹{price.toFixed(2)}
                    <Text style={[styles.unit, { color: theme.colors.onSurfaceVariant }]}> per {product.unit || 'Piece'}</Text>
                  </Text>
                  {quotation?.proforma && selected && <Text variant="bodySmall" style={{color:theme.colors.onSurfaceVariant}}>
                    Product price ₹{Number(selected.productPrice ?? product.sellingPrice ?? 0).toFixed(2)}
                  </Text>}
                  <PurchaseRateInfo product={product} context="order" />
                  {isStockEnabled && !isService(product) && stock !== undefined && (
                    <View
                      style={[
                        styles.stock,
                        {
                          borderColor: lowStock ? '#ef5350' : '#66bb6a',
                          backgroundColor: lowStock ? '#fff0f0' : '#edf8ee',
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10, color: lowStock ? '#d84343' : '#388e3c' }}>{stock} in stock</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TourTarget hint="Set how many units the customer ordered." style={[styles.quantityControls, { backgroundColor: theme.colors.surfaceVariant }]}>
                  <IconButton
                    icon="minus"
                    size={18}
                    style={styles.stepButton}
                    disabled={!quantity}
                    accessibilityLabel={'Decrease ' + product.name}
                    onPress={() =>
                      Number(quantity) <= 1
                        ? removeItem(product._id)
                        : updateItem(product._id, { quantity: quantity - 1 })
                    }
                  />
                  <Text style={[styles.quantity, { color: theme.colors.primary }]}>{quantity}</Text>
                  <IconButton
                    icon="plus"
                    size={18}
                    style={styles.stepButton}
                    iconColor={theme.colors.primary}
                    accessibilityLabel={'Increase ' + product.name}
                    onPress={() => addProduct(product)}
                  />
                </TourTarget>
              </View>
              {selected && editingItem === product._id && (
                <View style={styles.priceEditor}>
                  {quotation && <TextInput {...inputProps} style={{flex:1}} label="Quantity"
                    keyboardType="decimal-pad" value={String(selected.quantity)}
                    onChangeText={value=>{if(/^\d*\.?\d*$/.test(value))updateItem(product._id,{quantity:value});}}/>}
                  <TextInput
                    {...inputProps}
                    label={quotation?.proforma ? "Selling price" : quotation ? "Quote price" : "Order price"}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                    value={selected.sellingPrice}
                    onChangeText={value => updateItem(product._id, { sellingPrice: value })}
                  />
                  <Text>₹{lineTotal(selected).toFixed(2)}</Text>
                  <IconButton
                    icon="trash-can-outline"
                    iconColor={theme.colors.error}
                    accessibilityLabel={'Remove ' + product.name}
                    onPress={() => removeItem(product._id)}
                  />
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <TourTarget hint="Search for products to add to the order." style={styles.empty}>
            <Text>
              {productCat.loading ? 'Loading items…' : productCat.error ? 'Unable to load items' : 'No items found'}
            </Text>
            {productCat.error && <Button onPress={productCat.retry}>Retry</Button>}
          </TourTarget>
        }
      />

      <Portal>
        {customerOpen && (
          <View ref={overlayRef} collapsable={false} onLayout={positionDropdown} style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setCustomerOpen(false)} />
            <View
              style={[
                styles.dropdown,
                { top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width },
              ]}
            >
              <Surface style={[styles.dropdownSurface, { backgroundColor: theme.colors.surface }]} elevation={8}>
                <FlatList
                  data={customerMatches}
                  keyExtractor={c => String(c._id)}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  style={styles.dropdownList}
                  ListEmptyComponent={
                    <Text style={{ padding: 16, textAlign: 'center' }}>
                      {(quotation?.customers.loading ?? customerCat.loading)
                        ? 'Loading customers…'
                        : customerQuery
                        ? 'No customers found'
                        : 'No customers available'}
                    </Text>
                  }
                  ListFooterComponent={
                    <Button
                      icon="account-plus-outline"
                      onPress={() => {
                        setCustomerOpen(false);
                        navigation.navigate('AddParty');
                      }}
                    >
                      Add Customer
                    </Button>
                  }
                  renderItem={({ item: c }) => (
                    <TouchableRipple
                      onPress={() => selectCustomer(c)}
                      style={styles.dropdownItemMain}
                      rippleColor={theme.colors.primary + '20'}
                      borderless
                    >
                      <View style={{ flex: 1, paddingHorizontal: 16 }}>
                        <View style={styles.dropdownItemContent}>
                          <View style={styles.iconContainer}>
                            <Icon source="account-circle" size={28} color={theme.colors.primary} />
                          </View>
                          <View style={styles.customerInfo}>
                            {!!c.name && <Text variant="titleMedium">{c.name}</Text>}
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Icon source="phone" size={12} color={theme.colors.onSurface} />
                              <Text variant="bodyMedium" style={styles.customerMobile}>{c.mobile}</Text>
                            </View>
                          </View>
                        </View>
                        {!!c.address && (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Icon source="map-marker" size={16} color={theme.colors.onSurfaceVariant} />
                            <Text
                              variant="bodySmall"
                              style={styles.customerAddress}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {c.address}
                            </Text>
                          </View>
                        )}
                      </View>
                    </TouchableRipple>
                  )}
                />
              </Surface>
            </View>
          </View>
        )}
      </Portal>

      <View style={[styles.footer, { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface }]}>
        {items.length > 0 && (
          <View style={styles.totalRow}>
            <Text>{items.length} {items.length === 1 ? 'item' : 'items'}</Text>
            <Text style={[styles.price, { color: theme.colors.primary }]}>₹{(quotation ? Math.round(grandTotal) : grandTotal).toFixed(2)}</Text>
          </View>
        )}
        <View style={styles.actions}>
          <Button mode="outlined" onPress={() => navigation.goBack()} style={{ flex: 1 }}>Cancel</Button>
          <Button
            mode="contained"
            compact={isQuotation}
            icon="content-save-outline"
            loading={quotation?.saving ?? saving}
            disabled={quotation?.saving ?? saving}
            onPress={handleSave}
            style={{ flex: 1 }}
          >
            {'Save ' + documentName}
          </Button>
        </View>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  fields: { paddingHorizontal: 8 },
  input: { marginBottom: 8, backgroundColor: 'transparent', height: 48 },
  customerInput: { marginBottom: 8, backgroundColor: 'transparent' },
  createButton: { borderRadius: 24, marginTop: 4, marginBottom: 8 },
  orderNumber: { alignItems: 'flex-end', paddingHorizontal: 8 },
  listContent: { paddingBottom: 20 },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 8 },
  productRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, minHeight: 74 },
  productInfo: { flex: 1, marginRight: 10 },
  productName: { lineHeight: 16, marginBottom: 6, textTransform: 'capitalize' },
  price: { fontSize: 15, fontWeight: '700' },
  unit: { fontSize: 13, fontWeight: '400' },
  stock: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, marginTop: 4 },
  quantityControls: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, padding: 2 },
  stepButton: { margin: 0, width: 28, height: 28 },
  quantity: { minWidth: 32, marginHorizontal: 8, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  dropdown: {
    position: 'absolute',
    zIndex: 1000,
    elevation: 10,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  dropdownSurface: { borderRadius: 12, overflow: 'hidden' },
  dropdownList: { maxHeight: Math.min(screenHeight * 0.35, 300) },
  dropdownItemMain: { paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#eee' },
  dropdownItemContent: { flexDirection: 'row', alignItems: 'center' },
  iconContainer: { marginHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  customerInfo: { marginHorizontal: 12 },
  customerMobile: { marginLeft: 4 },
  customerAddress: { color: '#777', marginLeft: 4, fontStyle: 'italic' },
  details: { paddingVertical: 8 },
  dates: { flexDirection: 'row', gap: 8 },
  dateInput: { flex: 1, backgroundColor: 'transparent', fontSize: 13 },
  priceEditor: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8 },
  footer: { borderTopWidth: 1, padding: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 10 },
  empty: { alignItems: 'center', padding: 24 },
});

export default NewOrder;
