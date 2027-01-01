import { permissions } from '../context/AuthContext';
const tabs = ['Dashboard', 'Invoice', 'Item', 'Menu'];
const reports = [
  'GstReport',
  'SalesReport',
  'PurchaseReport',
  'Report',
  'ProfitLossReport',
  'StockReport',
  'ExpiryReport',
  'BatchStockReport',
  'ProductReport',
  'ProductWiseSalesReport',
  'ExpenseHeadReport',
  'SundryDebtorsReport',
  'SundryCreditorsReport',
  'CancelledSalesReport',
  'CancelledPurchaseReport',
];
const pages = [
  ...tabs,
  ...reports,
  'NewSale',
  'Purchase',
  'PartyList',
  'Orders',
  'Quotations',
  'Transactions',
  'Settings',
  'AIWallet',
  'Pricings',
  'Help',
  'Itemlist',
  'Expenses',
  'AddItem',
  'AddParty',
  'NewOrder',
  'PrintPreference',
];
export const allowed = option => pages.includes(option?.screen);

export function openDestination(
  option,
  { navigation, planStatus, hasPermission, setMessage, agent = false },
) {
  if (!allowed(option)) {
    setMessage('Try another page name.');
    return;
  }
  const { screen, params } = option;
  const permission = reports.includes(screen)
    ? permissions.CAN_SEE_REPORTS
    : {
        NewSale: permissions.CAN_CREATE_INVOICES,
        Purchase: permissions.CAN_CREATE_PURCHASES,
        Invoice: permissions.CAN_VIEW_INVOICES,
        Transactions: params?.purchase
          ? permissions.CAN_VIEW_PURCHASES
          : permissions.CAN_VIEW_INVOICES,
        Settings: permissions.CAN_MANAGE_SETTINGS,
        AddItem: permissions.CAN_MANAGE_PRODUCTS,
      }[screen];
  if (permission && !hasPermission(permission)) {
    setMessage('You do not have access to this page.');
    return;
  }
  if (
    (option.requiresPlan ||
      reports.includes(screen) ||
      screen === 'Purchase') &&
    planStatus !== 'active'
  ) {
    if (planStatus === 'none') navigation.navigate('Pricings');
    else setMessage('Could not confirm your plan. Please retry.');
    return;
  }
  if (tabs.includes(screen)) {
    navigation.navigate('MainTabs', { screen });
    return true;
  }
  const safe = {};
  if (reports.includes(screen)) {
    for (const key of ['period', 'from', 'to'])
      if (typeof params?.[key] === 'string') safe[key] = params[key];
  }
  if (screen === 'Transactions') safe.purchase = params?.purchase === true;
  if (agent) navigation.navigate(screen, safe);
  else navigation.replace(screen, safe);
  return true;
}
