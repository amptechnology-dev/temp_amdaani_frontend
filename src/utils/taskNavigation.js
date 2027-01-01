// A removed task gets a new native ID; never restore another user's/store's routes.
export const restoreTaskNavigation = (snapshot, session) => {
  if (!snapshot || !session.taskSessionId || !session.userId || !session.storeId) return undefined;
  if (snapshot.taskSessionId !== session.taskSessionId || snapshot.userId !== session.userId || snapshot.storeId !== session.storeId) return undefined;
  return Array.isArray(snapshot.state?.routes) && snapshot.state.routes.length ? snapshot.state : undefined;
};
