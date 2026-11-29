const grid=document.querySelector('#team-grid');
const money=n=>'₹'+Number(n).toFixed(2)+' Cr';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
try{
 const [fr,sq]=await Promise.all([fetch('/data/franchises.json').then(r=>{if(!r.ok)throw Error('Franchise data unavailable');return r.json()}),fetch('/data/retained-squads-2027.json').then(r=>{if(!r.ok)throw Error('Retained squad data unavailable');return r.json()})]);
 grid.innerHTML=fr.map(t=>{
  const names=sq.teams[t.id]||[];
  return '<details class="team-card"><summary><div class="team-head"><strong>'+esc(t.name)+'</strong><span>'+esc(t.id)+'</span></div><div class="team-stats"><span><b>'+money(t.purseCrore)+'</b><small>Remaining purse</small></span><span><b>'+t.slots+'</b><small>Open slots</small></span><span><b>'+t.overseasSlots+'</b><small>Overseas slots</small></span></div><div class="hint">'+t.players+' retained · '+t.overseasPlayers+' overseas · View squad ▾</div></summary><div class="squad-list">'+names.map((n,i)=>'<div><span>'+String(i+1).padStart(2,'0')+'</span>'+esc(n)+'</div>').join('')+'</div></details>';
 }).join('');
}catch(e){grid.textContent=e.message}
