import React, {useState} from 'react';
import {Keyboard, Pressable} from 'react-native';
import {Menu, Text, useTheme} from 'react-native-paper';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

const methods = [
  ['cash', 'Cash', 'cash'],
  ['upi', 'UPI', 'qrcode-scan'],
  ['card', 'Card', 'credit-card-outline'],
  ['bank_transfer', 'Bank transfer', 'bank-outline'],
  ['cheque', 'Cheque', 'checkbook'],
];

export default function PaymentMenu({value, onChange, t = word => word}) {
  const [open, setOpen] = useState(false);
  const {colors, dark} = useTheme();
  const blue = dark ? '#91c5ff' : '#1766d6';
  const tint = dark ? '#17355c' : '#e7f1ff';
  const [, label, icon] = methods.find(([id]) => id === value) || [value, value, 'credit-card-outline'];
  const trigger = (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Payment type') + ' ' + t(label)}
      accessibilityState={{expanded: open}} hitSlop={5}
      onPress={() => { Keyboard.dismiss(); setOpen(true); }}
      style={{flexDirection:'row', alignItems:'center', gap:5, backgroundColor:tint,
        paddingHorizontal:10, minHeight:34, borderRadius:10}}>
      <Icon name={icon} size={16} color={blue} />
      <Text style={{color:blue, fontWeight:'600', fontSize:13}}>{t(label)}</Text>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={blue} />
    </Pressable>
  );
  return (
    <Menu visible={open} onDismiss={() => setOpen(false)} anchorPosition="bottom"
      anchor={trigger} keyboardShouldPersistTaps="handled"
      contentStyle={{backgroundColor:colors.surface, borderRadius:14, padding:4, width:202}}>
      {methods.map(([id, name, symbol]) => (
        <Menu.Item key={id} title={t(name)} leadingIcon={symbol}
          trailingIcon={id === value ? 'check' : undefined}
          style={{borderRadius:10, height:44, backgroundColor:id === value ? tint : undefined}}
          titleStyle={{fontSize:14, color:id === value ? blue : colors.onSurface}}
          onPress={() => { setOpen(false); onChange(id); }} />
      ))}
    </Menu>
  );
}
