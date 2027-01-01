import React, {useEffect, useRef, useState} from 'react';
import {Keyboard, Pressable, View} from 'react-native';
import {Button, TextInput, Text, useTheme} from 'react-native-paper';
import {generateBatchNumber} from '../../utils/batchNumber';
import api from '../../utils/api';
import {hasNonzeroBatchQuantity} from '../../utils/salesBatch';

export function BatchLink({item, onEdit}) {
  return (
    <Button compact style={{alignSelf: 'flex-start'}} onPress={() => onEdit(item, true)}>
      {item.batchNo ? 'Batch \u00b7 ' + item.batchNo : '+ Batch details'}
    </Button>
  );
}

export default function PurchaseBatchPicker({item, value, onChange, onSelect}) {
  const {colors} = useTheme();
  const input = useRef(null);
  const [typing, setTyping] = useState(false);
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const id =
    item.product?._id ||
    item.productId?._id ||
    item.productId ||
    item.product ||
    item._id;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    setRows(null);
    setFailed(false);
    api
      .get('/batch/product/' + encodeURIComponent(id), {
        params: { all: true },
        signal,
      })
      .then(result => {
        if (signal.aborted) return;
        if (!result?.success || !Array.isArray(result.data)) throw new Error();
        setRows(result.data.filter(batch => batch.batchNo && hasNonzeroBatchQuantity(batch)));
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id]);


  const prefix = value.trim().toLowerCase();
  const matches = typing && prefix
    ? rows?.filter(row => String(row.batchNo).toLowerCase().startsWith(prefix))
    : [];

  return (
    <View>
      <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
        <View style={{flex:1, minWidth:0}}>
          <TextInput ref={input} dense mode="outlined" label="Batch no. (auto if blank)"
            value={value} autoCorrect={false} selectTextOnFocus
            onBlur={() => setTyping(false)}
            onChangeText={text => {
              setTyping(true);
              onChange(text);
            }}
            style={{backgroundColor:colors.surface}} theme={{roundness:12}}
            right={<TextInput.Icon icon="auto-fix" accessibilityLabel="Generate batch number"
              onPress={() => {
                setTyping(false);
                onChange(generateBatchNumber());
              }} />} />
        </View>
        <Button compact icon="plus" mode="contained" accessibilityLabel="New batch"
          buttonColor={colors.primaryContainer} textColor={colors.onPrimaryContainer}
          style={{borderRadius:10, minWidth:64, marginTop:4}}
          contentStyle={{minHeight:40}}
          labelStyle={{fontSize:12, fontWeight:'600'}}
          onPress={() => {
            setTyping(false);
            onSelect(null);
            input.current?.focus();
          }}>
          New
        </Button>
      </View>
      {typing && !!prefix && !!id && !failed && !rows && <Text>Loading batches...</Text>}
      {!!matches?.length && (
        <View style={{marginTop:6, borderRadius:12, overflow:'hidden', backgroundColor:colors.primaryContainer}}>
          {matches.map(batch => (
            <Pressable key={batch._id || batch.batchNo} accessibilityRole="button"
              accessibilityLabel={'Select batch ' + batch.batchNo}
              onPress={() => {
                setTyping(false);
                onSelect(batch);
                Keyboard.dismiss();
              }}
              style={({pressed}) => ({paddingHorizontal:12, paddingVertical:9, opacity:pressed ? 0.6 : 1})}>
              <Text variant="labelLarge" style={{color:colors.onPrimaryContainer}}>{batch.batchNo}</Text>
              <Text variant="bodySmall" style={{color:colors.onPrimaryContainer}}>
                {['Qty ' + batch.quantity, batch.expiryDate?.slice(0,10)].filter(Boolean).join('  \u00b7  ')}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
