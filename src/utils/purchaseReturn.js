import {format, isToday, isYesterday, isThisWeek} from 'date-fns';

export const money = value => '₹' + Number(value ?? 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});
export const stamp = date => date && Number.isFinite(Date.parse(date))
  ? format(new Date(date), 'dd MMM yyyy, hh:mm a') : '—';

export function matchesReturn(row, query, period) {
  const term = query.trim().replace(/^#/, '').toLowerCase();
  if (![row.returnNumber, row.refNumber, row.partyName, row.invoiceNumber, row.vendorName]
    .some(value => String(value ?? '').toLowerCase().includes(term))) return false;
  const date = new Date(row.createdAt);
  if (period === 'Today') return isToday(date);
  if (period === 'Yesterday') return isYesterday(date);
  if (period === 'This week') return isThisWeek(date, {weekStartsOn: 1});
  return true;
}

export function calculateReturn(bill, quantities, reason, type = 'purchase') {
  const items = [];
  let total = 0;
  const errors = {};
  for (const line of bill.lines) {
    const text = quantities[line.itemId] || '';
    if (!text || text === '0') continue;
    const quantity = Number(text);
    if (!/^\d*\.?\d+$/.test(text) || !Number.isFinite(quantity) || quantity <= 0 ||
        !(quantity <= Number(line.returnable)) || !Number.isFinite(Number(line.unitValue))) {
      errors[line.itemId] = 'Enter a quantity above 0, up to ' + line.returnable;
      continue;
    }
    items.push({itemId: line.itemId, quantity, isDamaged: false});
    total += Math.round(quantity * line.unitValue * 100);
  }
  const adjusted = Math.min(total, Math.max(0, Math.round((bill.amountDue || 0) * 100)));
  const valid = items.length && !Object.keys(errors).length && reason.trim();
  return {errors, total: total / 100, adjusted: adjusted / 100, refund: (total - adjusted) / 100,
    payload: valid ? {type, refId:bill._id, items, reason:reason.trim(), refundMethod:'cash'} : null};
}

export async function getSaleBills(api, query, signal) {
  const result = await api.get('/returns/bills?type=sale&q=' + encodeURIComponent(query.trim()), {signal});
  if (!result.success || !Array.isArray(result.data)) throw new Error(result.message || 'Unable to load sales bills');
  return result.data.map(row => ({...row, invoiceNumber: row.number, partyName: row.party}));
}

export async function getPurchaseBills(api, signal) {
  const rows = [];
  for (let page = 1; ; page++) {
    const result = await api.get('/purchase?limit=200&sort=-createdAt&page=' + page, {signal});
    const data = result.data;
    if (!result.success || !Array.isArray(data?.docs)) throw new Error(result.message || 'Unable to load purchases');
    rows.push(...data.docs.filter(row => row.status !== 'cancelled'));
    if (!data.hasNextPage || !data.docs.length || Number(data.page) < page) return rows;
  }
}

const esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function returnNote(note, store) {
  const lines = note.items.map(item => '<tr>' + [item.name,item.hsn,item.quantity,item.unit,money(item.taxableValue),
    item.gstRate + '%',money(item.gstAmount),money(item.total)].map(value => '<td>'+esc(value)+'</td>').join('')+'</tr>').join('');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=760">
  <style>body{font:14px sans-serif;color:#142337;margin:22px}header,.info{display:flex;justify-content:space-between;gap:12px;align-items:center}
  header{border-bottom:2px solid #3168bf;padding:10px 0;font-size:18px}img{width:48px;height:48px;object-fit:contain}
  .info{align-items:stretch;margin:16px 0;gap:0}section{flex:1;border:1px solid #b8cce9;padding:10px;line-height:1.6;overflow-wrap:anywhere}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #b8cce9;padding:7px;text-align:right}th:first-child,td:first-child{text-align:left}
  th,h3{background:#e8f0fc;color:#183763}h3{text-align:right;padding:12px}tr{break-inside:avoid}</style></head><body>
  <header>${/^https?:/.test(store?.logoUrl || '') ? '<img src="'+esc(store.logoUrl)+'">' : ''}<b>${esc(store?.name)}</b><b>${note.type === 'sale' ? 'CREDIT NOTE' : 'DEBIT NOTE'}</b>${esc(note.status).toUpperCase()}</header>
  <div class="info"><section><b>Return ${esc(note.returnNumber)}</b><br>${stamp(note.createdAt)}<br>Bill #${esc(note.refNumber)}<br>${stamp(note.refDate).split(',')[0]}</section>
  <section><b>${note.type === 'sale' ? 'Customer' : 'Supplier'}</b><br>${esc(note.partyName)}<br>${esc(note.partyGst)} ${esc(note.partyState)}<br>Reason: ${esc(note.reason)}</section>
  <section><b>Refund details</b><br>Adjusted in due: ${money(note.dueAdjusted)}<br>Refund: ${money(note.refundAmount)}<br>${esc(note.refundMethod).toUpperCase()}</section></div>
  <table><thead><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Unit</th><th>Taxable</th><th>GST</th><th>GST amount</th><th>Amount</th></tr></thead><tbody>${lines}</tbody></table>
  <h3>GST ${money(note.gstTotal)} &nbsp; · &nbsp; Return total ${money(note.totalAmount)}</h3></body></html>`;
}

export async function cancelReturn(api, row, type = 'purchase') {
  if (!row?._id || row.type !== type || row.status !== 'active')
    throw new Error('Only active returns can be cancelled.');
  const result = await api.put('/returns/' + encodeURIComponent(row._id) + '/cancel');
  if (!result?.success) throw new Error(result?.message || 'Return cancellation failed.');
}
