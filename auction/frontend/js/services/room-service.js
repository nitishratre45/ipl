import { api } from './api.js';
export async function listRooms(visibility='public') {
  const result = await api('/api/rooms?visibility=' + encodeURIComponent(visibility));
  return result.rooms || [];
}
export async function createRoom(input) {
  return api('/api/rooms', {method:'POST', body:JSON.stringify(input)});
}
export async function joinRoom(code, displayName) {
  return api('/api/rooms/' + encodeURIComponent(code) + '/join', {method:'POST',body:JSON.stringify({displayName})});
}
\nexport async function selectFranchise(code, userId, franchiseId) {\n  return api('/api/rooms/' + encodeURIComponent(code) + '/franchise', {method:'POST',body:JSON.stringify({userId,franchiseId})});\n}\n