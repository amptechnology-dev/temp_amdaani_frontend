import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../utils/api';

// Only the last tap needs a handoff. Never persist a document or a promise
// in navigation state, which Android may restore in a later app session.
let pending;
let sequence = 0;
const session = Date.now();

async function requestInvoice(id) {
  try {
    const response = await api.get('/invoice/id/' + id);
    return response?.success && response.data?._id === id
      ? response.data
      : null;
  } catch {
    return null;
  }
}

function previewFrom(row) {
  if (
    !row.invoiceNumber ||
    !row.invoiceDate ||
    row.grandTotal == null ||
    !Array.isArray(row.items) ||
    !row.items.length ||
    !row.items.every(
      line => line?.sellingPrice != null && line.quantity != null,
    )
  ) {
    return null;
  }
  return row;
}

export function openInvoice(navigation, row) {
  const id = row?._id;
  if (!id || !navigation.isFocused()) return;
  const ticket = session + '-' + ++sequence;
  pending = {
    ticket,
    id,
    preview: previewFrom(row),
    request: requestInvoice(id),
  };
  navigation.navigate('InvoiceDetail', { invoiceId: id, ticket });
}

export function useInvoiceDocument({ invoice: supplied, invoiceId, ticket }) {
  const id = invoiceId || supplied?._id;
  const saved = supplied?._id === id ? supplied : null;
  const handoff = useMemo(
    () => ticket && pending?.ticket === ticket && pending.id === id ? pending : null,
    [id, ticket],
  );
  const [invoice, setInvoice] = useState(saved || handoff?.preview || null);
  const [loading, setLoading] = useState(!saved && !handoff?.preview);
  const [verifying, setVerifying] = useState(!!handoff?.preview && !saved);
  const generation = useRef(0);

  const load = useCallback(async (request, preview) => {
    const current = ++generation.current;
    setLoading(!preview);
    setVerifying(!!preview);
    const result = await request;
    if (current !== generation.current) return;
    setInvoice(result);
    setVerifying(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (pending === handoff) pending = null;
    const entry = handoff;
    if (saved || !id) {
      setInvoice(saved || null);
      setLoading(false);
      setVerifying(false);
    } else {
      setInvoice(entry?.preview || null);
      load(entry?.request || requestInvoice(id), entry?.preview);
    }
    return () => {
      generation.current++;
    };
  }, [id, ticket, saved, handoff, load]);

  const fetchInvoice = useCallback(() => {
    if (id) return load(requestInvoice(id));
  }, [id, load]);

  return {
    invoice: invoice?._id === id ? invoice : null,
    setInvoice,
    loading,
    verifying,
    fetchInvoice,
    targetInvoiceId: id,
  };
}
