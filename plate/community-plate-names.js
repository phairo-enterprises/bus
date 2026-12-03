// Prices are denominated in mined Gravy Globs. An excerpt choice is always free.
export const COMMUNITY_HANDLE_FEE = 1;
export function communityName(value) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFKC').trim();
  return name && name.length <= 64 && !/[\u0000-\u001f\u007f]/u.test(name) ? name : null;
}
export const communityNameKey = name => name.toLowerCase();
