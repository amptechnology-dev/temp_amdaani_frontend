import { useAuth } from '../context/AuthContext';
import { managesBatches } from '../utils/batchStockPolicy';
import { generateBatchNumber } from '../utils/batchNumber';
import React, { useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Button, Text, ActivityIndicator, Icon, useTheme } from 'react-native-paper';
import api from '../utils/api';
import { hasNonzeroBatchQuantity, defaultSaleBatch, selectedBatchFields, batchId, batchDateLabel, salesProductId } from '../utils/salesBatch';

// "2026-12-08T..." -> "08/12/2026"
const formatDate = value => String(value).slice(0, 10).split('-').reverse().join('/');

export default function SalesBatchSelector(props) {
  const {authState} = useAuth();
  if (!managesBatches(authState?.user?.store?.settings)) return null;
  return <ActiveBatchSelector {...props} />;
}

function ActiveBatchSelector({ item, onSelect, revision }) {
  const theme = useTheme();
  const productId = salesProductId(item);
  const selectedId = batchId(item?.batch);
  const originalId = batchId(item?._originalBatch);
  // Fixed on first render, so choosing a batch does not reload the list
  const [includedId] = useState(() => originalId || selectedId);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setBatches([]);
    const load = async () => {
      try {
        if (!productId) throw new Error('Product is missing. Select the item again.');
        const response = await api.get(`/batch/product/${encodeURIComponent(productId)}`, {
          params: includedId ? { include: includedId } : { all: true },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!response?.success || !Array.isArray(response.data)) {
          throw new Error(response?.message || 'Could not load batches');
        }
        // Newest created first
        setBatches(
          [...response.data].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.response?.data?.message || err.message || 'Could not load batches');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [productId, includedId, retry, revision]);

  // A shortage is advisory. Keep the existing selection when editing.
  const usable = batches.filter(
    b =>
      hasNonzeroBatchQuantity(b) && (b._id === selectedId ||
      b._id === originalId ||
      !b.isExpired),
  );

  const choose = React.useCallback(b => onSelect(selectedBatchFields(b)), [onSelect]);
  const newest = defaultSaleBatch(usable, item);
  const generated = React.useRef(null);
  useEffect(() => {
    if (loading || error || selectedId) return;
    if (newest) choose(newest);
    else if (!batches.length && !item.batchNo) {
      if (generated.current?.productId !== productId) {
        generated.current = {productId, batchNo:generateBatchNumber()};
      }
      onSelect({batchNo:generated.current.batchNo});
    }
  }, [loading,error,selectedId,newest,choose,batches.length,item.batchNo,productId,onSelect]);

  if (loading) return <ActivityIndicator size="small" style={styles.container} />;

  if (error) {
    return (
      <View style={styles.container}>
        <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>
        <Button onPress={() => setRetry(value => value + 1)}>Retry batches</Button>
      </View>
    );
  }

  if (!batches.length && !selectedId) {
    return <Text style={styles.container}>Batch · {item.batchNo || 'Auto on save'}</Text>;
  }

  const meta = b =>
    [
      b.sellingPrice != null && '₹' + Number(b.sellingPrice).toFixed(2),
      Number(b.mrp) > 0 && `MRP ₹${Number(b.mrp).toFixed(2)}`,
      b.mfgDate && `MFG ${formatDate(b.mfgDate)}`,
      b.expiryDate ? 'Exp ' + batchDateLabel(b.expiryDate) : 'No expiry',
      b.isExpired && 'Expired',
    ]
      .filter(Boolean)
      .join(' · ');

  const details = b => (
    <Text style={[styles.details, { color: theme.colors.onSurfaceVariant }]}>
      <Text
        style={[
          styles.details,
          styles.stock,
          { color: Number(b.quantity) <= 0 ? theme.colors.error : theme.colors.onSurfaceVariant },
        ]}
      >
        {b.quantity} {item.unit || ''} in stock
      </Text>
      {' · ' + meta(b)}
    </Text>
  );

  if (batches.length && !batches.some(hasNonzeroBatchQuantity)) return null;
  const current = selectedId ? usable.find(b => b._id === selectedId) : newest;

  if (!current && !selectedId) {
    return <Text style={[styles.container, { color: theme.colors.error }]}>No unexpired batches available.</Text>;
  }

  const canExpand = usable.some(b => b._id !== selectedId);
  const tint = theme.dark ? theme.colors.surfaceVariant : '#f5f8fd';

  return (
    <View style={styles.container}>
      <View style={[styles.card, { backgroundColor: tint }]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Select batch, ${usable.length} available`}
          accessibilityState={{ expanded, disabled: !canExpand }}
          disabled={!canExpand}
          activeOpacity={0.7}
          onPress={() => setExpanded(value => !value)}
          style={styles.row}
        >
          <Icon source="package-variant" size={18} color={theme.colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.batchNo}>{current?.batchNo || 'Select batch'}</Text>
            {current && details(current)}
          </View>
          {canExpand && (
            <>
              {usable.length > 1 && (
                <Text style={[styles.count, { color: theme.colors.primary }]}>{usable.length} batches</Text>
              )}
              <Icon source={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.primary} />
            </>
          )}
        </TouchableOpacity>

        {expanded &&
          canExpand &&
          usable.map(b => (
            <TouchableOpacity
              key={b._id}
              accessibilityRole="button"
              accessibilityState={{ selected: b._id === selectedId }}
              style={[styles.row, styles.option, { borderColor: theme.colors.outlineVariant }]}
              onPress={() => {
                choose(b);
                setExpanded(false);
              }}
            >
              <Icon
                source={b._id === selectedId ? 'radiobox-marked' : 'radiobox-blank'}
                size={18}
                color={b._id === selectedId ? theme.colors.primary : theme.colors.outline}
              />
              <View style={styles.flex}>
                <Text style={styles.batchNo}>{b.batchNo}</Text>
                {details(b)}
              </View>
            </TouchableOpacity>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 4 },
  card: { borderRadius: 10, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8 },
  flex: { flex: 1 },
  option: { borderTopWidth: StyleSheet.hairlineWidth },
  batchNo: { fontSize: 13, fontWeight: '600' },
  details: { fontSize: 11, lineHeight: 16 },
  stock: { fontWeight: '600' },
  count: { fontSize: 11, fontWeight: '600' },
});