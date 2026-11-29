import { api } from './services/api.js';
import { getDisplayName } from './services/profile.js';

const params = new URLSearchParams(location.search);
const code = params.get('code');
const title = document.querySelector('#room-title');
const status = document.querySelector('#room-status');
const list = document.querySelector('#manager-list');
const codeLabel = document.querySelector('#room-code');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function renderManagers(members=[]) {
  if (!members.length) {
    list.innerHTML = '<div class="loading-card">No managers have joined yet.</div>';
    return;
  }
  list.innerHTML = members.map((member,index) => {
    const mine = getDisplayName() && member.displayName === getDisplayName();
    return '<div class="manager-item"><strong>' + String(index+1).padStart(2,'0') + ' · ' + esc(member.displayName || 'Manager') + (mine ? ' <span>(You)</span>' : '') + '</strong><span>' + esc(member.franchiseId || 'Franchise not selected') + '</span></div>';
  }).join('');
}

async function loadRoom() {
  if (!code) throw new Error('Missing room code. Return to rooms and join again.');
  const data = await api('/api/rooms/' + encodeURIComponent(code));
  const room = data.room;
  if (!room) throw new Error('Room details were not returned by the server.');
  title.textContent = room.name || 'Auction room';
  codeLabel.textContent = room.code || code;
  status.textContent = (room.status || 'Waiting') + ' · ' + Number(room.memberCount || 0) + '/10 managers';
  renderManagers(room.members || []);
}

if (!code) {
  title.textContent = 'Room not found';
  status.textContent = 'Missing room code.';
  list.textContent = 'Go back to the rooms page and join a room.';
} else {
  try {
    await loadRoom();
    // Refresh the roster while this page is open. This does not start bidding.
    window.setInterval(() => loadRoom().catch(() => {
      status.textContent = 'Connection interrupted. Retrying on the next refresh…';
    }), 10000);
  } catch (error) {
    title.textContent = 'Could not open room';
    status.textContent = error.message;
    list.textContent = 'The room service may be offline or the room code may be invalid.';
  }
}