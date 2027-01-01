import React from 'react';
import {StyleSheet, View} from 'react-native';
import {Text, useTheme} from 'react-native-paper';

export default function SaleBreakdown({calc, t = word => word}) {
  const {colors, dark} = useTheme();
  const {subtotal, discountTotal, additionalChargesTotal, roundOff, netTotal} = calc;
  const adjusted = discountTotal > 0 || additionalChargesTotal > 0;
  const row = (label, amount, sign = '', final = false) => {
    const color = final ? (dark ? '#91c5ff' : '#1766d6')
      : sign ? colors.onSurfaceVariant : colors.onSurface;
    return (
      <View style={[styles.row, final && {borderTopWidth:StyleSheet.hairlineWidth,
        borderTopColor:colors.outlineVariant, paddingTop:8, marginTop:4}]}>
        <Text style={{flex:1, color, fontWeight:sign ? '400' : '700'}}>{t(label)}</Text>
        <View style={styles.amount}>
          <Text style={{color}}>{sign}₹</Text>
          <Text style={[styles.value, {color}]}>{(sign ? Math.abs(amount) : amount).toFixed(2)}</Text>
        </View>
      </View>
    );
  };
  return (
    <View>
      {row('Total amount', adjusted ? subtotal : netTotal)}
      {discountTotal > 0 && row('Extra Discount', discountTotal, '− ')}
      {additionalChargesTotal > 0 && row('Additional charge', additionalChargesTotal, '+ ')}
      {adjusted && !!roundOff && row('Round off', roundOff, roundOff < 0 ? '− ' : '+ ')}
      {adjusted && row('Amount payable', netTotal, '', true)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection:'row', alignItems:'center', minHeight:25, gap:8},
  amount: {width:'38%', flexDirection:'row', alignItems:'center'},
  value: {flex:1, textAlign:'right', fontWeight:'700', fontVariant:['tabular-nums']},
});
