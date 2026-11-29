const rows = document.querySelector('#player-rows');
const count = document.querySelector('#player-count');
const search = document.querySelector('#search');
const price = document.querySelector('#price-filter');
const role = document.querySelector('#role-filter');
let players = [];
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render() {
  const q = search.value.trim().toLowerCase();
  const filtered = players.filter(p =>
    (!q || p.name.toLowerCase().includes(q)) &&
    (!price.value || String(p.basePriceCrore) === price.value) &&
    (!role.value || p.role === role.value)
  );
  count.textContent = filtered.length + ' players shown · ' + players.length + ' players in this published partial dataset';
  rows.innerHTML = filtered.map(p => '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.country) + '</td><td>' + esc(p.role) + '</td><td>₹' + (p.basePriceCrore >= 1 ? p.basePriceCrore + ' Cr' : (p.basePriceLakhs + ' Lakh')) + '</td></tr>').join('') || '<tr><td colspan="4">No matching players.</td></tr>';
}
try {
  const response = await fetch('/data/players/initial-register.json');
  if (!response.ok) throw new Error('Player data unavailable');
  const data = await response.json();
  players = data.players || [];
  render();
  [search,price,role].forEach(el => el.addEventListener('input',render));
} catch (error) { count.textContent = error.message; }
