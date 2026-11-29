const KEY = 'iplAuctionDisplayName';
export function getDisplayName() {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export function saveDisplayName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (name.length < 2) throw new Error('Name must be at least 2 characters.');
  try { localStorage.setItem(KEY, name); } catch { throw new Error('Browser storage is unavailable.'); }
  return name;
}
