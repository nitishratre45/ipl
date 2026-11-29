import { api } from './services/api.js';
import { getDisplayName } from './services/profile.js';
const code = new URLSearchParams(location.search).get('code');
const title = document.querySelector('#room-title');
const status = document.querySelector('#room-status');
const list = document.querySelector('#manager-list');
const esc = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if (!code) {
  title.textContent = 'Room not found';
  status.textContent = 'Missing room code.';
} else {
  try {
    const data = await api('/api/rooms/' + encodeURIComponent(code));
    const room = data.room;
    title.textContent = room.name;
    status.textContent = 'Room ' + room.code + ' · ' + room.status + ' · ' + room.memberCount + '/10 managers';
    const managers = room.members || [];
    list.innerHTML = managers.length ? managers.map((m,i) => '<div class="room-bottom"><span>' + (i+1) + '. ' + esc(m.displayName) + '</span><span>' + (m.franchiseId ? esc(m.franchiseId) : 'Choosing team soon') + '</span></div>').join('') : 'No managers yet.';
    if (getDisplayName()) status.textContent += ' · You: ' + getDisplayName();
  } catch (error) {
    status.textContent = error.message;
    list.textContent = 'Could not load room details.';
  }
}
