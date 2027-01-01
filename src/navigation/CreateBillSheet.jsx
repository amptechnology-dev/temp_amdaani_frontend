import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { permissions as p, useAuth } from '../context/AuthContext';

import BillingMicrophone from '../components/BillingMicrophone';
import { VoiceButton } from '../components/VoiceBillButton';

const sections = [
  [
    'Sales',
    [
      ['Bill / Invoice', 'receipt', 'NewSale', p.CAN_CREATE_INVOICES],
      ['Received Payment', 'arrow-bottom-left', 'PartyList', p.CAN_VIEW_INVOICES, { defaultTab: 'due' }],
      ['Sales Return', 'file-undo-outline', 'SalesReturn', p.CAN_CREATE_INVOICES],
      ['Delivery Challan', 'truck-delivery-outline', 'NewSale', p.CAN_CREATE_INVOICES, { withChallan: true }],
      ['Quotation / Estimate', 'file-document-edit-outline', 'Quotations', p.CAN_CREATE_INVOICES],
      ['Proforma Invoice', 'file-document-outline', 'Proformas', p.CAN_CREATE_INVOICES],
      ['Sales Order', 'clipboard-plus-outline', 'NewOrder', p.CAN_CREATE_INVOICES],
      ['Customer', 'account-group-outline', 'PartyList'],
    ],
  ],
  [
    'Purchase & Expenses',
    [
      ['Purchase', 'cart-outline', 'Purchase', p.CAN_CREATE_PURCHASES],
      ['Payment Out', 'arrow-top-right', 'VendorList', p.CAN_VIEW_PURCHASES, { defaultTab: 'due' }],
      ['Expenses', 'wallet-outline', 'Expenses'],
      ['Vendor', 'store-outline', 'VendorList', p.CAN_VIEW_PURCHASES],
    ],
  ],
];

export default function CreateBillSheet({ visible, close, navigation }) {
  const { dark } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { hasPermission, isPurchaseOrderEnabled } = useAuth();
  const available = ([, , , permission]) =>
    !permission ||
    (hasPermission(permission) &&
      (![p.CAN_CREATE_PURCHASES, p.CAN_VIEW_PURCHASES].includes(permission) ||
        isPurchaseOrderEnabled));

  const ink = dark ? '#EDF4FF' : '#142C4B';
  const blue = dark ? '#86BAFF' : '#1568D9';
  const tint = dark ? '#213954' : '#EDF5FF';
  const line = dark ? '#304259' : '#E0EBFA';
  const columns = width < 350 || fontScale > 1.2 ? 3 : 4;
  function action([label, icon, route, , params]) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!route}
        accessibilityState={{ disabled: !route }}
        onPress={() => {
          close();
          if (params) navigation.push(route, params);
          else navigation.push(route);
        }}
        style={({ pressed }) => [
          [s.tile, { width: 100 / columns + '%' }],
          (!route || pressed) && s.pressed,
        ]}
      >
        <View style={[s.icon, { backgroundColor: tint }]}>
          <Icon
            name={icon}
            size={23}
            color={blue}
          />
        </View>
        <Text
          style={[
            s.label, { color: ink },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={s.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Dismiss shortcuts"
          onPress={close}
        />
        <View
          style={[s.sheet, { paddingBottom: bottom + 16, backgroundColor: dark ? '#142135' : '#FFFFFF' }]}
        >
          <View style={s.top}>
            <View
              style={[
                s.handle,
                { backgroundColor: dark ? '#527297' : '#CDDCF0' },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close shortcuts"
              onPress={close}
              style={s.close}
            >
              <Icon name="close" size={21} color={blue} />
            </Pressable>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 40 }}
          >
            {hasPermission(p.CAN_CREATE_INVOICES) && (
              <View style={s.featured}>
                <VoiceButton
                  floating
                  fullWidth
                  icon={<BillingMicrophone />}
                  label="VOICE AND IMAGE BILLING"
                  hint="Create a sales invoice by voice or photo"
                  onPress={() => {
                    close();
                    navigation.push('VoiceInvoice');
                  }}
                />
              </View>
            )}
            {sections.map(([heading, entries]) => {
              const actions = entries.filter(available);
              if (!actions.length) return null;
              return (
                <View key={heading} style={s.section}>
                  <View style={s.heading}>
                    <Text
                      accessibilityRole="header"
                      style={[s.title, { color: ink }]}
                    >
                      {heading}
                    </Text>
                    <View style={[s.rule, { backgroundColor: line }]} />
                  </View>
                  <View style={s.grid}>
                    {actions.map(entry => action(entry))}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8,24,49,0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '91%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },
  top: { height: 44, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 38, height: 4, borderRadius: 2 },
  close: {
    position: 'absolute',
    right: 6,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featured: { paddingHorizontal: 18, paddingTop: 12 },
  section: { marginTop: 19 },
  heading: {
    marginHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 13,
  },
  title: { fontSize: 16, fontWeight: '700' },
  rule: { flex: 1, height: 1 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    rowGap: 14,
  },
  tile: { alignItems: 'center', paddingHorizontal: 2 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 5,
  },
  pressed: { opacity: 0.65 },
});
