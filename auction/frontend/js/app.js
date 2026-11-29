import { listRooms, createRoom, joinRoom } from './services/room-service.js';

const list = document.querySelector('#room-list');
const note = document.querySelector('#room-note');
const dialog = document.querySelector('#room-dialog');
const form = document.querySelector('#create-room-form');
const message = document.querySelector('#form-message');
let roomFilter = 'public';

function escapeHtml(value='') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function roomCard(room) {
  const count = Math.max(0, Math.min(10, Number(room.memberCount || 0)));
  const full = count >= 10;
  return `<article class="room-card">
    <div class="room-top"><span class="room-title">${escapeHtml(room.name || 'IPL Auction Room')}</span><span class="status">${full ? 'FULL' : '● OPEN'}</span></div>
    <div class="room-meta">Room ${escapeHtml(room.code)} · ${room.visibility === 'private' ? 'Private' : 'Public'} · ${escapeHtml(room.status || 'Waiting')}</div>
    <div class="seats"><span style="width:${count*10}%"></span></div>
    <div class="room-bottom"><span>${count}/10 managers</span><button data-join="${escapeHtml(room.code)}" ${full ? 'disabled' : ''}>${full ? 'Full' : 'Join room →'}</button></div>
  </article>`;
}

async function refreshRooms() {
  list.innerHTML = '<div class="loading-card">Loading rooms…</div>';
  try {
    const rooms = await listRooms(roomFilter);
    list.innerHTML = rooms.length ? rooms.map(roomCard).join('') : '<div class="loading-card">No rooms yet. Create the first auction room!</div>';
    note.textContent = 'Rooms are independent. Each table has its own 10 managers, franchise picks, bids, purse and squad.';
  } catch (error) {
    list.innerHTML = '<div class="loading-card">Rooms could not be loaded. The Worker may not be deployed yet.</div>';
    note.textContent = error.message;
  }
}

document.querySelectorAll('[data-room-filter]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-room-filter]').forEach(b => b.classList.toggle('active', b === button));
  roomFilter = button.dataset.roomFilter;
  refreshRooms();
}));
document.querySelector('#refresh-rooms').addEventListener('click', refreshRooms);
document.querySelector('#create-room').addEventListener('click', () => { message.textContent=''; dialog.showModal(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  try {
    const room = await createRoom({name:data.get('name'),visibility:data.get('visibility'),password:data.get('password')});
    message.textContent = room.code ? `Room created: ${room.code}` : 'Room created.';
    await refreshRooms();
    if (room.code) window.location.href = `/room.html?code=${encodeURIComponent(room.code)}`;
  } catch(error) { message.textContent = error.message; }
});
list.addEventListener('click', async event => {
  const button = event.target.closest('[data-join]');
  if (!button) return;
  try {
    const room = await joinRoom(button.dataset.join);
    window.location.href = `/room.html?code=${encodeURIComponent(room.code)}`;
  } catch(error) { note.textContent = error.message; }
});
refreshRooms();
