const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRoomCode() {
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');
}
export function normalizeRoomName(value) {
  const name=String(value||'').trim().replace(/\s+/g,' ').slice(0,32);
  if (name.length<3) throw Object.assign(new Error('Room name must be at least 3 characters'),{status:400});
  return name;
}
