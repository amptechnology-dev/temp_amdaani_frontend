import { salesProductId, salesBatchFields } from './salesBatch';

// Only show short, user-facing invoice replies, never raw transport errors.
function replyText(value) {
  return typeof value === 'string' &&
    value.length <= 500 &&
    !/<[^>]+>|stack trace|exception/i.test(value)
    ? value.trim()
    : '';
}

class DraftError extends Error {}
class BackendReply extends Error {}

export function backendInvoiceError(error) {
  if (error instanceof BackendReply) return error.message;
  const response = error?.response;
  if (
    response?.data?.success === false ||
    [400, 402, 422].includes(response?.status)
  )
    return replyText(response.data?.message);
  return '';
}

export function voiceInvoiceError(error) {
  if (error instanceof DraftError) return error.message;
  const status = error?.response?.status;
  const reply = backendInvoiceError(error);
  if (reply) return reply;
  if (status >= 500)
    return 'Invoice service unavailable (' + status + '). Try again later.';
  if (status === 401 || status === 403)
    return 'Check your sign-in and permission to create invoices.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT')
    return 'The request timed out. Please try again.';
  if (error?.code === 'ERR_NETWORK')
    return 'Check your connection and try again.';
  return 'Couldn’t prepare the invoice. Try again or start over.';
}

function endpoint(api, purchase, action) {
  const versioned = /\/v1\/?$/.test(api.defaults?.baseURL || '');
  return (
    '/' +
    (purchase ? 'purchase' : 'invoice') +
    (versioned ? 's/' : '/') +
    action
  );
}

let commandId = 0;
export async function navigateByVoice(api, { text, uri, audio }, signal) {
  if (audio) {
    const files = require('react-native-fs');
    const path =
      files.CachesDirectoryPath +
      '/navigation-' +
      Date.now() +
      '-' +
      ++commandId +
      '.wav';
    try {
      await files.writeFile(path, audio, 'base64');
      if (signal?.aborted) throw new Error('Cancelled');
      return await navigateByVoice(api, { uri: 'file://' + path }, signal);
    } finally {
      await files.unlink(path).catch(() => {});
    }
  }
  let body;
  if (uri) {
    body = new FormData();
    body.append(
      'audio',
      uri.endsWith('.wav')
        ? { uri, name: 'command.wav', type: 'audio/wav' }
        : { uri, name: 'command.m4a', type: 'audio/mp4' },
    );
  } else {
    if (!text?.trim() || text.trim().length > 300)
      throw new DraftError('Enter a command of up to 300 characters.');
    body = { text: text.trim() };
  }
  const versioned = /\/v1\/?$/.test(api.defaults?.baseURL || '');
  const path = (versioned ? '' : '/v1') + '/invoices/voice-navigate';
  const result = await api.post(path, body, {
    signal,
    timeout: 120000,
    ...(uri ? { headers: { 'Content-Type': 'multipart/form-data' } } : {}),
  });
  if (!result?.success || !result.data)
    throw new BackendReply(
      replyText(result?.message) || 'Could not understand the command.',
    );
  return result.data;
}

export function navigationError(error) {
  const message = backendInvoiceError(error);
  if (message) return message;
  const status = error?.response?.status;
  if (status === 401) return 'Sign in again to use voice navigation.';
  if (status === 403) return 'Check your access to voice navigation.';
  if (status === 404) return 'Voice navigation is unavailable on this server.';
  if (error?.code === 'ERR_NETWORK')
    return 'Check your connection and try again.';
  return 'Voice navigation is unavailable. Please try again later.';
}

// The editor sends a complete invoice, never the original transcript or UI state.
export function voiceEditPayload(draft) {
  const fields = ['invoiceNumber', 'invoiceDate', 'customer', 'customerName',
    'customerMobile', 'customerAddress', 'customerGstNumber', 'customerCity',
    'customerState', 'customerPostalCode', 'deliveryAddress', 'type', 'isIgst',
    'subTotal', 'gstTotal', 'discountTotal', 'additionalChargesTotal', 'additionalCharges',
    'roundOff', 'grandTotal', 'amountPaid', 'amountDue', 'paymentStatus',
    'paymentMethod', 'paymentNote', 'remarks'];
  const invoice = {};
  for (const key of fields) if (draft[key] !== undefined) invoice[key] = draft[key];
  invoice.customer = draft.customer?._id ?? draft.customer ?? null;
  invoice.items = draft.items.map(row => {
    const product = salesProductId(row) || null;
    return {
      product, productId: product, name: row.name, isNewProduct: !!row.isNewProduct,
      unit: row.unit, hsn: row.hsn || '', mrp: row.mrp ?? null,
      quantity: Number(row.qty ?? row.quantity), sellingPrice: Number(row.sellingPrice ?? row.price ?? 0),
      gstRate: Number(row.gstRate || 0), isTaxInclusive: !!row.isTaxInclusive,
      discount: Number(row.discountPrice ?? row.discount ?? 0), total: row.total,
      ...salesBatchFields(row),
      ...(row.type === 'service' && {type: 'service'}),
    };
  });
  // The edit endpoint expects a parse-result envelope, not a bare invoice.
  // Rebuild it from live values so subsequent commands include manual edits.
  const meta = {
    customerId: invoice.customer,
    customerName: invoice.customerName,
    customerMobile: invoice.customerMobile,
    customerAddress: invoice.customerAddress,
    customerGstNumber: invoice.customerGstNumber,
    paymentMethod: invoice.paymentMethod,
    paidAmount: invoice.amountPaid,
    paymentType: invoice.paymentStatus === 'paid' ? 'full' : invoice.paymentStatus,
  };
  return { invoice, meta };
}

export async function editVoiceInvoice(api, uri, signal, draft) {
  if (!uri?.startsWith('file://')) throw new DraftError('Record your edit first.');
  const body = new FormData();
  body.append('audio', {uri, name: 'invoice.m4a', type: 'audio/mp4'});
  body.append('draft', JSON.stringify(voiceEditPayload(draft)));
  const response = await api.post('/invoice/voice-edit', body, {
    signal, timeout: 120000, headers: {'Content-Type': 'multipart/form-data'},
  });
  const data = response?.data;
  const invoice = data?.invoice;
  if (!response?.success || !Array.isArray(invoice?.items)) {
    throw new BackendReply(replyText(response?.message) || 'Could not update this draft.');
  }
  // Match each old line at most once. Never copy a replaced product’s batch.
  const remaining = [...draft.items];
  // A voice edit returns the replacement invoice. Include separately reported
  // additions once, without reintroducing deleted lines from the old draft.
  const pending = Array.isArray(data.pendingItems) ? data.pendingItems : [];
  const lines = saleLines(invoice.items, {
    newProducts: Array.isArray(data.newProducts)
      ? data.newProducts.filter(entry => entry && !remaining.some(old =>
          salesProductId(entry) ? salesProductId(entry) === salesProductId(old)
            : entry.name === old.name))
      : [],
    unresolved: pending,
  });
  applySpokenRates(lines, data);
  const items = lines.map(row => {
    const product = salesProductId({product: row?.product, productId: row?.productId}) || null;
    const qty = Number(row?.quantity ?? row?.qty);
    const returnedPrice = row?.sellingPrice ?? row?.price;
    const discount = Number(row?.discount ?? row?.discountPrice ?? 0);
    if (!row?.name || !(qty > 0) || !Number.isFinite(qty) ||
        returnedPrice == null || !Number.isFinite(Number(returnedPrice)) || Number(returnedPrice) < 0 ||
        !Number.isFinite(discount) || discount < 0) {
      throw new DraftError('The edit returned an incomplete item. Please try again.');
    }
    const index = remaining.findIndex(old =>
      (product ? salesProductId(old) === product : !salesProductId(old) && old.name === row.name) &&
      (!row.batchNo || old.batchNo === row.batchNo));
    const previous = index < 0 ? {} : remaining.splice(index, 1)[0];
    const keepRate = previous.voiceRate != null &&
      Number(previous.sellingPrice) === previous.voiceRate &&
      Number(returnedPrice) === previous.catalogueRate && row.voiceRate == null;
    const price = keepRate ? previous.voiceRate : Number(returnedPrice);
    return {
      ...previous, ...row, product, productId: product, qty, quantity: qty,
      ...(previous.voiceRate != null && !keepRate && row.voiceRate == null &&
        price !== previous.voiceRate && {voiceRate: null, catalogueRate: null}),
      price, sellingPrice: !keepRate && row.sellingPrice === '' ? '' : price, discount, discountPrice: discount,
      isNewProduct: row.isNewProduct ?? previous.isNewProduct ?? !product,
    };
  });
  return {
    ...invoice, items, voiceEdit: true, transcript: data.transcript,
    stockIssues: data.stockIssues || [], warnings: data.warnings || [],
    newProducts: data.newProducts || [], pendingItems: data.pendingItems || [],
    aiBilling: data.aiBilling, meta: data.meta,
  };
}

export async function parseVoiceInvoice(api, uri, signal, purchase = false, allowPartial = false, batchManaged = false) {
  if (!uri?.startsWith('file://'))
    throw new DraftError('Record your bill first.');
  const body = new FormData();
  body.append('audio', { uri, name: 'invoice.m4a', type: 'audio/mp4' });
  if (!purchase && allowPartial) {
    body.append('billingSource', 'voice');
    body.append('allowNegativeStock', batchManaged ? 'false' : 'true');
    if (batchManaged) body.append('autoSaveNewProducts', 'false');
  }
  const response = await api.post(
    endpoint(api, purchase, 'voice-parse'),
    body,
    {
      signal,
      timeout: 120000,
      headers: { 'Content-Type': 'multipart/form-data' },
    },
  );
  return invoiceDraft(response, false, purchase, allowPartial);
}

export function imageInvoiceError(error) {
  const status = error?.response?.status;
  if (status === 413)
    return 'The photo is too large. Choose a smaller image from Gallery.';
  if (status === 415)
    return 'Unsupported photo format. Choose a JPEG or PNG from Gallery.';
  if (error instanceof DraftError && /8 MB|WebP/.test(error.message))
    return error.message;
  const reply = backendInvoiceError(error);
  if (reply) return reply;
  if (status && ![401, 403, 429].includes(status))
    return (
      'The image service returned HTTP ' +
      status +
      '. Try again or choose another photo.'
    );
  if (!status && !error?.code && !(error instanceof DraftError))
    return 'Could not read the image or invoice response. Retake the photo or choose one from Gallery.';
  return voiceInvoiceError(error);
}

export async function parseImageInvoice(api, asset, signal, purchase = false, allowPartial = false, batchManaged = false) {
  if (asset?.type && !/^image\/(jpe?g|png|webp|heic)$/i.test(asset.type))
    throw new DraftError('Choose a JPEG, PNG, WebP or HEIC image.');
  if (asset?.fileSize > 8 * 1024 * 1024)
    throw new DraftError('Choose an image up to 8 MB.');
  if (!asset?.uri || !asset.type?.startsWith('image/') || asset.fileSize === 0)
    throw new DraftError('Choose a readable photo.');
  const body = new FormData();
  body.append('image', {
    uri: asset.uri,
    name: asset.fileName || 'invoice.' + asset.type.split('/')[1],
    type: asset.type,
  });
  if (!purchase && allowPartial) {
    body.append('billingSource', 'image');
    body.append('allowNegativeStock', batchManaged ? 'false' : 'true');
    if (batchManaged) body.append('autoSaveNewProducts', 'false');
  }
  const response = await api.post(
    endpoint(api, purchase, 'image-parse'),
    body,
    {
      signal,
      timeout: 120000,
      headers: { 'Content-Type': 'multipart/form-data' },
    },
  );
  return invoiceDraft(response, true, purchase, allowPartial);
}

// Some successful parses return catalogue additions or unmatched lines separately.
function saleLines(lines, data) {
  const additions = Array.isArray(data.newProducts) ? data.newProducts : [];
  const nameKey = row =>
    String(row?.name || '')
      .trim()
      .toLowerCase();
  const matches = (a, b) => {
    const left = salesProductId(a);
    const right = salesProductId(b);
    return left && right
      ? left === right
      : !!nameKey(a) && nameKey(a) === nameKey(b);
  };
  const result = lines.map(row => {
    if (!row) return row;
    const added = additions.find(entry => entry && matches(row, entry));
    if (!added && salesProductId(row) && !row.isNewProduct) return row;
    return {
      ...row,
      ...(added?.type === 'service' && {type: 'service'}),
      productId:
        row.productId || row.product || added?.productId || added?.product,
      isNewProduct: true,
      sellingPrice: row.sellingPrice ?? row.price ?? added?.price ?? '',
    };
  });
  const missing = Array.isArray(data.questions)
    ? data.questions
        .filter(q => q?.type === 'not_found')
        .map(q => ({ ...q, name: q.spoken || q.name }))
    : [];
  const unresolved = Array.isArray(data.unresolved)
    ? data.unresolved.filter(row => row?.name)
    : [];
  const parsed = !lines.length && Array.isArray(data.lines) ? data.lines : [];
  const issues = Array.isArray(data.stockIssues)
    ? data.stockIssues.filter(issue => issue?.productId).map(issue => ({
        ...issue,
        quantity: issue.requested,
      }))
    : [];
  for (const row of [...additions, ...parsed, ...issues, ...missing, ...unresolved]) {
    if (
      !nameKey(row) ||
      !(Number(row.quantity ?? row.qty) > 0) ||
      result.some(item => item && matches(item, row))
    )
      continue;
    result.push({
      ...(row.type === 'service' && {type: 'service'}),
      productId: row.productId || row.product || null,
      name: row.name.trim(),
      unit: row.unit || '',
      hsn: row.hsn || '',
      quantity: row.quantity ?? row.qty,
      sellingPrice: row.sellingPrice ?? row.price ?? '',
      gstRate: row.gstRate ?? 0,
      isTaxInclusive: row.isTaxInclusive === true,
      isNewProduct: row.isNewProduct !== false,
    });
  }
  for (const item of result) {
    if (!item) continue;
    const issue = issues.find(entry => matches(item, entry));
    if (issue?.available != null && Number.isFinite(Number(issue.available))) {
      item.currentStock = Number(issue.available);
    }
  }
  return result;
}

// Only recover explicitly priced lines. Pack weight describes the product,
// while the count after "packet" is the quantity being sold.
function recoverSaleLines(transcript) {
  if (typeof transcript !== 'string') return [];
  const counts = { ekta: 1, duto: 2, duita: 2, tinte: 3, tinta: 3 };
  const units = { kg: 'Kilogram', gm: 'Gram', g: 'Gram', piece: 'Piece', pieces: 'Piece', packet: 'Piece', packets: 'Piece' };
  const rows = [];
  let rest = transcript.toLowerCase().trim();
  while (rest) {
    const match = /^([a-z]+(?:\s+[a-z]+){0,5}?)\s+(?:(\d+(?:\.\d+)?\s*(?:gm|g|kg|ml))\s+(?:er\s+)?packets?\s+)?(\d+(?:\.\d+)?|ekta|duto|duita|tinte|tinta)\s*(kg|gm|g|pieces?|packets?)?\s+(\d+(?:\.\d+)?)\s+(?:taka|rupees?)\s+(?:kore|each)\b/.exec(rest);
    if (!match) break;
    const [phrase, name, pack, count, unit, price] = match;
    const quantity = counts[count] ?? Number(count);
    if (!(quantity > 0) || (pack && unit)) return [];
    rows.push({
      name: pack ? name + ' ' + pack : name,
      quantity,
      unit: units[unit] || 'Piece',
      sellingPrice: Number(price),
      isNewProduct: true,
    });
    rest = rest.slice(phrase.length).replace(/^[\s,.]+/, '');
  }
  return rows;
}

// Match complete clauses so "tea" cannot pick up the price of "green tea".
function namedUnitRate(clauses, name, quantity, allowPlural) {
  const rates = [];
  for (let clause of clauses) {
    clause = clause.trim().replace(/[.!।]$/, '').trim();
    const prefix = /^(\d+(?:\.\d+)?)\s+(?:(?:pieces?|pcs?|packets?|boxes|kg|টা|টি)\s+)?/.exec(clause);
    if (!clause.startsWith(name + ' ') && prefix && Number(prefix[1]) === quantity) {
      clause = clause.slice(prefix[0].length);
    }
    const label = allowPlural && clause.startsWith(name + 's ') ? name + 's' : name;
    if (!clause.startsWith(label + ' ')) continue;
    let tail = clause.slice(label.length).trim();
    const count = /^(\d+(?:\.\d+)?)\s*(?:pieces?|pcs?|packets?|boxes|kg|টা|টি)?\s+(?=at\b|@|₹|\d)/.exec(tail);
    if (count) {
      if (Number(count[1]) !== quantity) continue;
      tail = tail.slice(count[0].length);
    }
    const marked = /^(?:at\s+|@\s*|(?:price|rate|দাম|রেট)\s+(?:(?:to|is)\s+)?)(?:rs\.?\s*|₹\s*)?(\d+(?:\.\d+)?)\s*(?:rs\.?|rupees?|taka|টাকা)?\s*(?:each|kore|করে|per piece)?$/.exec(tail);
    const each = /^(?:rs\.?\s*|₹\s*)?(\d+(?:\.\d+)?)\s*(?:rs\.?|rupees?|taka|টাকা)?\s*(?:each|kore|করে|per piece)$/.exec(tail);
    if (marked || each) rates.push((marked || each)[1]);
  }
  return rates.length === 1 ? rates[0] : undefined;
}

// Rates belong to this invoice only. Never infer a unit rate from a bill total.
function applySpokenRates(lines, data) {
  const key = row => String(row?.name || '').trim().toLowerCase();
  const parsed = Array.isArray(data.lines) ? data.lines : [];
  const speech = recoverSaleLines(data.transcript);
  const clauses = String(data.transcript || '').toLowerCase()
    .replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - 0x09e6))
    .split(/[,;\n]|\s+(?:and|আর|এবং)\s+/)
    .map(value => value.replace(/\s+/g, ' '));
  lines.forEach((row, index) => {
    const name = key(row);
    if (!name || lines.filter(line => key(line) === name).length !== 1) return;
    const matches = entry => {
      const id = salesProductId(row);
      const other = entry?.productId || entry?.product;
      return id && other ? id === other : key(entry) === name;
    };
    const candidates = parsed.filter(matches);
    const explicit = speech.filter(matches);
    let rate = row.spokenPrice;
    if (rate == null && candidates.length === 1) {
      rate = candidates[0].spokenPrice;
    }
    if (rate == null && explicit.length === 1 &&
        explicit[0].quantity === Number(row.quantity)) {
      rate = explicit[0].sellingPrice;
    }
    const plural = /[a-z]$/.test(name) && !lines.some(line => key(line) === name + 's');
    rate ??= namedUnitRate(clauses, name, Number(row.quantity ?? row.qty), plural);
    if (rate == null && candidates.length === 1) rate = candidates[0].price;
    if (rate == null || !/^\d+(?:\.\d+)?$/.test(String(rate)) ||
        !Number.isFinite(Number(rate))) return;
    lines[index] = {...row, catalogueRate: Number(row.sellingPrice),
      voiceRate: Number(rate), sellingPrice: Number(rate), price: Number(rate)};
  });
}

function invoiceDraft(response, image, purchase, allowPartial) {
  const review = allowPartial && !purchase;
  const data = response?.data || {};
  const warnings = Array.isArray(data?.warnings)
    ? data.warnings.map(w => replyText(w?.message || w)).filter(Boolean)
    : [];
  const invoice = purchase ? data?.purchase : data?.invoice ?? (review ? {} : null);
  if (!response?.success || !invoice) {
    const message = replyText(response?.message);
    if (!response?.success && message) throw new BackendReply(message);
    throw new DraftError('Could not prepare a draft. Please try again.');
  }
  const unresolved = (
    Array.isArray(data.unresolved) ? data.unresolved : []
  ).map(entry =>
    typeof entry === 'string'
      ? entry
      : entry?.message ||
        [entry?.name || entry?.text, entry?.reason]
          .filter(Boolean)
          .join(': ') ||
        'Unknown item',
  );
  if (!review && !Array.isArray(invoice.items)) {
    throw new DraftError(
      'The server returned an incomplete draft. Please retry.',
    );
  }
  const lines = purchase ? invoice.items : saleLines(Array.isArray(invoice.items) ? invoice.items : [], data);
  if (!purchase && !image) applySpokenRates(lines, data);
  let recovered = false;
  if (!lines.length && review && !image && !data.questions?.length) {
    lines.push(...recoverSaleLines(data.transcript));
    recovered = lines.length > 0;
  }
  if (review) {
    for (const q of Array.isArray(data.questions) ? data.questions : []) {
      const question = replyText(q?.question || q?.speak);
      if (question) warnings.push(question);
    }
    for (let index = lines.length - 1; index >= 0; index--) {
      const row = lines[index];
      if (!row?.name || !(Number(row.quantity) > 0) || !Number.isFinite(Number(row.quantity))) {
        warnings.push((row?.name || 'Item ' + (index + 1)) + ' needs a name or quantity. Add it manually.');
        lines.splice(index, 1);
      } else if (row.sellingPrice == null || row.sellingPrice === '' || !Number.isFinite(Number(row.sellingPrice)) || Number(row.sellingPrice) < 0) {
        warnings.push(row.name + ' needs a selling price.');
        lines[index] = {...row, sellingPrice: ''};
      }
    }
    if (!lines.length) warnings.push('No bill lines returned. Add the items below.');
  }
  if (!lines.length && !review) {
    const questions = Array.isArray(data.questions) ? data.questions : [];
    const reason = [
      ...questions.map(q => q?.question || q?.speak),
      ...unresolved,
      ...warnings,
    ]
      .map(replyText)
      .find(Boolean);
    const raw = image ? data.extractedText : data.transcript;
    const excerpt =
      typeof raw === 'string' ? replyText(raw.trim().slice(0, 120)) : '';
    const message =
      reason ||
      (excerpt
        ? (image ? 'Read' : 'Heard') +
          ' “' +
          excerpt +
          '”. No items returned. Try one item and quantity at a time.'
        : image
        ? 'No items returned. Try a clearer photo of the item names and quantities.'
        : 'No items returned. Record again and say one item and quantity, like “Two notebooks”.');
    const error = reason ? new BackendReply(message) : new DraftError(message);
    error.code = 'empty_draft';
    error.feedback = {
      reason,
      excerpt: excerpt && raw.trim().length > 120 ? excerpt + '…' : excerpt,
    };
    throw error;
  }
  const items = lines.map(item => {
    const qty = Number(item?.quantity);
    const rawPrice = purchase ? item?.rate : item?.sellingPrice;
    const price = Number(rawPrice);
    const product =
      item?.isNewProduct === true && !item.product && !item.productId
        ? null
        : salesProductId(item);
    if (
      (!product && (purchase || item?.isNewProduct !== true)) ||
      !item?.name ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      rawPrice == null ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      throw new DraftError(
        'An item is incomplete. Check the name, quantity and price.',
      );
    }
    return {
      ...item,
      product,
      qty,
      price,
      ...(purchase
        ? {
            _id: product,
            productId: product,
            costPrice: price,
            rate: price,
            purchaseGstRate: Number(item.gstRate || 0),
            sellingPrice: Number(item.sellingPrice ?? 0),
            isPurchaseTaxInclusive: !!item.isPurchaseTaxInclusive,
            purchaseDiscountType: item.purchaseDiscountPercentage
              ? 'percentage'
              : 'amount',
          }
        : { sellingPrice: rawPrice === '' ? '' : price }),
      discountPrice: Number(item.discount ?? 0),
    };
  });
  const key = purchase ? 'vendor' : 'customer';
  const party = data[key];
  const meta = data.meta || {};
  const fields = {};
  for (const suffix of ['Name', 'Mobile', 'Address', 'State', 'GstNumber']) {
    const field = key + suffix;
    fields[field] =
      invoice[field] ||
      meta[field] ||
      party?.[suffix[0].toLowerCase() + suffix.slice(1)] ||
      '';
  }
  return {
    ...invoice,
    ...fields,
    ...(review ? {stockIssues: Array.isArray(data.stockIssues) ? data.stockIssues : []} : {}),
    ...(recovered ? { recoveredFromSpeech: true } : {}),
    [key]:
      invoice[key]?._id ||
      invoice[key]?.id ||
      invoice[key] ||
      meta[key + 'Id'] ||
      party?.id ||
      null,
    invoiceNumber: invoice.invoiceNumber || meta.billNumber,
    paymentMethod: invoice.paymentMethod || meta.paymentMethod || 'cash',
    party,
    meta,
    aiBilling: data.aiBilling,
    items,
    unresolved,
    warnings,
    ...(image
      ? { fromImage: true, extractedText: data.extractedText || '' }
      : {}),
    transcript:
      typeof data.transcript === 'string' ? data.transcript.trim() : '',
    newProducts: Array.isArray(data.newProducts) ? data.newProducts : [],
  };
}

export function voiceSummary(draft) {
  const money = value => '₹' + Number(value ?? 0).toFixed(2);
  return [
    draft.extractedText || draft.transcript,
    ...(draft.warnings || []),
    draft.unresolved.length
      ? 'Not matched • ' + draft.unresolved.join(', ') + '\n'
      : '',
    ...draft.items.map(
      i =>
        i.name +
        ' • ' +
        i.qty +
        ' ' +
        (i.unit || '') +
        ' × ' +
        money(i.sellingPrice) +
        ' = ' +
        money(i.total),
    ),
    '\nSubtotal  ' + money(draft.subTotal),
    (draft.isIgst ? 'IGST' : 'GST') + '  ' + money(draft.gstTotal),
    'Discount  ' + money(draft.discountTotal),
    'Round off  ' + money(draft.roundOff),
    'Total  ' + money(draft.grandTotal),
    'Paid  ' +
      money(draft.amountPaid) +
      ' • ' +
      (draft.paymentMethod || 'cash'),
    'Due  ' + money(draft.amountDue),
    '\nThese are the original draft results. Review the current invoice totals before saving.',
  ]
    .filter(Boolean)
    .join('\n');
}
