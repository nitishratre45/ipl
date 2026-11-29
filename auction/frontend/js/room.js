import { api } from './services/api.js';
const code = new URLSearchParams(location.search).get('code');
const title = document.querySelector('#room-title');
const status = document.querySelector('#room-status');
const detail = document.querySelector('#room-detail');
if (!code) { title.textContent='Room not found'; status.textContent='Missing room code.'; }
else {
  try {
    const data = await api(`/api/rooms/${encodeURIComponent(code)}`);
    title.textContent = data.room.name;
    status.textContent = `Room ${data.room.code} · ${data.room.status} · ${data.room.memberCount}/10 managers`;
    detail.textContent = 'Franchise selection and live auction UI are the next game modules.';
  } catch(error) { status.textContent=error.message; detail.textContent='Could not load this room.'; }
}
