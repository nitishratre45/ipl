import { api } from './services/api.js';
import { getDisplayName } from './services/profile.js';
import { selectFranchise } from './services/room-service.js';

const params = new URLSearchParams(location.search);
const code = params.get('code');
const title = document.querySelector('#room-title');
const status = document.querySelector('#room-status');
const list = document.querySelector('#manager-list');
const codeLabel = document.querySelector('#room-code');
const grid = document.querySelector('#franchise-grid');
const message = document.querySelector('#franchise-message');
const saveButton = document.querySelector('#save-franchise');
const userId = code ? localStorage.getItem('ipl-room-user:' + code) : null;
let franchises = [];
let roomData = null;
let selected = '';
let saving = false;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function renderManagers(members=[]) {
  if (!members.length) {
    list.innerHTML = '<div class="loading-card">No managers have joined yet.</div>';
    return;
  }
  list.innerHTML = members.map((member,index) => {
    const mine = userId ? member.userId === userId : getDisplayName() && member.displayName === getDisplayName();
    const franchise = franchises.find(f => f.id === member.franchiseId);
    return '<article class="manager-item ' + (mine ? 'is-you' : '') + '"><div class="manager-avatar">' + esc((member.displayName || 'M').trim().charAt(0).toUpperCase()) + '</div><div class="manager-details"><div class="manager-name-line"><span class="manager-number">' + String(index+1).padStart(2,'0') + '</span><strong>' + esc(member.displayName || 'Manager') + '</strong>' + (mine ? '<span class="you-tag">YOU</span>' : '') + '</div><span class="manager-franchise">' + esc(franchise?.name || (member.franchiseId || 'Franchise not selected')) + '</span></div><span class="manager-seat-state">' + (member.franchiseId ? 'TEAM PICKED' : 'PENDING') + '</span></article>';
  }).join('');
}

function renderFranchises() {
  if (!grid) return;
  const members = roomData?.members || [];
  const taken = new Map(members.filter(m => m.franchiseId).map(m => [m.franchiseId,m]));
  const mine = members.find(m => userId && m.userId === userId);
  if (mine?.franchiseId && !selected) selected = mine.franchiseId;
  grid.innerHTML = franchises.map(team => {
    const holder = taken.get(team.id);
    const isMine = holder && userId && holder.userId === userId;
    const unavailable = Boolean(holder && !isMine);
    const active = selected === team.id;
    return '<button type="button" class="franchise-option ' + (active ? 'selected ' : '') + (unavailable ? 'taken' : '') + '" data-franchise="' + team.id + '" ' + (unavailable || saving ? 'disabled' : '') + ' aria-pressed="' + active + '">' +
      '<span class="franchise-code">' + team.id + '</span><span class="franchise-name">' + esc(team.name) + '</span>' +
      '<span class="franchise-state">' + (isMine ? 'YOUR TEAM' : unavailable ? 'TAKEN' : 'AVAILABLE') + '</span></button>';
  }).join('');
  saveButton.disabled = !selected || saving || Boolean(mine?.franchiseId === selected);
  if (mine?.franchiseId) message.textContent = 'Your current franchise: ' + (franchises.find(f=>f.id===mine.franchiseId)?.name || mine.franchiseId) + '. You can change it until the auction starts.';
  else message.textContent = selected ? 'Selected: ' + (franchises.find(f=>f.id===selected)?.name || selected) : 'Choose one available franchise.';
}

async function loadRoom() {
  if (!code) throw new Error('Missing room code. Return to rooms and join again.');
  const data = await api('/api/rooms/' + encodeURIComponent(code));
  const room = data.room;
  if (!room) throw new Error('Room details were not returned by the server.');
  roomData = room;
  title.textContent = room.name || 'Auction room';
  codeLabel.textContent = room.code || code;
  status.textContent = (room.status || 'Waiting').toUpperCase() + '  /  ' + Number(room.memberCount || 0) + ' OF 10 MANAGERS';
  renderManagers(room.members || []);\n  const rosterHint = document.querySelector('#roster-hint');\n  if (rosterHint) rosterHint.textContent = 'Each manager gets one seat. A franchise can only be assigned once in this room.';
  renderFranchises();
}

grid?.addEventListener('click', event => {
  const button = event.target.closest('[data-franchise]');
  if (!button || button.disabled || saving) return;
  selected = button.dataset.franchise;
  renderFranchises();
});

saveButton?.addEventListener('click', async () => {
  if (!userId) {
    message.textContent = 'Your room session is missing. Return to Rooms and join this room again.';
    return;
  }
  if (!selected || saving) return;
  saving = true;
  saveButton.textContent = 'Saving…';
  renderFranchises();
  try {
    await selectFranchise(code,userId,selected);
    message.textContent = 'Franchise saved successfully!';
    await loadRoom();
  } catch (error) {
    message.textContent = error.message || 'Could not save franchise.';
  } finally {
    saving = false;
    saveButton.textContent = 'Confirm franchise';
    renderFranchises();
  }
});

if (!code) {
  title.textContent = 'Room not found';
  status.textContent = 'Missing room code.';
  list.textContent = 'Go back to the rooms page and join a room.';
} else {
  try {
    const response = await fetch('/data/franchises.json');
    if (!response.ok) throw new Error('Could not load franchise list.');
    franchises = await response.json();
    await loadRoom();
    window.setInterval(() => loadRoom().catch(() => {
      status.textContent = 'Connection interrupted. Retrying on the next refresh…';
    }), 10000);
  } catch (error) {
    title.textContent = 'Could not open room';
    status.textContent = error.message;
    list.textContent = 'The room service may be offline or the room code may be invalid.';
    if (grid) grid.textContent = error.message;
  }
}
