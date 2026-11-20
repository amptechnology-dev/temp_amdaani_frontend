export function buildStoreSession(data) {
  if (!data?.user || !data?.tokens?.accessToken || !data?.tokens?.refreshToken) {
    throw new Error('Incomplete login response. Please try again.');
  }
  return {
    isAuthenticated: true,
    user: {
      ...data.user,
      store: data.store || data.user.store,
      role: data.role || data.user.role,
    },
    accessToken: data.tokens.accessToken,
    refreshToken: data.tokens.refreshToken,
    tempToken: null,
    storeSelectionToken: null,
  };
}
