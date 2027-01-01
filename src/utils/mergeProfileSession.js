export const mergeProfileSession = (current, requestedSession, profile) => {
  if (!current?.isAuthenticated ||
      current.user?._id !== requestedSession.user?._id ||
      current.user?.store?._id !== requestedSession.user?.store?._id) {
    return current;
  }
  return { ...current, user: profile };
};
