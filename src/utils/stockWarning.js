export function stockWarning(message, invoice, dismiss, retry) {
  if (invoice.allowNegativeStock || !/insufficient stock/i.test(message)) return null;
  let answered = false;
  function answer(continueSale) {
    if (answered) return;
    answered = true;
    dismiss();
    if (continueSale) return retry({ ...invoice, allowNegativeStock: true });
  }
  return {
    visible: true,
    type: 'warning',
    stacked: true,
    title: 'Insufficient stock',
    message: 'Selling this quantity will take stock below zero. Continue with the sale?',
    actions: [
      { label: 'Continue anyways', mode: 'contained', color: '#1766D6', onPress: () => answer(true) },
      { label: 'Cancel', mode: 'text', color: '#52637B', onPress: () => answer(false) },
    ],
  };
}
