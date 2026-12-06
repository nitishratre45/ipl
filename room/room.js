const publicLobbyMode=new URLSearchParams(location.search).get("mode")==="public";if(publicLobbyMode){document.documentElement.classList.add("public-lobby-mode");const hero=document.getElementById("homeHero");if(hero)hero.hidden=true;}
const API="https://ipl-auction-rooms-api.nitish-3.workers.dev/api";
const TEAMS=[
["CSK","Chennai Super Kings","#f5d800","#0869ad","https://documents.iplt20.com/ipl/CSK/logos/Logooutline/CSKoutline.png"],
["DC","Delhi Capitals","#173d8d","#ef4549","https://commons.wikimedia.org/wiki/Special:FilePath/Delhi_Capitals_Logo.png"],
["GT","Gujarat Titans","#061b31","#bda15d","https://documents.iplt20.com/ipl/GT/Logos/Logooutline/GToutline.png"],
["KKR","Kolkata Knight Riders","#54258b","#f4c52e","https://documents.iplt20.com/ipl/KKR/Logos/Logooutline/KKRoutline.png"],
["LSG","Lucknow Super Giants","#bd0042","#f4a342","https://d13ir53smqqeyp.cloudfront.net/flags/cr-flags/FC-LSG1%402x.png"],
["MI","Mumbai Indians","#075d91","#e8ce83","https://documents.iplt20.com/ipl/MI/Logos/Logooutline/MIoutline.png"],
["PBKS","Punjab Kings","#e50919","#ffdfb0","https://documents.iplt20.com/ipl/PBKS/Logos/Logooutline/PBKSoutline.png"],
["RR","Rajasthan Royals","#ed0870","#162d6c","https://documents.iplt20.com/ipl/RR/Logos/Logooutline/RRoutline.png"],
["RCB","Royal Challengers Bengaluru","#e20a20","#092c5c","https://documents.iplt20.com/ipl/RCB/Logos/Logooutline/RCBoutline.png"],
["SRH","Sunrisers Hyderabad","#f45a00","#f4a21b","https://documents.iplt20.com/ipl/SRH/Logos/Logooutline/SRHoutline.png"]
];
const $=id=>document.getElementById(id);
let currentRoom=null,currentMember=null,pollTimer=null,presenceTimer=null,latestData=null,roomTab="activity",playerTab="upcoming",playerCategory="All",roomLoadSequence=0,roomRefreshQueued=false,playerHubReturnTab="squad";
const RETENTION_DEDUCTION_LAKH={CSK:200,DC:550,GT:0,KKR:600,LSG:0,MI:0,PBKS:0,RR:0,RCB:0,SRH:0};
const teamName=id=>TEAMS.find(t=>t[0]===id)?.[1]||id;
const teamLogo=id=>TEAMS.find(t=>t[0]===id)?.[4]||"";
const money=n=>{const lakhs=Number(n||0);if(!Number.isFinite(lakhs))return "₹0 L";const value=lakhs>=100?lakhs/100:lakhs;const unit=lakhs>=100?" Cr":" L";return "₹"+value.toLocaleString("en-IN",{minimumFractionDigits:0,maximumFractionDigits:2})+unit;};
const escapeHtml=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function notice(message,error=false){const el=$("notice");el.textContent=message;el.className="notice show"+(error?" error":"");}
function clearNotice(){$("notice").className="notice";}
let megaSquadData=null,megaSelectedRetentions=new Set(),megaRetentionTeam="",megaRetentionRenderToken=0;
async function loadMegaSquadData(){if(megaSquadData)return megaSquadData;const response=await fetch("../mega-auction/data/ipl-2027-squads.json",{cache:"no-store"});if(!response.ok)throw new Error("Could not load 2027 Mega Auction squad data.");megaSquadData=await response.json();return megaSquadData;}
function renderMegaRetentions(){
 const panel=$("megaRetentionPanel"),grid=$("megaRetentionPlayers"),summary=$("megaRetentionSummary"),edition=document.querySelector('input[name="auctionEdition"]:checked')?.value;
 const token=++megaRetentionRenderToken;
 if(!panel)return;panel.hidden=edition!=="mega";if(edition!=="mega")return;
 const team=$("hostTeam")?.value||"";
 if(team!==megaRetentionTeam){megaSelectedRetentions.clear();megaRetentionTeam=team;}
 if(!team){grid.innerHTML="";summary.textContent="Choose your franchise first.";return;}
 grid.innerHTML="";
 summary.textContent="Loading "+team+" players…";
 loadMegaSquadData().then(data=>{
  // Ignore stale responses when the user switches franchises while data is loading.
  if(token!==megaRetentionRenderToken||$("hostTeam")?.value!==team||document.querySelector('input[name="auctionEdition"]:checked')?.value!=="mega")return;
  const roster=data.teams.find(t=>t.shortName===team)?.players||[];
  if(!roster.length){summary.textContent="No players found for "+team+". Please refresh and try again.";return;}
  grid.innerHTML=roster.map(p=>{const id=String(p.id),checked=megaSelectedRetentions.has(id);return '<label class="retention-player '+(checked?"selected":"")+'"><input type="checkbox" data-retain-id="'+escapeHtml(id)+'" '+(checked?"checked":"")+'><span><b>'+escapeHtml(p.displayName)+'</b><small>'+escapeHtml(p.role||"Player")+' · '+escapeHtml(p.nationality||"India")+'</small></span><strong>'+escapeHtml(p.winningBidDisplay||"Value unavailable")+'</strong></label>';}).join("");
  const update=()=>{const selected=roster.filter(p=>megaSelectedRetentions.has(String(p.id)));const spend=selected.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);summary.innerHTML='<b>'+selected.length+'/5 retained</b><span>Retention cost: '+money(spend)+' · Remaining purse: '+money(13000-spend)+'</span>';};
  grid.querySelectorAll("[data-retain-id]").forEach(input=>input.addEventListener("change",()=>{const id=input.dataset.retainId;if(input.checked&&megaSelectedRetentions.size>=5){input.checked=false;notice("Maximum 5 players can be retained.",true);return;}if(input.checked)megaSelectedRetentions.add(id);else megaSelectedRetentions.delete(id);input.closest(".retention-player").classList.toggle("selected",input.checked);update();}));
  update();
 }).catch(error=>{if(token===megaRetentionRenderToken)summary.textContent=error.message;});
}
function fillTeams(){
 ["hostTeam","joinTeam"].forEach((id,index)=>{
  const select=$(id),grid=$(index===0?"hostTeamCards":"joinTeamCards");
  if(!select||!grid)return;
  select.innerHTML='<option value="">Select a team</option>';
  grid.innerHTML="";
  TEAMS.forEach(([code,name,primary,secondary,logo])=>{
   const option=document.createElement("option");option.value=code;option.textContent=name;select.append(option);
   const card=document.createElement("button");card.type="button";card.className="team-card";card.dataset.team=code;card.setAttribute("aria-label","Select "+name);card.setAttribute("aria-pressed","false");card.style.setProperty("--team-primary",primary);card.style.setProperty("--team-secondary",secondary);
   card.innerHTML='<span class="team-art"><img loading="lazy" src="'+logo+'" alt="'+name+' logo"><span class="team-fallback">'+code+'</span></span><span class="team-name">'+name+'</span><span class="team-availability">Available</span>';
   card.addEventListener("click",()=>{if(card.disabled)return;select.value=code;grid.querySelectorAll(".team-card").forEach(x=>{const active=x===card;x.classList.toggle("selected",active);x.setAttribute("aria-pressed",String(active));});if(index===0)renderMegaRetentions();});
   card.querySelector("img").addEventListener("error",e=>{e.target.style.display="none";card.querySelector(".team-fallback").style.display="grid"});
   grid.append(card);
  });
 });
}

function tab(name){document.querySelectorAll(".panel").forEach(p=>p.classList.remove("active"));$(name+"Panel")?.classList.add("active");if($("homeHero"))$("homeHero").hidden=publicLobbyMode||name!=="online";clearNotice();if(name==="online"){renderOnlineRooms();loadOnline(true);}}
document.querySelectorAll(".choice input").forEach(input=>input.addEventListener("change",()=>{document.querySelectorAll('input[name="'+input.name+'"]').forEach(i=>i.closest(".choice").classList.toggle("selected",i.checked));if(input.name==="auctionEdition")renderMegaRetentions();}));
async function api(path,options={}){const memberMatch=path.match(/^\/rooms\/([A-Z0-9]{6})$/);const requestPath=memberMatch&&currentMember?path+"?memberId="+encodeURIComponent(currentMember):path;const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};const r=await fetch(API+requestPath,{...options,headers,cache:"no-store",mode:"cors"});const data=await r.json().catch(()=>({error:"Invalid server response"}));if(!r.ok){const error=new Error(data.error||"Request failed");error.status=r.status;error.detail=data.detail||"";throw error;}const parts=path.split("/");if(parts.length===4&&parts[1]==="rooms"&&parts[3]!=="sync"&&parts[3]!=="bid"&&parts[3]!=="join"&&options.method==="POST"){try{const payload=JSON.parse(options.body||"{}");if(payload.memberId)await fetch(API+"/rooms/"+parts[2]+"/sync",body({memberId:payload.memberId}));}catch(e){console.warn("Live sync signal failed",e);}}return data;}
let audioContext=null,soundEnabled=localStorage.getItem("ipl-auction-sound")!=="off",audioUnlocked=false;
function unlockAuctionAudio(){try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return Promise.resolve(false);audioContext=audioContext||new Ctx();return (audioContext.state==="suspended"?audioContext.resume():Promise.resolve()).then(()=>{audioUnlocked=audioContext.state==="running";return audioUnlocked;}).catch(()=>false);}catch{return Promise.resolve(false);}}
document.addEventListener("pointerdown",()=>{unlockAuctionAudio();},{capture:true});document.addEventListener("keydown",()=>{unlockAuctionAudio();},{capture:true});
function tone(hz,start,duration,volume=.07,type="sine"){if(!audioContext||audioContext.state!=="running")return;const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type=type;osc.frequency.setValueAtTime(hz,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.018);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(gain);gain.connect(audioContext.destination);osc.start(start);osc.stop(start+duration+.02);}
const bidSound=new Audio("https://www.playauctiongame.com/sound/bid.wav");bidSound.preload="auto";bidSound.volume=.9;
function playSound(kind="bid"){if(!soundEnabled)return;if(kind==="bid"){try{bidSound.pause();bidSound.currentTime=0;const p=bidSound.play();if(p?.catch)p.catch(()=>{});}catch{}return;}const schedule=()=>{if(!audioContext||audioContext.state!=="running")return;const now=audioContext.currentTime;if(kind==="sold"){[660,830,1046,1320].forEach((hz,i)=>tone(hz,now+i*.12,.25,.12,"triangle"));return;}if(kind==="unsold"){tone(392,now,.22,.11,"sawtooth");tone(294,now+.2,.26,.11,"sawtooth");tone(196,now+.43,.38,.12,"sawtooth");return;}if(kind==="test"){[523,659,784].forEach((hz,i)=>tone(hz,now+i*.11,.16,.09,"triangle"));return;}(kind==="bid"?[560,760]:[620]).forEach((hz,i)=>tone(hz,now+i*.105,.16,.07));};if(!audioContext)return;if(audioContext.state==="running")schedule();else audioContext.resume().then(schedule).catch(()=>{});}
const body=data=>({method:"POST",body:JSON.stringify(data)});
const DISPLAY_NAME_KEY="ipl-auction-display-name-v1",DISPLAY_NAME_TTL=30*24*60*60*1000;
function saveDisplayName(value){const name=String(value||"").trim().slice(0,24);if(!name)return;try{localStorage.setItem(DISPLAY_NAME_KEY,JSON.stringify({name,expiresAt:Date.now()+DISPLAY_NAME_TTL}));}catch{}}
function getSavedDisplayName(){try{const saved=JSON.parse(localStorage.getItem(DISPLAY_NAME_KEY)||"null");if(saved?.name&&Number(saved.expiresAt)>Date.now())return String(saved.name).slice(0,24);localStorage.removeItem(DISPLAY_NAME_KEY);}catch{}return "";}
["hostName","joinName"].forEach(id=>{const field=$(id);if(field&&!field.value)field.value=getSavedDisplayName();});
function saveSession(code,memberId){localStorage.setItem("ipl-room-"+code,memberId);}
function makeDeviceToken(){return (crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g,"");}
function saveRoomDeviceToken(code,token){localStorage.setItem("ipl-room-device-"+code,JSON.stringify({token,expiresAt:Date.now()+600000}));}
function getRoomDeviceToken(code){const key="ipl-room-device-"+code;try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(saved?.token&&saved.expiresAt>Date.now())return saved.token;}catch{}const token=makeDeviceToken();saveRoomDeviceToken(code,token);return token;}
let roomSocket=null,roomSocketRetry=null,roomSocketDelay=1000;
function connectRoomSocket(){
 if(roomSocketRetry)clearTimeout(roomSocketRetry);
 if(roomSocket){try{roomSocket.close();}catch{}roomSocket=null;}
 if(!currentRoom||!currentMember)return;
 try{const wsUrl=API.replace(/^https:/,"wss:")+"/rooms/"+currentRoom+"/live?memberId="+encodeURIComponent(currentMember);roomSocket=new WebSocket(wsUrl);
 roomSocket.onopen=()=>{roomSocketDelay=1000;};
 roomSocket.onmessage=e=>{try{const msg=JSON.parse(e.data);if(msg.type==="room-update"&&!roomRefreshQueued){roomRefreshQueued=true;setTimeout(()=>{roomRefreshQueued=false;loadRoom(true);},70);}}catch{}};
 roomSocket.onclose=()=>{if(currentRoom&&currentMember){roomSocketRetry=setTimeout(connectRoomSocket,roomSocketDelay);roomSocketDelay=Math.min(15000,roomSocketDelay*2);}};
 roomSocket.onerror=()=>{try{roomSocket.close();}catch{}};
 }catch{roomSocketRetry=setTimeout(connectRoomSocket,roomSocketDelay);roomSocketDelay=Math.min(15000,roomSocketDelay*2);}
}
function scheduleRoomPoll(){
 if(pollTimer)clearTimeout(pollTimer);
 // WebSocket is primary; frequent authoritative polling is the fallback for missed pushes.
 const delay=document.hidden?60000:(latestData?.room?.status==="live"?2000:5000);
 pollTimer=setTimeout(async()=>{if(!document.hidden)await loadRoom(true);scheduleRoomPoll();},delay);
}
document.addEventListener("visibilitychange",()=>{
 if(!currentRoom)return;
 if(document.hidden){scheduleRoomPoll();}
 else{if(pollTimer)clearTimeout(pollTimer);loadRoom(true).finally(scheduleRoomPoll);}
});
async function sendPresence(){if(!currentRoom||!currentMember)return;try{await fetch(API+"/rooms/"+currentRoom+"/presence",{...body({memberId:currentMember}),headers:{"content-type":"application/json"},cache:"no-store"});}catch{}}
async function enterRoom(code,memberId){
 if(presenceTimer)clearInterval(presenceTimer);currentRoom=code;currentMember=memberId||null;if(memberId){saveSession(code,memberId);connectRoomSocket();sendPresence();presenceTimer=setInterval(sendPresence,15000);}history.replaceState({}, "", "?id="+encodeURIComponent(code));
 $("roomView").hidden=false;if($("homeHero"))$("homeHero").hidden=true;document.querySelectorAll(".panel").forEach(x=>x.style.display="none");
 // Do not keep the join/create button waiting for the first room snapshot request.
 // The membership is already saved; load the room in the background and let polling retry.
 loadRoom();
 if(pollTimer)clearTimeout(pollTimer);pollTimer=scheduleRoomPoll();
 window.scrollTo({top:$("roomView").offsetTop-80,behavior:"smooth"});
}
$("createForm").addEventListener("submit",async e=>{
 e.preventDefault();clearNotice();const btn=e.submitter;btn.disabled=true;btn.textContent="Creating room…";
 try{const hostName=$("hostName").value.trim();const deviceToken=makeDeviceToken();const edition=document.querySelector('input[name="auctionEdition"]:checked')?.value||"2027";const auctionType=edition==="mega"?"mega":"mini";const roomName=auctionType==="mega"?"IPL 2027 Mega Auction":"IPL 2027 Auction";const data=await api("/rooms",body({name:roomName,hostName,teamId:$("hostTeam").value,visibility:document.querySelector('input[name="visibility"]:checked').value,auctionType,retainedPlayerIds:auctionType==="mega"?Array.from(megaSelectedRetentions):[],deviceToken}));saveDisplayName(hostName);saveRoomDeviceToken(data.room.code,deviceToken);await enterRoom(data.room.code,data.memberId);notice(auctionType==="mega"?(data.auctionPlayers||184)+" Mega Auction players loaded.":"Mini Auction · "+(data.auctionPlayers||282)+" auction players loaded from KV.");}
 catch(err){notice(err.message,true);}finally{btn.disabled=false;btn.innerHTML='Create Auction Room <b>→</b>';}
});
$("joinForm").addEventListener("submit",async e=>{
 e.preventDefault();clearNotice();const code=$("joinCode").value.trim().toUpperCase(),btn=e.submitter;btn.disabled=true;
 try{const displayName=$("joinName").value.trim();await refreshJoinTeamAvailability();const chosen=$("joinTeam").value;if(!chosen||$("joinTeamCards").querySelector('.team-card[data-team="'+chosen+'"]')?.disabled)throw new Error("Choose a green Available franchise. Teams marked Already selected cannot be joined.");const data=await api("/rooms/"+code+"/join",body({name:displayName,teamId:chosen,deviceToken:getRoomDeviceToken(code)}));saveDisplayName(displayName);await enterRoom(code,data.memberId);if(data.alreadyJoined)notice("You already joined as "+teamName(data.teamId)+". One player can use only one franchise.");if(data.autoStarted)notice("All 10 franchises joined. Auction started automatically!");}
 catch(err){notice(err.message,true);}finally{btn.disabled=false;}
});
let joinAvailabilitySeq=0,joinAvailabilityTimer=null;
async function refreshJoinTeamAvailability(){
 const code=$("joinCode").value.trim().toUpperCase(),grid=$("joinTeamCards"),select=$("joinTeam");
 const seq=++joinAvailabilitySeq;
 if(!/^[A-Z0-9]{6}$/.test(code)){grid.querySelectorAll(".team-card").forEach(card=>{card.disabled=false;card.classList.remove("taken");card.querySelector(".team-availability").textContent="Enter room ID";});return;}
 grid.classList.add("checking-availability");
 try{
  const data=await api("/rooms/"+code,{silent:true});if(seq!==joinAvailabilitySeq)return;
  const occupied=new Map((data.members||[]).map(member=>[member.team_id,member]));
  const savedSquads=new Set((data.squads||[]).map(player=>player.team_id).filter(Boolean));
  const joiningName=$("joinName").value.trim().toLocaleLowerCase();
  grid.querySelectorAll(".team-card").forEach(card=>{
   const owner=occupied.get(card.dataset.team),taken=!!owner;
   const isOwnSavedJoin=!!owner&&!!joiningName&&String(owner.display_name||"").trim().toLocaleLowerCase()===joiningName;
   const blocked=taken&&!isOwnSavedJoin,badge=card.querySelector(".team-availability");
   card.disabled=blocked;card.classList.toggle("taken",blocked);card.classList.toggle("selected",!blocked&&select.value===card.dataset.team);
   card.setAttribute("aria-pressed",String(!blocked&&select.value===card.dataset.team));
   badge.textContent=isOwnSavedJoin||(!owner&&savedSquads.has(card.dataset.team))?"Saved · retry":blocked?"Already selected":"Available";
   card.setAttribute("aria-label",teamName(card.dataset.team)+(isOwnSavedJoin?" already joined by you; retry join":blocked?" already selected by "+owner.display_name:savedSquads.has(card.dataset.team)?" saved squad; retry join":" available"));
  });
  const chosen=occupied.get(select.value);
  if(chosen&&String(chosen.display_name||"").trim().toLocaleLowerCase()!==joiningName){select.value="";notice(teamName(chosen.team_id)+" is already selected by another player. Choose a green Available team.",true);}
  const free=[...grid.querySelectorAll(".team-card:not(:disabled)")].length;
  if(!free)notice("All franchises in this room are already selected.",true);
 }catch(err){if(seq===joinAvailabilitySeq)notice("Could not check room franchises. Verify the Room ID and try again.",true);}
 finally{if(seq===joinAvailabilitySeq)grid.classList.remove("checking-availability");}
}
$("joinCode").addEventListener("input",e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);clearTimeout(joinAvailabilityTimer);joinAvailabilityTimer=setTimeout(refreshJoinTeamAvailability,250);});

let onlineRoomsLoading=false,lobbyRooms=[],lobbyStatus="live",lobbyCategory="all";
function renderOnlineRooms(){
 const live=lobbyRooms.filter(r=>r.status==="live"),waiting=lobbyRooms.filter(r=>r.status==="waiting");
 if($("availableRoomCount"))$("availableRoomCount").textContent=lobbyRooms.length;
 if($("liveRoomCount"))$("liveRoomCount").textContent=live.length;
 if($("waitingRoomCount"))$("waitingRoomCount").textContent=waiting.length;
 const rooms=lobbyStatus==="live"?live:waiting,list=$("onlineRooms");if(!list)return;
 if(!rooms.length){list.innerHTML='<div class="lobby-empty-state"><span>🏏</span><b>No '+(lobbyStatus==="live"?"live auctions":"waiting rooms")+' right now</b><small>'+(lobbyStatus==="live"?"Create a room or check the waiting tab.":"Be the first to start a room and invite your friends.")+'</small><button type="button" id="emptyCreateRoom">Create a room</button></div>';const create=$("emptyCreateRoom");if(create)create.onclick=()=>tab("create");return;}
 list.innerHTML=rooms.map(r=>{const count=Math.min(10,Math.max(0,Number(r.players_count)||0)),online=Math.max(0,Number(r.online_count)||0),teamDots=TEAMS.map(([id,name,color])=>'<span class="lobby-team-dot" title="'+escapeHtml(name)+'" style="--team-color:'+color+'">'+id.slice(0,1)+'</span>').join("");const isMega=r.auction_type==="mega"||r.auctionType==="mega";const roomTitle=isMega?(r.name&&/mega/i.test(r.name)?r.name:"IPL 2027 Mega Auction"):(r.name||"IPL Auction Room");return '<article class="lobby-room-card '+(isMega?"mega-room-card":"")+'"><div class="lobby-room-main"><div class="lobby-room-meta"><span class="lobby-live-pill '+(r.status==="live"?"":"waiting")+'">'+(r.status==="live"?"● LIVE":"◷ WAITING")+'</span>'+(isMega?'<span class="lobby-live-pill mega-room-pill">♛ MEGA AUCTION</span>':"")+'<span class="lobby-room-code">'+escapeHtml(r.code)+'</span></div><div class="lobby-room-count"><strong>'+count+'<i>/10</i></strong><small>TEAMS</small></div><h3>'+escapeHtml(roomTitle)+'</h3><p class="lobby-room-sub">'+(isMega?"Mega Auction · ":"Mini Auction · ")+Math.max(0,10-count)+' team'+(10-count===1?"":"s")+' left · '+online+' online now</p><div class="lobby-team-dots" aria-label="10 IPL franchises">'+teamDots+'</div></div><button type="button" class="lobby-join-btn" data-room-join="'+escapeHtml(r.code)+'">➜ <span>Join Game</span></button></article>';}).join("");
 list.querySelectorAll("[data-room-join]").forEach(btn=>btn.onclick=()=>openLobbyJoin(btn.dataset.roomJoin));
}
function openLobbyJoin(code){const saved=localStorage.getItem("ipl-room-"+code);if(saved){enterRoom(code,saved);return;}$("joinCode").value=code;const name=$("lobbyDisplayName")?.value.trim()||$("joinName")?.value.trim()||getSavedDisplayName()||"";if(name)$("joinName").value=name;tab("join");$("joinName").focus();}
async function loadOnline(silent=false){
 if(onlineRoomsLoading)return;onlineRoomsLoading=true;let requestTimer;
 try{
  const data=await Promise.race([api("/rooms"),new Promise((_,reject)=>{requestTimer=setTimeout(()=>reject(new Error("Server took too long to respond")),9000);})]);
  lobbyRooms=Array.isArray(data.rooms)?data.rooms.filter(r=>r&&r.code&&["live","waiting"].includes(r.status)):[];
  const onlineTotal=lobbyRooms.reduce((sum,r)=>sum+Number(r.online_count||0),0);if($("onlineUserCount"))$("onlineUserCount").textContent=onlineTotal.toLocaleString("en-IN");
  renderOnlineRooms();
 }catch(e){const message=escapeHtml(e?.detail?e.message+" · "+e.detail:(e?.message||"Connection error"));if($("onlineRooms"))$("onlineRooms").innerHTML='<div class="lobby-empty-state"><span>⚠️</span><b>Could not load auction rooms</b><small>'+message+'. Check your connection and try again.</small><button type="button" id="retryOnlineRooms">Try again</button></div>';$("retryOnlineRooms")?.addEventListener("click",()=>loadOnline());}
 finally{clearTimeout(requestTimer);onlineRoomsLoading=false;}
}
document.querySelectorAll("[data-lobby-status]").forEach(btn=>btn.addEventListener("click",()=>{lobbyStatus=btn.dataset.lobbyStatus;document.querySelectorAll("[data-lobby-status]").forEach(x=>{const active=x===btn;x.classList.toggle("active",active);x.setAttribute("aria-selected",String(active));});renderOnlineRooms();}));
document.querySelectorAll("[data-lobby-category]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-lobby-category]").forEach(x=>x.classList.toggle("active",x===btn));lobbyCategory=btn.dataset.lobbyCategory;}));
$("refreshOnlineRooms")?.addEventListener("click",()=>{const b=$("refreshOnlineRooms");b.classList.add("spinning");loadOnline().finally(()=>b.classList.remove("spinning"));});
$("lobbyCreateBtn")?.addEventListener("click",()=>tab("create"));
$("findBestRoom")?.addEventListener("click",()=>{const candidate=[...lobbyRooms].filter(r=>Number(r.players_count||0)<10).sort((a,b)=>(a.status==="live"?0:1)-(b.status==="live"?0:1)||Number(b.players_count||0)-Number(a.players_count||0))[0];if(!candidate){notice("No joinable rooms right now. Create a new room!",true);return;}openLobbyJoin(candidate.code);});
if($("lobbyDisplayName")){$("lobbyDisplayName").value=getSavedDisplayName();$("lobbyDisplayName").addEventListener("change",e=>saveDisplayName(e.target.value.trim()));}

let auctionResultTimer=null,auctionResultHoldUntil=0,auctionResultPlayer=null,recoveringNextPlayer=false,lastRecoveryAttempt=0;
function applyAuctionResultHold(){const held=Date.now()<auctionResultHoldUntil,bid=document.querySelector(".bid-panel");if(bid)bid.hidden=!held&&!(roomTab!=="settings"&&latestData?.room?.status==="live"&&latestData?.state?.current_player_id);}
function showAuctionResult(player){
 clearTimeout(auctionResultTimer);auctionResultPlayer=player;auctionResultHoldUntil=Date.now()+4500;applyAuctionResultHold();
 requestAnimationFrame(()=>{if(!latestData)return;const stage=$("auctionStage"),p=auctionResultPlayer;if(!stage||!p)return;const sold=p.status==="sold",team=p.sold_to?teamName(p.sold_to):"";stage.innerHTML='<div class="stage-label">AUCTION RESULT</div><div class="auction-result-inside '+(sold?"is-sold":"is-unsold")+'"><span class="auction-result-icon">'+(sold?"🏆":"⚠️")+'</span><div class="auction-result-copy"><strong>'+(sold?"PLAYER SOLD":"PLAYER UNSOLD")+'</strong><b>'+escapeHtml(p.name)+'</b><small>'+(sold?"Won by "+escapeHtml(team)+" · "+money(p.sold_price):"No winning bid · Added to the unsold list")+'</small></div><span class="auction-result-stamp">'+(sold?"SOLD":"UNSOLD")+'</span></div>';});
 auctionResultTimer=setTimeout(async()=>{try{await advanceAfterResult();}catch(e){console.warn("Next player advance retrying",e);}auctionResultHoldUntil=0;auctionResultPlayer=null;if(latestData)renderRoom(latestData);},4500);
}
let advanceRequestBusy=false;async function advanceAfterResult(){if(advanceRequestBusy)return;advanceRequestBusy=true;try{for(let attempt=0;attempt<8;attempt++){try{const result=await api("/rooms/"+currentRoom+"/advance",body({memberId:currentMember}));if(Number(result.waitMs)>0){await new Promise(resolve=>setTimeout(resolve,Number(result.waitMs)+150));continue;}await loadRoom(true);return result;}catch(e){if(attempt===7)throw e;await new Promise(resolve=>setTimeout(resolve,1000));}}}finally{advanceRequestBusy=false;}}
async function loadRoom(silent=false){if(!currentRoom)return;const sequence=++roomLoadSequence;try{const d=await api("/rooms/"+currentRoom,{silent});if(sequence!==roomLoadSequence)return;const previousBid=Number(latestData?.state?.current_bid||0);const previousStatuses=new Map((latestData?.players||[]).map(p=>[p.id,p.status]));const hadSnapshot=!!latestData;latestData=d;const closed=hadSnapshot?d.players.filter(p=>previousStatuses.get(p.id)==="bidding"&&(p.status==="sold"||p.status==="unsold")):[];if(closed.length){const result=closed[0];playSound(result.status==="sold"?"sold":"unsold");showAuctionResult(result);}renderRoom(d);if(previousBid>0&&Number(d.state?.current_bid)>previousBid)playSound("bid");const hasUpcoming=d.players.some(p=>p.status==="upcoming");if(d.room?.status==="live"&&!d.state?.current_player_id&&hasUpcoming&&!recoveringNextPlayer&&Date.now()>=auctionResultHoldUntil&&Date.now()-lastRecoveryAttempt>2500){recoveringNextPlayer=true;lastRecoveryAttempt=Date.now();api("/rooms/"+currentRoom+"/advance",{...body({memberId:currentMember}),silent:true}).then(result=>{if(Number(result.waitMs)>0){clearTimeout(advanceRetryTimer);advanceRetryTimer=setTimeout(()=>{advanceAfterResult().catch(()=>{});},Number(result.waitMs)+150);}else return loadRoom(true);}).catch(()=>{}).finally(()=>{recoveringNextPlayer=false;});}}catch(e){if(sequence===roomLoadSequence&&e.status===404){if(pollTimer)clearTimeout(pollTimer);if(presenceTimer)clearInterval(presenceTimer);if(roomSocketRetry)clearTimeout(roomSocketRetry);try{roomSocket?.close();}catch{}roomSocket=null;currentRoom=null;currentMember=null;latestData=null;history.replaceState({},"",location.pathname);$("roomView").hidden=true;if($("homeHero"))$("homeHero").hidden=false;document.querySelectorAll(".panel").forEach(x=>x.style.display="");notice("This room was deleted or is no longer available. Create a new room or join another room.",true);}else if(sequence===roomLoadSequence&&!silent)notice(e.message,true);}}
function playerRole(p){
 const raw=String(p.role||p.category||"").toLowerCase();
 if(/keeper|wicket/.test(raw))return "Wicket-Keeper";
 if(/all.?round/.test(raw))return "All-Rounder";
 if(/bowl|pace|spin/.test(raw))return "Bowler";
 return "Batsman";
}
function playerSet(p){
 const number=Number(p.auction_set_number??p.setNumber??0);
 return Number.isInteger(number)&&number>0?"Set "+number:"Unassigned Set";
}
function renderPlayerModal(d){
 const players=Array.isArray(d.players)?d.players:[];
 const retained=players.filter(p=>p.is_retained||(!p.auction_serial_no&&p.status==="sold"&&p.sold_to)),upcoming=players.filter(p=>p.status==="upcoming"&&!p.is_retained),sold=players.filter(p=>p.status==="sold"&&!p.is_retained),unsold=players.filter(p=>p.status==="unsold");
 let html="";
 if(playerTab==="leaderboard"){
  const teams=TEAMS.map(t=>{const players=(d.squads||[]).filter(s=>s.team_id===t[0]),deduction=d.room.auctionType==="mega"?0:(RETENTION_DEDUCTION_LAKH[t[0]]||0),topPlayer=[...players].filter(p=>!p.is_retained&&!String(p.player_id||"").startsWith("retained-")).sort((a,b)=>Number(b.price||0)-Number(a.price||0))[0];return {id:t[0],name:teamName(t[0]),logo:teamLogo(t[0]),players,deduction,spent:players.reduce((n,p)=>n+Number(p.price||0),0),topPlayer};}).filter(x=>x.players.length).sort((a,b)=>(b.spent+b.deduction)-(a.spent+a.deduction));
  const topBuys=(d.players||[]).filter(p=>p.status==="sold"&&!p.is_retained&&p.sold_to&&Number(p.sold_price||0)>0).sort((a,b)=>Number(b.sold_price||0)-Number(a.sold_price||0)).slice(0,5);
  html='<section class="leaderboard-section"><div class="leaderboard-heading"><span>🏆</span><div><h3>Franchise leaderboard</h3><p>Team spending, squad strength and highest purchase</p></div></div><div class="leaderboard-team-list">'+teams.map((t,i)=>'<article class="result-row leaderboard-team"><b class="leaderboard-rank">'+(i+1)+'</b><img class="leaderboard-team-logo" src="'+escapeHtml(t.logo)+'" alt="'+escapeHtml(t.id)+' logo" loading="lazy" onerror="this.style.display=\'none\'"><span class="leaderboard-team-info"><strong>'+escapeHtml(t.name)+'</strong><small>'+t.players.length+' players · Purse used '+money(t.spent+t.deduction)+(t.deduction?' · Retention deduction '+money(t.deduction):'')+'</small>'+(t.topPlayer?'<small class="leaderboard-top-player">⭐ Top buy: '+escapeHtml(t.topPlayer.player_name||t.topPlayer.name)+' · '+money(t.topPlayer.price)+'</small>':'<small class="leaderboard-top-player">No auction purchase yet</small>')+'</span><strong class="leaderboard-spend">'+money(t.spent+t.deduction)+'</strong></article>').join("")+'</div></section><section class="leaderboard-section leaderboard-top-buys"><div class="leaderboard-heading"><span>💎</span><div><h3>Most expensive buys</h3><p>Highest sold players in this auction</p></div></div>'+(topBuys.length?topBuys.map((p,i)=>{const team=TEAMS.find(t=>t[0]===p.sold_to);return '<article class="leaderboard-buy"><b class="leaderboard-buy-rank">'+(i+1)+'</b><span class="leaderboard-buy-name"><strong>'+escapeHtml(p.name)+'</strong><small>'+escapeHtml(p.role||"Player")+' · '+escapeHtml(teamName(p.sold_to))+'</small></span>'+(team?'<img src="'+escapeHtml(team[4])+'" alt="" class="leaderboard-buy-logo" loading="lazy" onerror="this.style.display=\'none\'">':'')+'<strong class="leaderboard-buy-price">'+money(p.sold_price)+'</strong></article>';}).join(""):'<div class="empty">No players sold yet. The highest purchases will appear here.</div>')+'</section>';
 }else{
  const list=playerTab==="upcoming"?upcoming:playerTab==="retained"?retained:playerTab==="sold"?sold:unsold;
  if(playerTab==="upcoming"){
   const setCategories=[...new Set(upcoming.map(playerSet))].sort((a,b)=>Number(a.replace(/\D/g,""))-Number(b.replace(/\D/g,"")));
   const cats=["All",...setCategories,"Batsman","Bowler","All-Rounder","Wicket-Keeper"];
   const count=cat=>cat==="All"?upcoming.length:cat.startsWith("Set ")?upcoming.filter(p=>playerSet(p)===cat).length:upcoming.filter(p=>playerRole(p)===cat).length;
   html='<div class="category-filter" aria-label="Filter upcoming players">'+cats.filter(cat=>cat==="All"||count(cat)>0).map(cat=>'<button class="category-chip '+(playerCategory===cat?'active':'')+'" data-category="'+escapeHtml(cat)+'">'+escapeHtml(cat)+' <b>'+count(cat)+'</b></button>').join("")+'</div>';
   const filtered=upcoming.filter(p=>playerCategory==="All"||(playerCategory.startsWith("Set ")?playerSet(p)===playerCategory:playerRole(p)===playerCategory));
   const sets=[...new Set(filtered.map(playerSet))];
   html+=filtered.length?sets.map(set=>'<section class="auction-set"><div class="auction-set-head"><b>'+escapeHtml(set)+'</b><span>'+filtered.filter(p=>playerSet(p)===set).length+' players</span></div><div class="auction-player-grid">'+filtered.filter(p=>playerSet(p)===set).map(p=>'<article class="modal-player"><span><b>'+escapeHtml(p.name)+'</b><small><i class="role-tag '+playerRole(p).toLowerCase().replace(/[^a-z]+/g,"-")+'">'+playerRole(p)+'</i> '+(Number(p.is_overseas)?'<i class="os-tag">🌐 Overseas</i>':'<i class="ind-tag">IND</i>')+' · '+escapeHtml(p.country||"India")+' · '+escapeHtml(playerSet(p))+(p.auction_lot_no?' · Lot '+p.auction_lot_no:'')+(p.age?' · '+p.age+' yrs':'')+' · '+(Number(p.is_capped)?'Capped':'Uncapped')+(p.previous_team?' · Prev '+escapeHtml(p.previous_team):'')+(Number(p.rtm_used)?' · RTM':'')+'</small></span><strong>'+money(p.base_price)+'</strong></article>').join("")+'</div></section>').join(""):'<div class="empty category-empty"><b>Auction player pool not connected</b><br>Team squads are pre-assigned. Add the separate auction-player list to enable category-wise bidding.</div>';
  }else{
   html=list.length?list.map(p=>'<article class="modal-player"><span><b>'+escapeHtml(p.name)+'</b><small>'+(playerTab==="retained"?'RETAINED · ':'')+playerRole(p)+' · '+escapeHtml(p.country||"India")+(p.sold_to?' · '+escapeHtml(teamName(p.sold_to)):'')+(p.previous_team?' · Original '+escapeHtml(p.previous_team):'')+'</small></span><strong>'+money(playerTab==="retained"?p.sold_price:p.status==="sold"?p.sold_price:p.base_price)+'</strong></article>').join(""):'<div class="empty">No players in this section yet.</div>';
  }
 }
 const hubBody=$("auctionHubBody");if(hubBody)hubBody.innerHTML=html;const modalBody=$("playersModalBody");if(modalBody)modalBody.innerHTML=html;
 document.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{playerCategory=b.dataset.category;renderPlayerModal(latestData);});
}
function applyRoomTab(){
 const host=!!latestData?.members?.some(m=>m.id===currentMember&&m.is_host);
 const auctionDisplay=document.querySelector(".auction-display");if(auctionDisplay)auctionDisplay.hidden=roomTab==="settings"||roomTab==="auction";const roomLayout=document.querySelector(".room-layout");if(roomLayout)roomLayout.hidden=roomTab==="auction";const auctionHub=document.getElementById("auctionHubPanel");if(auctionHub)auctionHub.hidden=roomTab!=="auction";
 const show=(selector,visible)=>{const el=document.querySelector(selector);if(el){el.hidden=!visible;el.classList.toggle("tab-hidden",!visible);}};
 document.querySelectorAll("[data-room-tab]").forEach(b=>{const active=b.dataset.roomTab===roomTab;b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active));});
 show(".auction-stage",roomTab!=="settings");
 show(".history-panel",roomTab==="activity");
 show(".chat-panel",false);
 show(".side-card:nth-child(1)",roomTab==="squad");
 show(".side-card:nth-child(2)",roomTab==="squad");
 show(".side-card:nth-child(3)",roomTab==="squad");
 show(".telegram-community-card",roomTab==="community");
 show(".host-tools",roomTab==="settings"&&host);
 show(".host-actions",roomTab==="activity"&&host&&latestData?.room?.status==="live"&&!!latestData?.state?.current_player_id);
 show(".side-column",roomTab==="squad"||roomTab==="community");
 show("#settingsInfo",roomTab==="settings"&&!host);
 const bid=document.querySelector(".bid-panel");
 if(bid)bid.hidden=!(roomTab!=="settings"&&latestData?.room?.status==="live"&&latestData?.state?.current_player_id);
}
function renderRoom(d){
 const r=d.room,me=d.members.find(m=>m.id===currentMember),host=!!me?.is_host,current=d.players.find(p=>p.id===d.state?.current_player_id),paused=!!d.auctionPaused;
 const waiting=r.status==="waiting",megaRoom=r.auctionType==="mega"||r.auction_type==="mega",allFranchisesJoined=d.members.length>=10,canStartAuction=!megaRoom||allFranchisesJoined;
 const canJoinRoom=!me&&r.status!=="completed"&&d.members.length<10;
 const showJoinLobby=waiting||canJoinRoom;
 $("waitingLobby").hidden=!showJoinLobby;
 $("liveTabs").hidden=waiting;
 if(showJoinLobby&&!$("quickJoin")){
  const invite=location.origin+location.pathname+"?id="+r.code;
  $("waitingLobby").innerHTML='<div class="wait-card invite-card"><div class="wait-title"><b>↗ Invite Friends</b><span>'+Math.max(0,10-d.members.length)+' teams free</span></div><p>Share this link. Friends enter their name first, then choose an available franchise.</p><div class="invite-row"><input readonly value="'+escapeHtml(invite)+'" id="inviteUrl"><button id="copyInvite" class="small-btn">▢</button><button id="whatsappInvite" class="small-btn whatsapp-btn">WhatsApp</button></div></div><div class="wait-card"><div class="wait-title"><b>♙ Join this auction</b><span>'+(me?escapeHtml(teamName(me.team_id))+" selected":"Step 1 · Enter name")+'</span></div>'+(me?'<p class="joined-note">✓ You joined as '+escapeHtml(teamName(me.team_id))+' · Share the invite link with friends.</p>':'<form id="quickJoin" class="quick-join-flow"><label class="join-name-field">1. Your display name<input id="quickJoinName" maxlength="24" autocomplete="nickname" placeholder="Enter your name" required></label><div class="join-team-heading">2. Choose an available franchise</div><div class="waiting-teams">'+TEAMS.map(t=>{const m=d.members.find(x=>x.team_id===t[0]);return '<button type="button" class="waiting-team '+(m?'taken':'')+'" data-wait-team="'+t[0]+'" '+(m?'disabled':'')+'><i style="--team-primary:'+t[2]+'"><span>'+t[0]+'</span><img src="'+t[4]+'" alt="'+t[0]+'" loading="lazy" onerror="this.style.display=&quot;none&quot;"></i><b>'+escapeHtml(t[1])+'</b><small>'+(m?'Taken · '+escapeHtml(m.display_name):'Available')+'</small></button>';}).join("")+'</div><div class="join-selected" id="joinSelected">Select a team to continue</div><section class="invite-retention" id="inviteRetention" hidden><h4>♛ Select retained players · Maximum 5</h4><p>Choose up to five players for this franchise. Their recorded value will be deducted from its ₹130 Cr purse.</p><div class="invite-retention-summary" id="inviteRetentionSummary"></div><div class="invite-retention-grid" id="inviteRetentionGrid"></div></section><button id="quickJoinBtn" class="primary-btn join-confirm" type="submit" disabled>Join Auction Room →</button></form>')+'</div>';

  if(me){const teamCard=$("waitingLobby").querySelector(".wait-card:last-child");if(teamCard){teamCard.insertAdjacentHTML("beforeend",'<div class="join-team-heading">Select Your Team · You can change until auction starts</div><div class="waiting-teams">'+TEAMS.map(t=>{const m=d.members.find(x=>x.team_id===t[0]),mine=m?.id===me.id,taken=!!m&&!mine;return '<button type="button" class="waiting-team '+(mine?'selected':taken?'taken':'')+'" data-change-team="'+t[0]+'" '+(taken?'disabled':'')+'><i style="--team-primary:'+t[2]+'"><span>'+t[0]+'</span><img src="'+t[4]+'" alt="'+t[0]+'" loading="lazy" onerror="this.style.display=&quot;none&quot;"></i><b>'+escapeHtml(t[1])+'</b><small>'+(mine?'Your team':taken?'Taken':'Available')+'</small></button>';}).join("")+'</div>');}}
  $("copyInvite").onclick=()=>navigator.clipboard?.writeText(invite).then(()=>notice("Invite link copied")).catch(()=>notice(invite));
  $("whatsappInvite").onclick=()=>window.open("https://wa.me/?text="+encodeURIComponent("Join my IPL 2027 auction room: "+invite)," _blank");
  if(me){document.querySelectorAll("[data-change-team]").forEach(btn=>btn.addEventListener("click",async()=>{const teamId=btn.dataset.changeTeam;if(teamId===me.team_id||btn.disabled)return;btn.disabled=true;try{await api("/rooms/"+r.code+"/team",body({memberId:currentMember,teamId}));notice("Team changed to "+teamName(teamId));await loadRoom(true);}catch(err){notice(err.message,true);btn.disabled=false;}}));}
  if(!me){
   let selected="",checkingTeams=false,retentionRoster=[],selectedRetentions=new Set(),retentionLoadToken=0;
   const nameInput=$("quickJoinName"),joinBtn=$("quickJoinBtn"),selectedLabel=$("joinSelected");
   const retentionPanel=$("inviteRetention"),retentionGrid=$("inviteRetentionGrid"),retentionSummary=$("inviteRetentionSummary");
   const loadInviteRetention=async team=>{selectedRetentions.clear();retentionRoster=[];retentionPanel.hidden=r.auctionType!=="mega";if(r.auctionType!=="mega")return;const token=++retentionLoadToken;retentionSummary.textContent="Loading "+team+" squad…";retentionGrid.innerHTML="";try{const response=await fetch("/mega-auction/data/ipl-2027-squads.json",{cache:"no-store"});if(!response.ok)throw Error("Squad data unavailable");const data=await response.json();if(token!==retentionLoadToken||selected!==team)return;retentionRoster=data.teams.find(t=>t.shortName===team)?.players||[];retentionGrid.innerHTML=retentionRoster.map(p=>'<label class="invite-retention-item"><input type="checkbox" data-invite-retain="'+escapeHtml(p.id)+'"><span><b>'+escapeHtml(p.displayName)+'</b><small>'+escapeHtml(p.role||"Player")+' · '+escapeHtml(p.nationality||"India")+'</small></span><strong>'+escapeHtml(p.winningBidDisplay||"")+'</strong></label>').join("");const update=()=>{const chosen=retentionRoster.filter(p=>selectedRetentions.has(String(p.id))),spend=chosen.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);retentionSummary.textContent=chosen.length+"/5 selected · Retained "+(spend/100).toFixed(2)+" Cr · Remaining purse "+((13000-spend)/100).toFixed(2)+" Cr";};retentionGrid.querySelectorAll("[data-invite-retain]").forEach(input=>input.addEventListener("change",()=>{if(input.checked&&selectedRetentions.size>=5){input.checked=false;notice("Maximum 5 players can be retained.",true);return;}if(input.checked)selectedRetentions.add(input.dataset.inviteRetain);else selectedRetentions.delete(input.dataset.inviteRetain);update();}));update();}catch(err){retentionSummary.textContent="Could not load squad: "+err.message;}};nameInput.value=getSavedDisplayName();
   const teamButtons=[...document.querySelectorAll("[data-wait-team]")];
   const paintAvailability=(members)=>{
    const occupied=new Map((members||[]).map(m=>[m.team_id,m]));
    teamButtons.forEach(btn=>{
     const owner=occupied.get(btn.dataset.waitTeam),taken=!!owner;
     btn.disabled=taken;
     btn.classList.toggle("taken",taken);
     btn.classList.toggle("selected",!taken&&btn.dataset.waitTeam===selected);
     const small=btn.querySelector("small");
     if(small)small.textContent=taken?"Taken · "+owner.display_name:(btn.dataset.waitTeam===selected?"Selected ✓":"Available");
     btn.setAttribute("aria-pressed",String(!taken&&btn.dataset.waitTeam===selected));
     btn.setAttribute("aria-label",teamName(btn.dataset.waitTeam)+(taken?" already selected":btn.dataset.waitTeam===selected?" selected":" available"));
    });
    if(selected&&occupied.has(selected)){
     const owner=occupied.get(selected),sameName=String(owner?.display_name||"").trim().toLowerCase()===String(nameInput.value||"").trim().toLowerCase();
     if(sameName){
      // This is the invitee's previously saved join. Keep the selected team so the
      // retry can reach the Worker idempotent-recovery path.
      selectedLabel.textContent="✓ Already saved: "+teamName(selected)+" · restoring your session…";
      selectedLabel.classList.add("has-selection");
     }else{
      selected="";
      selectedLabel.textContent="That franchise was just taken. Please choose another.";
      selectedLabel.classList.remove("has-selection");
      selectedRetentions.clear();
      retentionGrid.innerHTML="";
      retentionSummary.textContent="";
      refreshJoin();
     }
    }
   };
   const refreshJoin=()=>{joinBtn.disabled=checkingTeams||!(nameInput.value.trim().length>0&&selected);};
   const getFreshAvailability=async()=>{const fresh=await api("/rooms/"+r.code,{silent:true});paintAvailability(fresh.members||[]);return fresh;};
   nameInput.addEventListener("input",refreshJoin);
   teamButtons.forEach(btn=>btn.addEventListener("click",async()=>{
    if(btn.disabled||checkingTeams)return;
    checkingTeams=true;refreshJoin();btn.classList.add("checking");
    try{const fresh=await getFreshAvailability();const owner=(fresh.members||[]).find(m=>m.team_id===btn.dataset.waitTeam);if(owner){notice(teamName(btn.dataset.waitTeam)+" is already taken by "+owner.display_name+". Choose another team.",true);return;}selected=btn.dataset.waitTeam;paintAvailability(fresh.members||[]);selectedLabel.textContent="✓ Selected: "+teamName(selected);selectedLabel.classList.add("has-selection");await loadInviteRetention(selected);}
    catch(err){notice("Could not verify team availability. Please try again.",true);}
    finally{checkingTeams=false;btn.classList.remove("checking");refreshJoin();}
   }));
   $("quickJoin").onsubmit=async e=>{
    e.preventDefault();const name=nameInput.value.trim();
    if(!name||!selected){notice("Enter your name and choose an available team.",true);return;}
    joinBtn.disabled=true;joinBtn.textContent="Checking availability…";
    try{
     const fresh=await getFreshAvailability();
     const existingOwner=(fresh.members||[]).find(m=>m.team_id===selected);
     // If this exact name already owns the selected franchise, let the API recover the saved join.
     // This handles retries after the first request saved to D1 but the browser lost its response/session.
     if(existingOwner&&String(existingOwner.display_name||"").trim().toLowerCase()!==name.toLowerCase()){
      notice(teamName(selected)+" was just taken by "+existingOwner.display_name+". Select another franchise.",true);
      joinBtn.textContent="Join Auction Room →";refreshJoin();return;
     }
     joinBtn.textContent="Saving your team and retained players…";
     const out=await api("/rooms/"+r.code+"/join",body({name,teamId:selected,retainedPlayerIds:[...selectedRetentions],deviceToken:getRoomDeviceToken(r.code)}));
     saveDisplayName(name);
     await enterRoom(r.code,out.memberId);
     const retainedCount=Number(out.retainedPlayers||selectedRetentions.size||0);
     notice("✓ Joined successfully as "+teamName(out.teamId||selected)+". "+retainedCount+" retained player(s) saved.");
     if(out.autoStarted)notice("All 10 franchises joined. Auction started automatically!");
    }catch(err){
     notice("Join status: "+err.message+". If your team was saved, reload this room link; it will restore your membership.",true);
     joinBtn.textContent="Retry / Check Join";refreshJoin();
    }
   };
  }
 }

 $("roomTitle").textContent=r.name;$("roomCodeText").textContent="ROOM ID: "+r.code;$("roomTypeText").textContent=r.visibility.toUpperCase()+(r.auctionType==="mega"?" · MEGA AUCTION":" · IPL 2027");$("roomStatus").textContent=r.status.toUpperCase();$("homeBrand").hidden=true;$("roomNavLeft").hidden=false;$("navRoomCode").textContent=r.code;const onlineNow=d.members.filter(m=>m.online).length;$("navOnlineCount").textContent=onlineNow+"/10";const roomUrl=location.origin+location.pathname+"?id="+r.code;$("navWhatsapp").href="https://wa.me/?text="+encodeURIComponent("Join my IPL 2027 auction room: "+roomUrl);const pauseBtn=$("auctionPauseToggle");if(pauseBtn){pauseBtn.hidden=!(host&&r.status==="live"&&!!current);pauseBtn.textContent=paused?"▶ Resume":"⏸ Stop";pauseBtn.setAttribute("aria-pressed",String(paused));pauseBtn.onclick=()=>action(paused?"resume":"pause");pauseBtn.title=paused?"Resume the auction timer":"Pause the auction timer";}
 $("hostTools").hidden=!host;const topStart=$("topStartAuction");if(topStart){topStart.hidden=!(host&&waiting);topStart.disabled=!(host&&waiting&&canStartAuction);topStart.title=!canStartAuction?"Waiting for all 10 users to join ("+d.members.length+"/10)":"";topStart.onclick=()=>action("start");}$("bidPanel").hidden=!(Date.now()<auctionResultHoldUntil||(roomTab!=="settings"&&r.status==="live"&&current));if(Date.now()<auctionResultHoldUntil){$("placeBid").disabled=true;$("placeBid").textContent="Result announced";}
 $("memberCount").textContent=d.members.length+"/10";$("playerCount").textContent=d.players.filter(p=>Number(p.auction_serial_no)>0).length+" AUCTION LOTS";$("soldCount").textContent=d.players.filter(p=>p.status==="sold").length+" ASSIGNED / SOLD";
 $("auctionStage").innerHTML=current?'<div class="stage-label">NOW ON THE BLOCK</div><div class="active-player"><div class="active-player-info"><div class="role">'+escapeHtml(current.role.toUpperCase())+' · '+escapeHtml(current.country.toUpperCase())+'</div><h2>'+escapeHtml(current.name)+'</h2><p>BASE PRICE</p><span class="base-price">'+money(current.base_price)+'</span></div><div class="active-player-side"><div class="live-current-bid"><small>CURRENT BID</small><strong id="currentBid">'+money(d.state?.current_bid)+'</strong><span id="currentBidder">'+escapeHtml(d.state?.current_team_id?teamName(d.state.current_team_id):"Waiting for first bid")+'</span></div><button type="button" class="auction-clock" id="auctionClock" data-deadline="'+(paused?0:Number(d.state?.deadline_ms||0))+'"><small>'+(paused?"PAUSED":"TIME LEFT")+'</small><strong>'+(paused?Math.max(0,Math.ceil(Number(d.pausedRemainingMs||0)/1000)):10)+'</strong><em>SEC</em></button></div></div>':'<div class="stage-label">AUCTION ROOM</div><div class="empty-stage"><div class="stage-ball">🏏</div><h3>'+(r.status==="completed"?"Auction completed":waiting?"Waiting for players":"Ready for next player")+'</h3><p>'+(waiting?d.members.length+'/10 franchises joined · '+(host?"Waiting for all 10 users to join before the auction can start.":"Waiting for the room host to start the auction."):"Host can call the next auction player.")+'</p>'+(waiting&&host?'<button type="button" class="primary-btn stage-start-btn" id="stageStartAuction">▶ Start Auction Now</button>':'')+'</div>';
 const bidder=d.currentBidder;const isMyBid=!!bidder&&!!me&&bidder.team_id===me.team_id&&String(bidder.display_name||"").toLowerCase()===String(me.display_name||"").toLowerCase();const bidLabel=bidder?(isMyBid?"YOUR BID · ":"")+teamName(bidder.team_id)+" · "+bidder.display_name:"Waiting for first bid";const bidAmount=$("currentBid"),bidTeam=$("currentBidder");if(bidAmount)bidAmount.textContent=money(d.state?.current_bid);if(bidTeam)bidTeam.textContent=bidLabel;const purseLabel=$("bidPurse");if(purseLabel)purseLabel.textContent=me?"Purse: "+money(me.purse_remaining):"Join a franchise to bid";
 const leading=!!d.state?.current_team_id;
 $("bidPanel").classList.toggle("leading-bid",leading);
 $("bidPanel").classList.toggle("my-team-leading",!!leading&&!!me&&me.team_id===d.state.current_team_id);
 const squadCounts=Object.fromEntries(TEAMS.map(t=>[t[0],(d.squads||[]).filter(s=>s.team_id===t[0]).length]));
 const overseasCounts=Object.fromEntries(TEAMS.map(t=>[t[0],(d.squads||[]).filter(s=>s.team_id===t[0]&&(Number(s.is_overseas)===1||s.is_overseas===true)).length]));
 const overseasLimitReached=!!me&&Number(current?.is_overseas)===1&&Number(overseasCounts[me.team_id]||0)>=8;
 $("placeBid").textContent=leading&&me?.team_id===d.state.current_team_id?"Your team is leading":overseasLimitReached?"Overseas limit reached":"Bid + ₹25 L";
 $("placeBid").disabled=paused||!me||!current||(leading&&me.team_id===d.state.current_team_id)||Number(squadCounts[me?.team_id]||0)>=25||overseasLimitReached||me.purse_remaining<Number(d.state?.current_bid||0)+25;
 if(me&&Number(squadCounts[me.team_id]||0)>=25)$("placeBid").textContent="Squad limit reached";
 const clockButton=$("auctionClock");if(clockButton){clockButton.setAttribute("role","button");clockButton.setAttribute("tabindex",me&&current&&!(leading&&me.team_id===d.state.current_team_id)?"0":"-1");clockButton.setAttribute("aria-label","Tap to bid ₹25 lakh");clockButton.onclick=()=>{if(!clockButton.classList.contains("locked"))placeCurrentBid();};clockButton.classList.toggle("locked",paused||!me||!current||(leading&&me.team_id===d.state.current_team_id)||overseasLimitReached);}
 $("membersList").innerHTML=TEAMS.map(t=>{const m=d.members.find(x=>x.team_id===t[0]);return m?'<div class="member-item"><div class="member-name"><span class="team-badge"><b>'+t[0]+'</b><img src="'+teamLogo(t[0])+'" alt="'+t[0]+'" loading="lazy" onerror="this.style.display=&quot;none&quot;"></span><div>'+escapeHtml(m.display_name)+' <i class="presence-dot '+(m.online?"online":"offline")+'" title="'+(m.online?"Online":"Offline")+'"></i>'+(m.is_host?' <small>HOST</small>':'')+'<small>'+escapeHtml(teamName(m.team_id))+' · Squad '+squadCounts[m.team_id]+'/25'+(Number(m.retention_deduction)>0?' · Retention deduction '+money(m.retention_deduction):'')+'</small>'+'</div></div><span class="member-actions"><b>'+money(m.purse_remaining)+'</b>'+(host&&!m.is_host?'<button class="kick-btn" data-kick="'+m.id+'" title="Remove participant">×</button>':'')+'</span></div>':'<div class="member-item vacant"><div class="member-name"><span class="team-badge">'+t[0]+'</span><div>'+escapeHtml(teamName(t[0]))+'<small>Available · can join even if team owner is offline</small></div></div><span class="status">OPEN</span></div>';}).join("");
 document.querySelectorAll("[data-kick]").forEach(b=>b.onclick=()=>openKickConfirm(b.dataset.kick));
 $("playerList").innerHTML=d.players.length?d.players.map(p=>'<div class="player-item"><div>'+escapeHtml(p.name)+'<small>'+escapeHtml(p.role)+' · '+escapeHtml(p.country)+'</small></div><span class="status '+p.status+'">'+(p.status==="sold"?"SQUAD":p.status)+'</span></div>').join(""):'<div class="empty">Auction player pool is empty.</div>';
 const byTeam=TEAMS.map(t=>({team:t[0],players:(d.squads||[]).filter(s=>s.team_id===t[0])})).filter(x=>x.players.length);
 const onlineOwners=d.members.filter(m=>m.online).length,offlineOwners=d.members.length-onlineOwners;
 const auctionPlayers=d.players||[];
 const squadRow=p=>{
  const name=p.player_name||p.name||"Unknown player";
  const details=auctionPlayers.find(x=>String(x.name||"").toLowerCase()===String(name).toLowerCase())||{};
  const source=String(p.acquisition_type||p.source||p.acquisition||p.roster_type||details.acquisition_type||details.source||"").toLowerCase();
  const retained=!!(p.is_retained||p.retained||details.is_retained||details.retained||source.includes("retain"));
  const paid=Number(p.price??p.sold_price??p.retention_price??0);
  const badge=retained?'<i class="squad-status retained">RETAINED</i>':'<i class="squad-status auction-bought">AUCTION BUY</i>';
  const role=details.role||p.role||"";
  const country=details.country||p.country||"";
  const meta=[role,country,details.is_overseas||p.is_overseas?"OVERSEAS":"",details.auction_lot_no?"Lot "+details.auction_lot_no:""].filter(Boolean).map(escapeHtml).join(" · ");
  return '<div class="squad-item squad-player-row"><span class="squad-player-info"><b>'+escapeHtml(name)+'</b><small>'+badge+(meta?' <span>'+meta+'</span>':'')+'</small></span><span class="squad-player-price"><b>'+money(paid)+'</b><small>'+(retained?'Retention price':'Winning bid')+'</small></span></div>';
 };
 const openSquadTeams=new Set([...document.querySelectorAll("#squadSummary .squad-group[open]")].map(el=>el.dataset.team));
 $("squadSummary").innerHTML='<div class="presence-overview"><span><i class="presence-dot online"></i>'+onlineOwners+' ONLINE</span><span><i class="presence-dot offline"></i>'+offlineOwners+' OFFLINE</span></div>'+(byTeam.length?byTeam.map(group=>{
  const spent=group.players.reduce((n,p)=>n+Number(p.price||p.sold_price||0),0),deduction=RETENTION_DEDUCTION_LAKH[group.team]||0,owner=d.members.find(m=>m.team_id===group.team);
  const retainedRows=group.players.filter(p=>p.is_retained||p.retained||String(p.acquisition_type||p.source||p.acquisition||p.roster_type||"").toLowerCase().includes("retain"));
  const boughtRows=group.players.filter(p=>!retainedRows.includes(p));
  return '<details class="squad-group" data-team="'+escapeHtml(group.team)+'"'+(openSquadTeams.has(group.team)?' open':'')+'><summary><b class="squad-team-title"><img class="squad-team-logo" src="'+teamLogo(group.team)+'" alt="'+group.team+' logo" loading="lazy" onerror="this.style.display=&quot;none&quot;">'+group.team+'</b><span>'+group.players.length+' players · '+boughtRows.length+' auction buys'+(retainedRows.length?' · '+retainedRows.length+' retained':'')+(deduction?' · Retention deduction '+money(deduction):'')+'<small class="squad-owner-inline">Owner: '+(owner?escapeHtml(owner.display_name):'Not joined')+(owner?(owner.is_host?' <em class="host-mini-tag">HOST</em>':'')+' <span class="owner-presence-pill '+(owner.online?'online':'offline')+'"><i></i>'+(owner.online?'ONLINE':'OFFLINE')+'</span>'+(host&&!owner.online?' <button type="button" class="kick-offline-btn" data-kick="'+owner.id+'" title="Remove offline team owner">Kick</button>':''):'')+'</small></span><strong>'+money(spent)+'</strong></summary><div class="squad-breakdown"><span>RETAINED <b>'+retainedRows.length+'</b></span><span>AUCTION BOUGHT <b>'+boughtRows.length+'</b></span></div>'+(retainedRows.length?'<div class="squad-subhead">Retained players</div>'+retainedRows.map(squadRow).join(""):'')+(boughtRows.length?'<div class="squad-subhead">Bought in this auction</div>'+boughtRows.map(squadRow).join(""):'')+(deduction&&!retainedRows.length?'<div class="squad-data-note">Retention deduction: '+money(deduction)+'. Retained player names are not included in the room data yet.</div>':'')+'</details>';
 }).join(""):'<div class="empty">No players allocated yet.</div>');
 document.querySelectorAll("#squadSummary [data-kick]").forEach(button=>button.onclick=()=>openKickConfirm(button.dataset.kick));
 $("chatInput").disabled=!me;$("chatForm").querySelector("button[type=submit]").disabled=!me;$("gifPicker").disabled=!me;
 const chatBox=$("chatMessages"),chatWasAtBottom=!latestData||chatBox.scrollHeight-chatBox.scrollTop-chatBox.clientHeight<48;chatBox.innerHTML=d.chats?.length?d.chats.slice(-7).map(c=>{const gif=c.message.startsWith("GIF|"),value=gif?c.message.slice(4):c.message;return '<div class="chat-message"><b>'+escapeHtml(c.display_name)+' <small>'+escapeHtml(c.team_id)+'</small>'+(c.is_host?' <em class="host-mini-tag">HOST</em>':'')+'</b>'+(gif?'<a class="chat-gif-link" href="'+escapeHtml(value)+'" target="_blank" rel="noopener"><img class="chat-gif" src="'+escapeHtml(value)+'" loading="lazy" alt="GIF shared by '+escapeHtml(c.display_name)+'"></a>':'<span>'+escapeHtml(value)+'</span>')+'<time>'+escapeHtml(c.created_at)+'</time></div>';}).join(""):'<div class="empty">Say hello to your auction room.</div>';
 if(chatWasAtBottom)chatBox.scrollTop=chatBox.scrollHeight;
 const soldActivity=(d.players||[]).filter(p=>p.status==="sold"&&p.sold_to&&!p.is_retained).map(p=>({kind:"sold",name:p.name,team:p.sold_to,amount:p.sold_price,serial:Number(p.auction_serial_no||0),at:p.sold_at||p.created_at||""}));const retainedActivity=(d.players||[]).filter(p=>p.is_retained).map(p=>({kind:"retained",name:p.name,team:p.sold_to,amount:p.sold_price,at:p.created_at||""}));
 const otherActivity=[...(d.joins||[]).map(m=>({kind:"join",name:m.display_name,team:m.team_id,at:m.joined_at})),...(d.bids||[]).map(b=>({kind:"bid",name:b.display_name,team:b.team_id,player:b.player_name,amount:b.amount,at:b.created_at})),...(d.players||[]).filter(p=>p.status==="unsold").map(p=>({kind:"unsold",name:p.name,team:"",at:p.sold_at||p.created_at||""})),...(d.chats||[]).map(c=>({kind:"chat",name:c.display_name,team:c.team_id,message:c.message||"",at:c.created_at||""}))];
 const activity=[...retainedActivity,...soldActivity,...otherActivity].sort((x,y)=>String(y.at).localeCompare(String(x.at))).slice(0,7);
 $("activityFeed").innerHTML=activity.length?activity.map(a=>'<div class="activity-item '+a.kind+'"><span class="activity-icon">'+({bid:"🔨",join:"♟",sold:"🏆",retained:"♛",unsold:"✕",chat:"💬"}[a.kind]||"•")+'</span><span>'+(a.kind==="join"?'<b>'+escapeHtml(a.name)+'</b> joined the room <small>'+escapeHtml(a.team)+'</small>':a.kind==="bid"?'<b>'+escapeHtml(a.name)+'</b> bid <strong>'+money(a.amount)+'</strong> for <b>'+escapeHtml(a.player)+'</b> <small>'+escapeHtml(a.team)+'</small>':a.kind==="sold"?'<b>'+escapeHtml(a.name)+'</b> <strong>→ '+money(a.amount)+'</strong> <em class="activity-status">SOLD to '+escapeHtml(teamName(a.team))+'</em>':a.kind==="retained"?'<b>'+escapeHtml(a.name)+'</b> <strong>· '+money(a.amount)+'</strong> <em class="activity-status">RETAINED by '+escapeHtml(teamName(a.team))+'</em>':a.kind==="chat"?'<b>'+escapeHtml(a.name)+'</b> <small>'+escapeHtml(a.team)+'</small> '+(a.message.startsWith("GIF|")?'<img class="activity-chat-gif" src="'+escapeHtml(a.message.slice(4))+'" loading="lazy" alt="GIF shared by '+escapeHtml(a.name)+'"> ':'<span class="activity-chat-text">'+escapeHtml(a.message)+'</span>'):'<b>'+escapeHtml(a.name)+'</b> went <em class="activity-unsold">UNSOLD</em>')+'</span></div>').join(""):'<div class="empty">Room activity will appear here.</div>';
 
 applyRoomTab();
 const retained=d.players.filter(p=>p.is_retained||(!p.auction_serial_no&&p.status==="sold"&&p.sold_to)),sold=d.players.filter(p=>p.status==="sold"&&!p.is_retained),unsold=d.players.filter(p=>p.status==="unsold"),upcoming=d.players.filter(p=>p.status==="upcoming"&&!p.is_retained);
 $("upcomingCount").textContent=upcoming.length;$("retainedCount").textContent=retained.length;$("modalSoldCount").textContent=sold.length;$("unsoldCount").textContent=unsold.length;
 const spending=TEAMS.map(t=>({team:t[0],name:teamName(t[0]),players:d.squads.filter(s=>s.team_id===t[0]),color:t[2]})).filter(x=>x.players.length).sort((a,b)=>b.players.reduce((n,p)=>n+Number(p.price||0),0)-a.players.reduce((n,p)=>n+Number(p.price||0),0));
 $("leaderboardCount").textContent=spending.length;
 renderPlayerModal(d);

 const timerSelect=$("auctionTimerSelect"),timerTrigger=$("auctionTimerTrigger"),timerMenu=$("auctionTimerMenu"),timerValue=$("auctionTimerValue");if(timerSelect&&timerTrigger&&timerMenu){timerSelect.value=String(d.state?.timer_seconds||20);timerValue.textContent=timerSelect.value+" sec";timerTrigger.disabled=!host;timerTrigger.onclick=()=>{const open=timerMenu.hidden;timerMenu.hidden=!open;timerTrigger.setAttribute("aria-expanded",String(open));};timerMenu.querySelectorAll("[data-seconds]").forEach(option=>{const active=Number(option.dataset.seconds)===Number(timerSelect.value);option.classList.toggle("active",active);option.setAttribute("aria-selected",String(active));option.onclick=()=>{const seconds=Number(option.dataset.seconds);timerSelect.value=String(seconds);timerValue.textContent=seconds+" sec";timerMenu.hidden=true;timerTrigger.setAttribute("aria-expanded","false");timerMenu.querySelectorAll("[data-seconds]").forEach(x=>{const selected=Number(x.dataset.seconds)===seconds;x.classList.toggle("active",selected);x.setAttribute("aria-selected",String(selected));});action("timer",{seconds});};});}
 const stageStart=$("stageStartAuction");if(stageStart){stageStart.disabled=!host||!waiting||!canStartAuction;stageStart.onclick=()=>action("start");}
 applyAuctionResultHold();
}
$("copyRoom").onclick=async()=>{const link=location.origin+location.pathname+"?id="+currentRoom;try{await navigator.clipboard.writeText(link);notice("Invite link copied. Share it with friends!");}catch{notice("Room ID: "+currentRoom+" · Link: "+link);}};
$("navRoomCode").onclick=async()=>{try{await navigator.clipboard.writeText(currentRoom);notice("Room ID copied: "+currentRoom);}catch{notice("Room ID: "+currentRoom);}};
$("navShare").onclick=async()=>{const link=location.origin+location.pathname+"?id="+currentRoom;try{if(navigator.share)await navigator.share({title:"IPL Auction Room",text:"Join my IPL 2027 auction room",url:link});else{await navigator.clipboard.writeText(link);notice("Room link copied.");}}catch(e){if(e.name!=="AbortError")notice("Room link: "+link);}};
let pendingKickMemberId="";
function openKickConfirm(memberId){
 const member=latestData?.members?.find(m=>String(m.id)===String(memberId));
 if(!member)return notice("Participant details are not available. Refresh and try again.",true);
 pendingKickMemberId=String(memberId);
 $("kickMemberName").textContent=member.display_name||"Participant";
 $("kickMemberMeta").textContent=(teamName(member.team_id)||member.team_id)+" · "+(member.online?"Online":"Offline");
 $("kickConfirmModal").hidden=false;
 document.body.classList.add("modal-open");
 $("kickCancel").focus();
}
function closeKickConfirm(){
 $("kickConfirmModal").hidden=true;
 document.body.classList.remove("modal-open");
 pendingKickMemberId="";
}
$("kickCancel").addEventListener("click",closeKickConfirm);
$("kickConfirmClose").addEventListener("click",closeKickConfirm);
$("kickConfirmModal").addEventListener("click",e=>{if(e.target===$("kickConfirmModal"))closeKickConfirm();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("kickConfirmModal").hidden)closeKickConfirm();});
$("kickConfirmAction").addEventListener("click",async()=>{
 if(!pendingKickMemberId)return;
 const id=pendingKickMemberId;
 $("kickConfirmAction").disabled=true;
 $("kickConfirmAction").textContent="Removing…";
 const ok=await action("kick",{targetMemberId:id});
 $("kickConfirmAction").disabled=false;
 $("kickConfirmAction").textContent="Yes, kick player";
 if(ok)closeKickConfirm();
});
async function action(path,data={}){try{clearNotice();await api("/rooms/"+currentRoom+"/"+path,{...body({...data,memberId:currentMember}),silent:true});if(path!=="sell"&&path!=="unsold")playSound(path==="bid"?"bid":"click");await loadRoom(true);return true;}catch(e){notice(e.message,true);return false;}}

const soundToggle=$("soundToggle");
function updateSoundToggle(){if(soundToggle){soundToggle.textContent=soundEnabled?"🔊 Sound On":"🔇 Sound Off";soundToggle.setAttribute("aria-pressed",String(soundEnabled));}}
if(soundToggle){updateSoundToggle();soundToggle.addEventListener("click",async()=>{soundEnabled=!soundEnabled;localStorage.setItem("ipl-auction-sound",soundEnabled?"on":"off");updateSoundToggle();if(soundEnabled){const ready=await unlockAuctionAudio();if(ready)playSound("test");else notice("Browser sound is blocked. Tap Sound On once more to enable it.",true);}});}

let clockInterval=null,expiryAttempt="",expiryRetryAt=0,lastCountdownSoundKey="";
const timerRunningOutSound=new Audio("https://www.playauctiongame.com/sound/tim_running_out.wav");timerRunningOutSound.preload="auto";timerRunningOutSound.volume=.8;
function playTimerRunningOut(key){if(!soundEnabled||lastCountdownSoundKey===key)return;lastCountdownSoundKey=key;try{timerRunningOutSound.pause();timerRunningOutSound.currentTime=0;const result=timerRunningOutSound.play();if(result?.catch)result.catch(()=>{});}catch{}}
function tickAuctionClock(){const el=$("auctionClock");if(!el)return;if(latestData?.auctionPaused){const value=el.querySelector("strong");if(value)value.textContent=Math.max(0,Math.ceil(Number(latestData.pausedRemainingMs||0)/1000));el.classList.remove("urgent");return;}const deadline=Number(el.dataset.deadline||0);const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));const value=el.querySelector("strong");if(value)value.textContent=remaining;el.classList.toggle("urgent",remaining<=3);const soundKey=currentRoom+":"+latestData?.state?.current_player_id+":"+deadline;if(deadline&&remaining<=5&&remaining>0&&latestData?.state?.current_player_id)playTimerRunningOut(soundKey);if(deadline&&remaining===0&&latestData?.state?.current_player_id&&Date.now()>=expiryRetryAt){const key=currentRoom+":"+latestData.state.current_player_id+":"+deadline;if(expiryAttempt!==key){expiryAttempt=key;action("expire").then(ok=>{if(!ok){expiryAttempt="";expiryRetryAt=Date.now()+2000;}});}}}
if(clockInterval)clearInterval(clockInterval);clockInterval=setInterval(tickAuctionClock,200);
let bidPending=false;async function placeCurrentBid(){const me=latestData?.members?.find(m=>m.id===currentMember),state=latestData?.state;if(latestData?.auctionPaused||bidPending||!me||!state?.current_player_id)return;if(state.current_team_id===me.team_id){notice("Your franchise already has the highest bid.");return;}const amount=Number(state.current_bid||0)+25;if(me.purse_remaining<amount){notice("Your remaining purse is too low for this bid.",true);return;}bidPending=true;const bidButton=$("placeBid");if(bidButton){bidButton.disabled=true;bidButton.textContent="Placing bid…";}try{const result=await api("/rooms/"+currentRoom+"/bid",body({memberId:currentMember,amount}));if(result.snapshot){latestData=result.snapshot;renderRoom(latestData);}await loadRoom(true);if(bidButton)bidButton.classList.add("bid-confirmed");setTimeout(()=>$("placeBid")?.classList.remove("bid-confirmed"),350);}catch(err){if(err.status===409){await loadRoom(true);}else{notice(err.message,true);await loadRoom(true);}}finally{bidPending=false;if(latestData)renderRoom(latestData);}}
$("placeBid").onclick=placeCurrentBid;


$("chatForm").addEventListener("submit",async e=>{e.preventDefault();const input=$("chatInput"),message=input.value.trim();if(!message)return;try{await api("/rooms/"+currentRoom+"/chat",body({memberId:currentMember,message}));input.value="";await loadRoom(true);}catch(err){notice(err.message,true);}});
const GIPHY_API_KEY="";
const gifModal=$("gifPickerModal"),gifSearchInput=$("gifSearchInput"),gifResults=$("gifPickerResults"),gifStatus=$("gifPickerStatus");
function closeGifPicker(){gifModal.hidden=true;document.body.classList.remove("modal-open");}
async function searchRoomGifs(query){
 if(!GIPHY_API_KEY){gifStatus.textContent="GIPHY API key abhi configure nahi hui hai. API key milne ke baad in-room GIF search activate ho jayega.";gifResults.innerHTML="";return;}
 const term=String(query||"").trim();if(!term)return;
 gifStatus.textContent="Searching GIFs…";gifResults.innerHTML="";
 try{
  const url="https://api.giphy.com/v1/gifs/search?"+new URLSearchParams({api_key:GIPHY_API_KEY,q:term,limit:"24",rating:"g",lang:"en"});
  const response=await fetch(url);if(!response.ok)throw new Error("GIPHY request failed ("+response.status+")");
  const data=await response.json();const items=data.data||[];
  if(!items.length){gifStatus.textContent="No GIFs found. Try another search.";return;}
  gifStatus.textContent=items.length+" GIFs found — select one to add it to chat.";
  gifResults.innerHTML=items.map(g=>{const media=g.images||{},preview=media.fixed_width_small?.url||media.preview_gif?.url||media.fixed_width?.url,full=media.original?.url||media.fixed_width?.url||preview;if(!preview||!full)return "";return '<button type="button" class="gif-result" data-gif-url="'+escapeHtml(full)+'" aria-label="Select GIF"><img src="'+escapeHtml(preview)+'" loading="lazy" alt="'+escapeHtml(g.title||"GIF")+'"></button>';}).join("");
  gifResults.querySelectorAll("[data-gif-url]").forEach(button=>button.addEventListener("click",()=>{const input=$("chatInput");input.value="GIF|"+button.dataset.gifUrl;input.focus();closeGifPicker();notice("GIF selected. Press Send to share it.");}));
 }catch(error){gifStatus.textContent=error.message||"GIF search failed. Please try again.";}
}
$("gifPicker").onclick=()=>{gifModal.hidden=false;document.body.classList.add("modal-open");gifSearchInput.focus();if(!GIPHY_API_KEY){gifStatus.textContent="GIPHY API key required. Create a free beta key in the GIPHY Developer Dashboard, then add it to GIPHY_API_KEY.";gifResults.innerHTML="";}else searchRoomGifs("trending");};
$("gifPickerClose").onclick=closeGifPicker;
gifModal.addEventListener("click",event=>{if(event.target===gifModal)closeGifPicker();});
$("gifSearchForm").addEventListener("submit",event=>{event.preventDefault();searchRoomGifs(gifSearchInput.value);});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!gifModal.hidden)closeGifPicker();});
const params=new URLSearchParams(location.search),initialCode=(params.get("id")||"").toUpperCase(),mode=params.get("mode");
if(mode==="create"){tab("create");}else if(mode==="join"){tab("join");}
else if(mode==="public"){tab("online");}
if(initialCode){const member=localStorage.getItem("ipl-room-"+initialCode);enterRoom(initialCode,member||null);}
fillTeams();loadOnline(true);setInterval(()=>{if(!document.hidden&&$("onlinePanel")?.classList.contains("active"))loadOnline(true);},3000);const refreshLobbyIfVisible=()=>{if(!document.hidden&&$("onlinePanel")?.classList.contains("active"))loadOnline(true);};document.addEventListener("visibilitychange",refreshLobbyIfVisible);window.addEventListener("pageshow",refreshLobbyIfVisible);window.addEventListener("online",refreshLobbyIfVisible);
$("openPlayers").onclick=()=>{
 playerHubReturnTab=roomTab==="squad"?"squad":"activity";
 roomTab="auction";applyRoomTab();playerTab="upcoming";
 document.querySelectorAll("[data-player-tab]").forEach(x=>x.classList.toggle("active",x.dataset.playerTab==="upcoming"));
 renderPlayerModal(latestData);
};
$("auctionHubBack").onclick=()=>{roomTab=playerHubReturnTab||"squad";applyRoomTab();};
document.querySelectorAll("[data-player-tab]").forEach(b=>b.onclick=()=>{playerTab=b.dataset.playerTab;document.querySelectorAll("[data-player-tab]").forEach(x=>x.classList.toggle("active",x===b));renderPlayerModal(latestData);});
document.querySelectorAll("[data-room-tab]").forEach(b=>b.onclick=()=>{roomTab=b.dataset.roomTab;applyRoomTab();});
