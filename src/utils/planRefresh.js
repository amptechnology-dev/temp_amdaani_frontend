export const beginPlanRefresh = (previous, storeId) =>
  previous.storeId === storeId && previous.status === 'active'
    ? previous
    : { storeId, status: 'loading' };
