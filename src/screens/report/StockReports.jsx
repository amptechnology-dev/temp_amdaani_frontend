import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Text, TouchableRipple, useTheme} from 'react-native-paper';
import {useAuth} from '../../context/AuthContext';
import StockReport from './StockReport';
import BatchStockReport from './BatchStockReport';

const labels = ['Stock Report', 'Batch Wise Stock'];

export default function StockReports({route}) {
  const {colors, dark} = useTheme();
  const {isStockEnabled} = useAuth();
  const [selected, select] = useState(route.name === 'BatchStockReport' ? 1 : 0);
  const active = isStockEnabled ? selected : 1;
  const accent = dark ? '#91c5ff' : '#1766d6';
  const tabs = isStockEnabled && (
    <View style={[styles.tabs, {backgroundColor:colors.surface, borderColor:colors.outlineVariant}]}>
      {labels.map((label, index) => (
        <TouchableRipple key={label} accessibilityRole="tab"
          accessibilityState={{selected:active === index}}
          onPress={() => select(index)}
          style={[styles.tab, {borderBottomColor:active === index ? accent : 'transparent'}]}>
          <Text variant="labelLarge" style={{textAlign:'center', color:active === index ? accent : colors.onSurfaceVariant}}>
            {label}
          </Text>
        </TouchableRipple>
      ))}
    </View>
  );

  return active === 1
    ? <BatchStockReport tabs={tabs} />
    : <StockReport tabs={tabs} />;
}

const styles = StyleSheet.create({
  tabs: {flexDirection:'row', borderBottomWidth:StyleSheet.hairlineWidth},
  tab: {flex:1, minHeight:46, justifyContent:'center', paddingVertical:8, borderBottomWidth:2},
});
