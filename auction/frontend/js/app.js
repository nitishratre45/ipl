import { listRooms, createRoom, joinRoom } from './services/room-service.js';
import { getDisplayName, saveDisplayName } from './services/profile.js';

const list = document.querySelector('#room-list');
const note = document.querySelector('#room-note');
const dialog = document.querySelector('#room-dialog');
const form = document.querySelector('#create-room-form');
const message = document.querySelector('#form-message');
const profileDialog = document.querySelector('#profile-dialog');
const profileForm = document.querySelector('#profile-form');
const profileInput = document.querySelector('#display-name');
const profileMessage = document.querySelector('#profile-message');
const nameButton = document.querySelector('#manager-name');
let roomFilter = 'public';

function escapeHtml(value='') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function managerName() { return getDisplayName(); }
function requireName() {
  if (managerName()) return true;
  profileMessage.textContent = 'Choose a manager name to continue. Only this name is saved in this browser.';
  profileDialog.showModal();
  return false;
}
function renderName() {
  nameButton.textContent = managerName() ? 'Manager: ' + managerName() : 'Set manager name';
}
function roomCard(room) {
  const count = Math.max(0, Math.min(10, Number(room.memberCount || 0)));
  const full = count >= 10;
  return '<article class="room-card"><div class="room-top"><span class="room-title">' + escapeHtml(room.name || 'IPL Auction Room') + '</span><span class="status">' + (full ? 'FULL' : '● OPEN') + '</span></div><div class="room-meta">Room ' + escapeHtml(room.code) + ' · ' + (room.visibility === 'private' ? 'Private' : 'Public') + ' · ' + escapeHtml(room.status || 'Waiting') + '</div><div class="seats"><span style="width:' + (count*10) + '%"></span></div><div class="room-bottom"><span>' + count + '/10 managers</span><button data-join="' + escapeHtml(room.code) + '" ' + (full ? 'disabled' : '') + '>' + (full ? 'Full' : 'Join room →') + '</button></div></article>';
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
document.querySelector('#create-room').addEventListener('click', () => { if (requireName()) { message.textContent=''; dialog.showModal(); } });
nameButton.addEventListener('click', () => { profileInput.value = managerName(); profileMessage.textContent=''; profileDialog.showModal(); });
profileForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    saveDisplayName(profileInput.value);
    renderName();
    profileDialog.close();
  } catch (error) { profileMessage.textContent = error.message; }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!requireName()) return;
  const data = new FormData(form);
  try {
    const room = await createRoom({name:data.get('name'),visibility:data.get('visibility')});
    const membership = await joinRoom(room.code, managerName());
    localStorage.setItem('ipl-room-user:' + room.code, membership.userId);
    window.location.href = '/room.html?code=' + encodeURIComponent(room.code);
  } catch(error) { message.textContent = error.message; }
});
list.addEventListener('click', async event => {
  const button = event.target.closest('[data-join]');
  if (!button) return;
  if (!requireName()) return;
  try {
    const room = await joinRoom(button.dataset.join, managerName());
    localStorage.setItem('ipl-room-user:' + room.code, room.userId);
    window.location.href = '/room.html?code=' + encodeURIComponent(room.code);
  } catch(error) { note.textContent = error.message; }
});
renderName();
if (!managerName()) { profileMessage.textContent='Choose a manager name to continue. Only this name is saved in this browser.'; profileDialog.showModal(); }
refreshRooms();
