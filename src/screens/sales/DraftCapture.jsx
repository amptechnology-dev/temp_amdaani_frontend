import DraftCaptureButton from './DraftCaptureButton';
export { DraftCaptureButton };
import React, { useEffect, useState } from 'react';
import { DeviceEventEmitter, Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useRoute } from '@react-navigation/native';

const productId = row => row.product?._id || row.product?.id || row.productId ||
  (typeof row.product === 'string' ? row.product : row._id);

export default function DraftCapture({ previewOpen, items, setItems, purchase = false, onApply, editDraft, onVoiceEdit }) {
  const route = useRoute();
  const channel = 'draftItems:' + route.key;
  const [result, setResult] = useState(null);
  const { colors, dark } = useTheme();
  const receive = React.useRef(null);
  receive.current = capture => {
    if (!purchase && capture.voiceEdit && onVoiceEdit) {
      Keyboard.dismiss();
      setItems(capture.items);
      onVoiceEdit(capture);
    } else setResult(capture);
  };
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener(channel, capture => receive.current(capture));
    return () => listener.remove();
  }, [channel]);

  useEffect(() => {
    if (result?.items?.length) Keyboard.dismiss();
  }, [result]);
  if (previewOpen) return null;
  if (!result?.items?.length) {
    return (
      <DraftCaptureButton purchase={purchase} editDraft={editDraft} onDraft={capture => receive.current(capture)} />
    );
  }

  const line = result.items[0];
  const matches = items.map((row, index) => ({ row, index })).filter(({ row }) =>
    productId(line) && productId(row) === productId(line));
  const price = purchase ? line.rate : line.sellingPrice;
  const hasPrice = price !== '' && price != null;
  function next() {
    setResult(result.items.length > 1 ? { ...result, items: result.items.slice(1) } : null);
  }
  function apply(index, changePrice) {
    const qty = line.qty;
    const prices = purchase
      ? { price, rate: price, costPrice: price }
      : { price, sellingPrice: price };
    if (index === -1) {
      const added = { ...line, ...prices, quantity: qty,
        _lineId: channel + Date.now(), _id: productId(line), productId: productId(line),
        ...(purchase ? { discount: Number(line.purchaseDiscount || 0) } : {}) };
      setItems(rows => [...rows, added]);
    } else {
      setItems(rows => rows.map((row, i) => i !== index ? row : {
        ...row, qty, quantity: qty, ...(changePrice ? prices : {}),
      }));
    }
    onApply(result);
    next();
  }
  const blue = dark ? '#92c6ff' : '#1766d6';
  const close = () => setResult(null);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={[styles.dialog, {backgroundColor:colors.surface}]}>
          <View style={styles.row}>
            <Text variant="titleLarge" style={styles.title}>Review items</Text>
            <Text style={{color:blue}}>{result.items.length} remaining</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close review" hitSlop={8}
              style={styles.close} onPress={close}>
              <Text style={{fontSize:24, color:colors.onSurfaceVariant}}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:10}}>
            <View style={[styles.card, {backgroundColor:dark ? '#17355c' : '#edf5ff'}]}>
              <Text variant="labelMedium" style={{color:blue}}>Incoming item</Text>
              <Text variant="titleMedium" style={styles.name}>{line.name}</Text>
              <Text>{line.qty} {line.unit} {hasPrice ? '× ₹' + price : '· Price missing'}</Text>
            </View>
            {matches.map(({ row, index }) => (
              <View key={index} style={[styles.card, {borderColor:colors.outlineVariant, borderWidth:1}]}>
                <Text variant="labelMedium" style={{color:colors.onSurfaceVariant}}>On this bill · Item {index + 1}</Text>
                <Text variant="titleMedium" style={styles.name}>{row.name}</Text>
                <Text>{row.qty} {row.unit} × ₹{row.price ?? row.sellingPrice ?? row.rate}</Text>
                {row.unit && line.unit && row.unit.toLowerCase() !== line.unit.toLowerCase()
                  ? <Text style={{color:dark ? '#ffcb80' : '#995800'}}>Units differ. Add as a new item or edit the existing item manually.</Text>
                  : <View style={styles.choices}>
                      <Button compact mode="outlined" onPress={() => apply(index, false)}>Set quantity</Button>
                      {hasPrice && <Button compact mode="outlined" onPress={() => apply(index, true)}>Set quantity &amp; price</Button>}
                    </View>}
              </View>
            ))}
          </ScrollView>
          <Button mode="contained" buttonColor="#1a73e8" textColor="white" style={{borderRadius:12}}
            contentStyle={{minHeight:44}} onPress={() => apply(-1)}>Add as new item</Button>
          <View style={styles.choices}>
            <Button onPress={next}>Skip</Button>
            {result.items.length > 1 && <Button textColor={colors.onSurfaceVariant} onPress={close}>Skip all</Button>}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {flex:1, justifyContent:'center', alignItems:'center', backgroundColor:'rgba(8,20,40,0.52)'},
  dialog: {width:'90%', maxWidth:400, maxHeight:'82%', borderRadius:22, padding:18, paddingBottom:10, gap:12},
  row: {flexDirection:'row', alignItems:'center', gap:8},
  close: {width:32, height:36, alignItems:'center', justifyContent:'center'},
  title: {flex:1, fontWeight:'700', fontSize:19},
  card: {padding:13, borderRadius:14, gap:5},
  name: {fontWeight:'700'},
  choices: {flexDirection:'row', flexWrap:'wrap', justifyContent:'center', gap:6},
});
