import { stockWarning } from '../src/utils/stockWarning';

const invoice = { invoiceNumber: 'ATE-2627-197', items: [{ quantity: 4 }] };

test('only explicit confirmation retries the original sale once', () => {
  const retry = jest.fn();
  const dismiss = jest.fn();
  const warning = stockWarning('Insufficient stock', invoice, dismiss, retry);
  expect(retry).not.toHaveBeenCalled();
  const confirm = warning.actions.find(action => action.label === 'Continue anyways');
  confirm.onPress();
  confirm.onPress();
  expect(retry).toHaveBeenCalledTimes(1);
  expect(retry).toHaveBeenCalledWith({...invoice, allowNegativeStock: true});
  expect(invoice.allowNegativeStock).toBeUndefined();
  expect(stockWarning('Insufficient stock', retry.mock.calls[0][0])).toBeNull();
});

test('cancel and unrelated failures never request negative stock', () => {
  const retry = jest.fn();
  const dismiss = jest.fn();
  stockWarning('Insufficient stock', invoice, dismiss, retry).actions[1].onPress();
  expect(dismiss).toHaveBeenCalledTimes(1);
  expect(retry).not.toHaveBeenCalled();
  expect(stockWarning('Network error', invoice)).toBeNull();
});
