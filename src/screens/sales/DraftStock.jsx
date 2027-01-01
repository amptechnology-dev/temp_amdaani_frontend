import { isService } from '../../utils/itemType';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import api from '../../utils/api';
import { salesProductId } from '../../utils/salesBatch';
import AdjustStock from '../../components/BottomSheet/AdjustStocksBottmSheet';
import SelectReason from '../../components/BottomSheet/SelectStockReasonBottomSheet';

export function stockId(row) {
  if (row.isNewProduct && !row.product && !row.productId) return null;
  return salesProductId(row);
}

// Keep live inventory separate from sale quantities, rates and discounts.
export function useDraftStock(items, enabled) {
  const ids = JSON.stringify(
    enabled ? [...new Set(items.filter(item => !isService(item)).map(stockId).filter(Boolean))].sort() : [],
  );
  const [stock, setStock] = useState({});
  const [revisions, setRevisions] = useState({});
  const [selection, select] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const queue = JSON.parse(ids).filter(id => !stock[id]);
    async function load() {
      while (queue.length && !controller.signal.aborted) {
        const id = queue.shift();
        let value;
        try {
          const result = await api.get(
            '/product/id/' + encodeURIComponent(id),
            { signal: controller.signal },
          );
          const product = result?.data;
          if (
            !result?.success ||
            product?.currentStock == null ||
            !Number.isFinite(Number(product.currentStock))
          )
            throw new Error();
          value = {
            type: product.type,
            currentStock: Number(product.currentStock),
            costPrice: product.costPrice,
          };
        } catch {
          value = { error: true };
        }
        if (!controller.signal.aborted)
          setStock(old => ({ ...old, [id]: value }));
      }
    }
    for (let i = 0; i < 3; i++) load();
    return () => controller.abort();
    // Only a changed set of products or an explicit refresh starts another load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, revisions]);

  const refresh = React.useCallback(id => {
    setStock(old => ({ ...old, [id]: undefined }));
    setRevisions(old => ({ ...old, [id]: (old[id] || 0) + 1 }));
  }, []);
  function adjust(row, shortfall) {
    Keyboard.dismiss();
    const id = stockId(row);
    if (id)
      select({
        id,
        name: row.name,
        batchId: row.batch?._id || row.batch || '',
        initialQuantity: shortfall > 0 ? String(shortfall) : '',
        costPrice: stock[id]?.costPrice ?? row.costPrice,
      });
  }
  return { stock, revisions, adjust, refresh, selection, select };
}

export const DraftStockSheets = React.memo(function DraftStockSheets({ selection, refresh, select }) {
  const adjust = useRef(null);
  const reasons = useRef(null);
  const [action, setAction] = useState('add');
  const [reason, setReason] = useState(null);
  return (
    <>
      <AdjustStock
        ref={adjust}
        title={'Stock · ' + selection.name}
        productId={selection.id}
        costPrice={selection.costPrice}
        initialSnapIndex={0}
        initialQuantity={selection.initialQuantity}
        initialBatchId={selection.batchId}
        onChange={index => {
          if (index === -1) select(null);
        }}
        selectedReason={reason}
        onActionTypeChange={value => {
          setAction(value);
          setReason(null);
        }}
        onOpenReason={() => {
          Keyboard.dismiss();
          reasons.current?.present();
        }}
        onStockAdjusted={() => refresh(selection.id)}
      />
      <SelectReason
        ref={reasons}
        actionType={action}
        selectedReason={reason}
        onSelect={setReason}
      />
    </>
  );
});
