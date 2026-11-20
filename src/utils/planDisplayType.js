// Compatibility for the two existing top-up products returned as regular plans.
// This only controls presentation; preserve the server's plan type and payment ID.
const legacyTopUpNames = new Set(['topup lite', 'topup pro']);

export const getPlanDisplayType = plan => {
  const type = String(plan?.planType || '').trim().toLowerCase();
  const name = String(plan?.name || '').trim().toLowerCase();
  if (type === 'topup' || legacyTopUpNames.has(name)) return 'topup';
  return type || 'regular';
};
