const API="https://ipl-auction-rooms-api.nitish-4.workers.dev/api";
const TEAMS=[
["CSK","Chennai Super Kings","#f5d800","#0869ad","https://www.chennaisuperkings.com/assets/images/mainlogo.png"],
["DC","Delhi Capitals","#173d8d","#ef4549","https://toppng.com/uploads/preview/delhi-capitals-115628697247engstghus.png"],
["GT","Gujarat Titans","#061b31","#bda15d","https://img.ipl.com/upload/20260109/6d0de6666936b27eaafa37462841054c.png"],
["KKR","Kolkata Knight Riders","#54258b","#f4c52e","https://image.pngaaa.com/436/52436-middle.png"],
["LSG","Lucknow Super Giants","#bd0042","#f4a342","https://d13ir53smqqeyp.cloudfront.net/flags/cr-flags/FC-LSG1%402x.png"],
["MI","Mumbai Indians","#075d91","#e8ce83","https://www.pngfind.com/pngs/m/671-6711175_mumbai-indians-logo-png-mumbai-indians-logo-download.png"],
["PBKS","Punjab Kings","#e50919","#ffdfb0","https://www.punjabkingsipl.in/static-assets/images/cssimages/logo.png"],
["RR","Rajasthan Royals","#ed0870","#162d6c","https://img1.hscicdn.com/image/upload/f_auto/lsci/db/PICTURES/CMS/313400/313423.logo.png"],
["RCB","Royal Challengers Bengaluru","#e20a20","#092c5c","https://www.iplt20.com/_next/image?q=75&url=%2Fapi%2Fteam-assets%3Fpathname%3Dstatic%252Fteams%252F2138%252Fapps%252Ffixture_team_logo_light.png%26brand%3Dipl&w=3840"],
["SRH","Sunrisers Hyderabad","#f45a00","#f4a21b","https://www.vhv.rs/dpng/d/423-4231288_sunrisers-hyderabad-logo-png-transparent-png.png"]
];
const $=id=>document.getElementById(id);
let currentRoom=null,currentMember=null,pollTimer=null,latestData=null;
const teamName=id=>TEAMS.find(t=>t[0]===id)?.[1]||id;
const money=n=>"₹"+Number(n||0).toLocaleString("en-IN")+" L";
function notice(message,error=false){const el=$("notice");el.textContent=message;el.className="notice show"+(error?" error":"");}
function clearNotice(){$("notice").className="notice";}
function fillTeams(){
 ["hostTeam","joinTeam"].forEach((id,index)=>{
  const select=$(id),grid=$(index===0?"hostTeamCards":"joinTeamCards");
  TEAMS.forEach(([code,name,primary,secondary,logo])=>{
   const option=document.createElement("option");option.value=code;option.textContent=name;select.append(option);
   const card=document.createElement("button");card.type="button";card.className="team-card";card.dataset.team=code;card.style.setProperty("--team-primary",primary);card.style.setProperty("--team-secondary",secondary);
   card.innerHTML='<span class="team-art"><img loading="lazy" src="'+logo+'" alt="'+name+' logo"><span class="team-fallback">'+code+'</span></span><span class="team-name">'+name+'</span>';
   card.addEventListener("click",()=>{select.value=code;grid.querySelectorAll(".team-card").forEach(x=>x.classList.toggle("selected",x===card));});
   const img=card.querySelector("img");img.addEventListener("error",()=>{img.style.display="none";card.querySelector(".team-fallback").style.display="grid"});
   grid.append(card);
  });
 });
}
function tab(name){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===name+"Panel"));clearNotice()}

document.querySelectorAll(".choice input").forEach(input=>input.addEventListener("change",()=>{document.querySelectorAll('input[name="'+input.name+'"]').forEach(i=>i.closest(".choice").classList.toggle("selected",i.checked))}));
async function api(path,options={}){const r=await fetch(API+path,{...options,headers:{"content-type":"application/json",...(options.headers||{})}});const data=await r.json().catch(()=>({error:"Invalid server response"}));if(!r.ok)throw new Error(data.error||"Request failed");return data}
function body(data){return {method:"POST",body:JSON.stringify(data)}}
function saveSession(code,memberId){localStorage.setItem("ipl-room-"+code,memberId)}
async function enterRoom(code,memberId){currentRoom=code;currentMember=memberId;saveSession(code,memberId);history.replaceState({}, "", "?id="+encodeURIComponent(code));$("roomView").hidden=false;document.querySelectorAll(".panel,.tabs").forEach(x=>x.style.display="none");await loadRoom();if(pollTimer)clearInterval(pollTimer);pollTimer=setInterval(()=>loadRoom(true),2500);window.scrollTo({top:$("roomView").offsetTop-80,behavior:"smooth"})}
$("createForm").addEventListener("submit",async e=>{e.preventDefault();clearNotice();const btn=e.submitter;btn.disabled=true;btn.textContent="Creating room…";try{const data=await api("/rooms",body({name:"IPL 2027 Auction",hostName:$("hostName").value,teamId:$("hostTeam").value,visibility:document.querySelector('input[name="visibility"]:checked').value,auctionType:"mini"}));await enterRoom(data.room.code,data.memberId)}catch(err){notice(err.message,true)}finally{btn.disabled=false;btn.innerHTML='Create Auction Room <b>→</b>'}});
$("joinForm").addEventListener("submit",async e=>{e.preventDefault();clearNotice();const code=$("joinCode").value.trim().toUpperCase(),btn=e.submitter;btn.disabled=true;try{const data=await api("/rooms/"+code+"/join",body({name:$("joinName").value,teamId:$("joinTeam").value}));await enterRoom(code,data.memberId)}catch(err){notice(err.message,true)}finally{btn.disabled=false}});
$("joinCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6));
async function loadPublic(){try{const data=await api("/rooms");$("publicCount").textContent=data.rooms.length;$("publicRooms").innerHTML=data.rooms.length?data.rooms.map(r=>'<article class="public-room"><div><h4>'+escapeHtml(r.name)+'</h4><p>'+escapeHtml(r.code)+' · '+r.auction_type.toUpperCase()+' · '+r.players_count+'/10 teams</p></div><button class="small-btn" data-join="'+r.code+'">Join room</button></article>').join():'<div class="empty">No public rooms right now. Create one and invite others!</div>';$("publicRooms").querySelectorAll("[data-join]").forEach(b=>b.onclick=()=>{$("joinCode").value=b.dataset.join;tab("join");$("joinName").focus()})}catch(e){$("publicRooms").innerHTML='<div class="empty">Could not load rooms. Try refreshing.</div>'}}
$("refreshRooms").onclick=loadPublic;
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadRoom(silent=false){if(!currentRoom)return;try{const d=await api("/rooms/"+currentRoom);latestData=d;renderRoom(d)}catch(e){if(!silent)notice(e.message,true)}}
function renderRoom(d){const r=d.room,host=!!d.members.find(m=>m.id===currentMember)?.is_host,me=d.members.find(m=>m.id===currentMember);$("roomTitle").textContent=r.name;$("roomCodeText").textContent="ID: "+r.code;$("roomTypeText").textContent=r.visibility.toUpperCase()+" · "+"IPL 2027";$("roomStatus").textContent=r.status.toUpperCase();$("hostTools").hidden=!host;$("bidPanel").hidden=!(r.status==="live"&&d.state?.current_player_id);$("memberCount").textContent=d.members.length+"/10";$("playerCount").textContent=d.players.length+" PLAYERS";$("soldCount").textContent=d.players.filter(p=>p.status==="sold").length+" SOLD";
const current=d.players.find(p=>p.id===d.state?.current_player_id);
$("auctionStage").innerHTML=current?'<div class="stage-label">NOW ON THE BLOCK</div><div class="active-player"><div class="role">'+escapeHtml(current.role.toUpperCase())+' · '+escapeHtml(current.country.toUpperCase())+'</div><h2>'+escapeHtml(current.name)+'</h2><p>BASE PRICE</p><span class="base-price">'+money(current.base_price)+'</span></div>':'<div class="stage-label">AUCTION ROOM</div><div class="empty-stage"><div class="stage-ball">🏏</div><h3>'+(r.status==="completed"?"Auction completed":r.status==="waiting"?"Waiting for the auction":"Ready for next player")+'</h3><p>'+(r.status==="waiting"?"Host can add the player list and start the auction.":"Host can call the next player when ready.")+'</p></div>';
$("currentBid").textContent=money(d.state?.current_bid);const bidder=d.members.find(m=>m.id===d.state?.current_member_id);$("currentBidder").textContent=bidder?teamName(bidder.team_id)+" · "+bidder.display_name:"Waiting for first bid";
$("placeBid").textContent="Bid + ₹25 L";$("placeBid").disabled=!me||!current||me.purse_remaining<Number(d.state?.current_bid||0)+25;
$("membersList").innerHTML=d.members.map(m=>'<div class="member-item"><div class="member-name"><span class="team-badge">'+escapeHtml(m.team_id)+'</span><div>'+escapeHtml(m.display_name)+(m.is_host?' <small>HOST</small>':'<small>'+escapeHtml(teamName(m.team_id))+'</small>')+'</div></div><b>'+money(m.purse_remaining)+'</b></div>').join("");
$("playerList").innerHTML=d.players.length?d.players.map(p=>'<div class="player-item"><div>'+escapeHtml(p.name)+'<small>'+escapeHtml(p.role)+' · Base '+money(p.base_price)+'</small></div><span class="status '+p.status+'">'+p.status+'</span></div>').join(""):'<div class="empty">Host has not added players.</div>';
$("squadSummary").innerHTML=d.squads.length?d.squads.map(s=>'<div class="squad-item"><span>'+escapeHtml(s.team_id)+' · '+escapeHtml(s.player_name)+'</span><b>'+money(s.price)+'</b></div>').join(""):'<div class="empty">No players sold yet.</div>';
$("bidHistory").innerHTML=d.bids.length?d.bids.map(b=>'<div class="bid-row-item"><span>'+escapeHtml(b.display_name)+' · '+escapeHtml(b.team_id)+'</span><b>'+money(b.amount)+'</b></div>').join(""):'<div class="empty">No bids yet.</div>';
}
$("copyRoom").onclick=async()=>{try{await navigator.clipboard.writeText(currentRoom);notice("Room ID copied: "+currentRoom)}catch{notice("Room ID: "+currentRoom)}};
async function action(path,data={}){try{clearNotice();await api("/rooms/"+currentRoom+"/"+path,body({...data,memberId:currentMember}));await loadRoom(true)}catch(e){notice(e.message,true)}}
$("addPlayers").onclick=async()=>{const players=$("playerInput").value.split("\n").map(line=>{const [name,role="All-rounder",country="India",basePrice="50"]=line.split("|").map(x=>x.trim());return{name,role,country,basePrice:Number(basePrice)||50}}).filter(p=>p.name);if(!players.length)return notice("Enter at least one player.",true);try{const d=await api("/rooms/"+currentRoom+"/players",body({memberId:currentMember,players}));$("playerInput").value="";notice(d.added+" players added successfully.");await loadRoom(true)}catch(e){notice(e.message,true)}};
$("startAuction").onclick=()=>action("start");$("nextPlayer").onclick=()=>action("call");$("sellPlayer").onclick=()=>action("sell");$("unsoldPlayer").onclick=()=>action("unsold");$("completeAuction").onclick=()=>action("complete");$("placeBid").onclick=()=>{const amount=Number(latestData?.state?.current_bid||0)+25;action("bid",{amount})};
const params=new URLSearchParams(location.search),initialCode=(params.get("id")||"").toUpperCase(),mode=params.get("mode");if(mode==="join"){ $("createPanel").classList.remove("active");$("joinPanel").classList.add("active");document.querySelector(".page-intro h1").innerHTML="JOIN AN <span>AUCTION ROOM.</span>";document.querySelector(".page-intro p").textContent="Enter your Room ID, choose your franchise and join the IPL 2027 auction.";}else if(mode==="public"){$("createPanel").classList.remove("active");$("browsePanel").classList.add("active");document.querySelector(".page-intro h1").innerHTML="PUBLIC <span>AUCTION ROOMS.</span>";document.querySelector(".page-intro p").textContent="Browse public IPL 2027 rooms and join an auction.";loadPublic();}if(initialCode){const member=localStorage.getItem("ipl-room-"+initialCode);if(member)enterRoom(initialCode,member);else{$("createPanel").classList.remove("active");$("joinPanel").classList.add("active");$("joinCode").value=initialCode;}}
fillTeams();