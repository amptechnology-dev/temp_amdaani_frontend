import React from 'react';
import {Alert, View} from 'react-native';
import {IconButton, Text} from 'react-native-paper';
import Svg, {Path} from 'react-native-svg';
import RNPrint from 'react-native-print';
import {barcodeDrawing} from '../../utils/barcodeDrawing';

export default function BarcodePreview({value, compact = false}) {
  const code = String(value || '').trim();
  const drawing = barcodeDrawing(code);
  if (!drawing) return null;
  const {path, width} = drawing;
  const box = '0 0 ' + width + ' 36';
  async function print() {
    const label = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    try {
      await RNPrint.print({html:
        '<html><body style="text-align:center;font:14px monospace">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + width * 2 +
        '" style="max-width:100%" viewBox="' + box + '"><path d="' + path +
        '"/></svg><div>' + label + '</div></body></html>'});
    } catch {
      Alert.alert('Barcode', 'Could not print the barcode. Please try again.');
    }
  }
  return (
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:compact ? 'center' : 'flex-start',marginTop:compact ? 2 : 10}}>
      <View style={[{flex:1, backgroundColor:'#fff'}, compact && {maxWidth:180}]}>
        <Svg width="100%" height={compact ? 22 : 42} viewBox={box} preserveAspectRatio="none">
          <Path d={path} fill="#000" />
        </Svg>
        <Text style={[{textAlign:'center', color:'#121212'}, compact && {fontSize:11,lineHeight:14}]}>{code}</Text>
      </View>
      {!compact && <IconButton icon="printer-outline" mode="contained-tonal" accessibilityLabel="Print barcode" onPress={print} />}
    </View>
  );
}
