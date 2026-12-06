const TEAMS=["CSK","MI","RCB","KKR","SRH","RR","DC","PBKS","GT","LSG"];
const PURSE_LAKH=13000;
const RETENTION_DEDUCTION_LAKH={CSK:200,DC:550,GT:0,KKR:600,LSG:0,MI:0,PBKS:0,RR:0,RCB:0,SRH:0};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"}});
const fail=(message,status=400)=>json({error:message},status);
const code=()=>{const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",bytes=new Uint8Array(6);crypto.getRandomValues(bytes);return [...bytes].map(b=>chars[b%chars.length]).join("")};
const id=()=>crypto.randomUUID();
const parse=async req=>{try{return await req.json()}catch{return {}}};
const safeText=(v,n=300)=>String(v||"").trim().slice(0,n);
async function safeKvDelete(env,key){try{await env.IPL_2027_AUCTION_KV.delete(key);return true;}catch(error){console.warn("Non-critical KV invalidation failed",key,error);return false;}}
let squadCache=null,squadCacheUntil=0;
async function loadSquads(env){
 if(squadCache&&Date.now()<squadCacheUntil)return squadCache;
 // KV is the primary source for IPL retention rosters. This avoids repeated D1 row reads.
 const kv=await env.IPL_2027_AUCTION_KV.get("ipl2027:squads",{type:"json"});
 if(kv?.squads&&Object.keys(kv.squads).length===10&&Object.values(kv.squads).every(t=>Array.isArray(t?.players))){
  squadCache=kv.squads;squadCacheUntil=Date.now()+300000;return squadCache;
 }
 // One-time recovery path only: rebuild missing KV cache from D1, then persist it.
 const [teamRows,playerRows]=await Promise.all([
  env.DB.prepare("SELECT team_id,short_name,team_name,raw_json FROM ipl_2027_teams WHERE season_year=2027 ORDER BY short_name").all(),
  env.DB.prepare("SELECT short_name,raw_json FROM ipl_2027_squad_players ORDER BY short_name,player_name").all()
 ]);
 if(teamRows.results?.length===10&&playerRows.results?.length===184){
  const data={};
  for(const row of teamRows.results){const team=JSON.parse(row.raw_json);data[row.short_name]={competition:"ipl",seasonYear:2027,auctionStatus:"upcoming",team:{id:row.team_id,name:row.team_name,shortName:row.short_name},lastUpdatedAt:null,players:[]};}
  for(const row of playerRows.results){const player=JSON.parse(row.raw_json);const key=player.team?.shortName||player.team?.short_name;if(data[key])data[key].players.push(player);}
  if(Object.keys(data).length===10&&Object.values(data).every(t=>t.players.length>0)){
   squadCache=data;squadCacheUntil=Date.now()+300000;
   await env.IPL_2027_AUCTION_KV.put("ipl2027:squads",JSON.stringify({squads:data,updatedAt:Date.now(),source:"d1-recovery"}));
   return data;
  }
 }
 throw new Error("IPL 2027 retention roster cache is missing or incomplete in KV and D1.");
}

let auctionPoolCache=null,auctionPoolCacheUntil=0;
async function loadAuctionPool(env){
 if(auctionPoolCache&&Date.now()<auctionPoolCacheUntil)return auctionPoolCache;
 const rows=await env.DB.prepare("SELECT raw_json FROM ipl_2027_auction_pool ORDER BY serial_no").all();
 if(rows.results?.length===282){auctionPoolCache={seasonYear:2027,sourceStatus:"upcoming",count:282,players:rows.results.map(r=>JSON.parse(r.raw_json))};auctionPoolCacheUntil=Date.now()+300000;return auctionPoolCache;}
 if(!env.IPL_2027_AUCTION_KV)throw new Error("IPL 2027 auction pool is missing from D1 and KV.");
 const legacy=await env.IPL_2027_AUCTION_KV.get("ipl2027:auction-pool",{type:"json"});
 if(!Array.isArray(legacy?.players)||legacy.players.length!==282)throw new Error("IPL 2027 auction pool is missing or incomplete in D1 and KV.");
 auctionPoolCache=legacy;auctionPoolCacheUntil=Date.now()+60000;return auctionPoolCache;
}

let megaSquadCache=null,megaSquadCacheUntil=0;
async function loadMegaSquads(env){
 if(megaSquadCache&&Date.now()<megaSquadCacheUntil)return megaSquadCache;
 const [teams,players]=await Promise.all([
  env.DB.prepare("SELECT team_id,short_name,team_name,raw_json FROM ipl_2027_teams WHERE season_year=2027 ORDER BY short_name").all(),
  env.DB.prepare("SELECT short_name,raw_json FROM ipl_2027_squad_players ORDER BY short_name,player_name").all()
 ]);
 if(teams.results?.length===10&&players.results?.length===184){
  const result={competition:"ipl",seasonYear:2027,source:"D1 synchronized API snapshot",teamCount:10,playerCount:184,teams:teams.results.map(t=>({id:t.team_id,shortName:t.short_name,name:t.team_name,players:players.results.filter(p=>p.short_name===t.short_name).map(p=>JSON.parse(p.raw_json))}))};
  if(result.teams.every(t=>t.players.length>0)){megaSquadCache=result;megaSquadCacheUntil=Date.now()+300000;return result;}
 }
 if(!env.IPL_2027_AUCTION_KV)throw new Error("Mega Auction 2027 squad data is missing from D1 and KV.");
 const legacy=await env.IPL_2027_AUCTION_KV.get("ipl2027:mega-squads",{type:"json"});
 if(legacy?.seasonYear!==2027||!Array.isArray(legacy.teams)||legacy.teams.length!==10||legacy.playerCount!==184)throw new Error("Mega Auction 2027 squad data is missing or incomplete.");
 megaSquadCache=legacy;megaSquadCacheUntil=Date.now()+60000;return legacy;
}
function megaAuctionStatements(env,roomCode,data,retainedIds=[]){let serial=0;const retained=new Set(retainedIds);return data.teams.flatMap(t=>t.players.filter(p=>!retained.has(String(p.id))).map(p=>{serial++;const playerId=roomCode+"-mega-"+p.id;return env.DB.prepare("INSERT OR IGNORE INTO players(id,room_code,name,country,role,base_price,status,auction_serial_no,age,is_capped,is_overseas,previous_team) VALUES(?,?,?,?,?,30,'upcoming',?,?,?,?,?)").bind(playerId,roomCode,safeText(p.displayName,60),safeText(p.nationality||"India",40),safeText(p.role||"All-rounder",30),serial,Number.isInteger(Number(p.age))?Number(p.age):null,p.capped?1:0,p.isOverseas?1:0,t.shortName); }));}
function emptyRosters(){return Object.fromEntries(TEAMS.map(t=>[t,{team:{shortName:t,name:t},players:[]} ]));}
function auctionPoolStatements(env,roomCode,pool){return pool.players.map(p=>{const setNumber=Number.isInteger(Number(p.setNumber))?Number(p.setNumber):null,serialNo=Number.isInteger(Number(p.serialNo))?Number(p.serialNo):null,lotNo=Number.isInteger(Number(p.lotNo))?Number(p.lotNo):serialNo,age=Number.isInteger(Number(p.age))?Number(p.age):null,previousTeam=safeText(p.previousTeam?.shortName||p.previousTeam||"",12)||null,playerId=roomCode+"-pool-"+String(serialNo||p.id).padStart(4,"0")+"-"+p.id;return env.DB.prepare("INSERT OR IGNORE INTO players(id,room_code,name,country,role,base_price,status,auction_set_number,auction_serial_no,auction_lot_no,age,is_capped,is_overseas,previous_team,rtm_used) VALUES(?,?,?,?,?,?,'upcoming',?,?,?,?,?,?,?,?)").bind(playerId,roomCode,safeText(p.displayName,60),safeText(p.nationality||"India",40),safeText(p.role||"All-rounder",30),Math.max(25,Math.min(20000,Math.round(Number(p.basePrice||0.3)*100))),setNumber,serialNo,lotNo,age,p.capped?1:0,p.isOverseas?1:0,previousTeam,p.rtmUsed?1:0);});}
const roomSquadCache=new Map(),roomDetailCache=new Map();
async function teamSquadCount(env,roomCode,team,rosters,auctionType="mini"){if(auctionType==="mega"){const total=await env.DB.prepare("SELECT COUNT(*) AS total FROM squads WHERE room_code=? AND team_id=?").bind(roomCode,team).first();return Number(total?.total||0);}const retained=(rosters[team]?.players||[]).length;const bought=await env.DB.prepare("SELECT COUNT(*) AS total FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? AND s.team_id=? AND p.auction_serial_no IS NOT NULL").bind(roomCode,team).first();return retained+Number(bought?.total||0);}
const MAX_SQUAD_SIZE=25;
function retainedRows(rosters,team){return (rosters[team]?.players||[]).map(p=>{const price=Math.round(Number(p.winningBid||0)*100),name=p.displayName||p.name||"Player";return {team_id:team,player_id:"retained-"+team+"-"+p.id,player_name:name,name,price,sold_price:price,status:"sold",sold_to:team,is_retained:true,auction_serial_no:null,created_at:null,country:p.nationality||"India",role:p.role||"All-rounder",is_overseas:!!p.isOverseas,capped:!!p.capped,age:p.age,previous_team:team};});}
async function composeRoomSquads(env,roomCode,rosters,includeD1=true){const purchased=includeD1?await env.DB.prepare("SELECT s.team_id,s.player_id,s.price,p.name AS player_name,p.created_at,p.auction_serial_no,p.auction_set_number,p.country,p.role,p.is_overseas,p.is_capped,p.age FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? ORDER BY s.team_id,s.rowid DESC").bind(roomCode).all():{results:[]};return {version:1,roomCode,updatedAt:Date.now(),teams:Object.fromEntries(TEAMS.map(team=>[team,[...retainedRows(rosters,team),...(purchased.results||[]).filter(p=>p.team_id===team)]]))};}
async function saveRoomSquads(env,roomCode,rosters,includeD1=true){const snapshot=await composeRoomSquads(env,roomCode,rosters,includeD1);await env.IPL_2027_AUCTION_KV.put("room:"+roomCode+":squads",JSON.stringify(snapshot));roomSquadCache.set(roomCode,{snapshot,until:Date.now()+10000});return snapshot;}
async function loadRoomSquads(env,roomCode,rosters){const cached=roomSquadCache.get(roomCode);if(cached&&Date.now()<cached.until)return cached.snapshot;const snapshot=await composeRoomSquads(env,roomCode,rosters,true);roomSquadCache.set(roomCode,{snapshot,until:Date.now()+15000});return snapshot;}
async function buildRoomSnapshot(env,roomCode){
 const room=await env.DB.prepare("SELECT * FROM rooms WHERE code=?").bind(roomCode).first();
 if(!room)return null;
 const rosters=room.auction_type==="mega"?emptyRosters():await loadSquads(env),roomSquads=await loadRoomSquads(env,roomCode,rosters);
 const [members,players,state,bids,chats]=await Promise.all([
  env.DB.prepare("SELECT id,display_name,team_id,is_host,purse_remaining,joined_at FROM members WHERE room_code=? ORDER BY joined_at").bind(roomCode).all(),
  env.DB.prepare("SELECT *,CASE WHEN auction_serial_no IS NULL AND status='sold' AND sold_to IS NOT NULL THEN 1 ELSE 0 END AS is_retained FROM players WHERE room_code=? AND (auction_serial_no IS NOT NULL OR (status='sold' AND sold_to IS NOT NULL AND previous_team IS NOT NULL)) ORDER BY CASE WHEN auction_serial_no IS NULL THEN -1 ELSE auction_serial_no END,CASE status WHEN 'bidding' THEN 0 WHEN 'upcoming' THEN 1 WHEN 'sold' THEN 2 ELSE 3 END,COALESCE(auction_set_number,999),COALESCE(auction_serial_no,999999),created_at,id").bind(roomCode).all(),
  env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first(),
  env.DB.prepare("SELECT b.id,b.amount,b.team_id,b.created_at,m.display_name,p.name AS player_name FROM bids b JOIN members m ON m.id=b.member_id JOIN players p ON p.id=b.player_id WHERE b.room_code=? ORDER BY b.id DESC LIMIT 10").bind(roomCode).all(),
  env.DB.prepare("SELECT c.id,c.message,c.created_at,m.display_name,m.team_id,m.is_host FROM chat_messages c JOIN members m ON m.id=c.member_id WHERE c.room_code=? ORDER BY c.id DESC LIMIT 40").bind(roomCode).all()
 ]);
 const onlineMembers=await Promise.all(members.results.map(async m=>({...m,online:!!(await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":presence:"+m.id))})));
 const pauseInfo=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":auction-pause",{type:"json"});
 const retainedPlayers=room.auction_type==="mini"?TEAMS.flatMap(team=>retainedRows(rosters,team)):[];const roomPlayers=[...players.results,...retainedPlayers];
 return {room:{code:room.code,name:room.name,hostName:room.host_name,visibility:room.visibility,teamId:room.team_id,auctionType:room.auction_type,status:room.status,purseTotal:room.purse_total},members:onlineMembers,players:roomPlayers,state,auctionPaused:!!pauseInfo?.paused,pausedRemainingMs:Number(pauseInfo?.remainingMs||0),bids:bids.results,squads:TEAMS.flatMap(team=>roomSquads.teams[team]||[]),chats:chats.results.reverse(),joins:members.results};
}
function snapshotForViewer(snapshot,memberId){
 const viewer=snapshot.members.find(m=>m.id===memberId),isHost=!!viewer?.is_host;
 const members=snapshot.members.map(m=>{
  if(isHost||m.id===memberId)return m;
  const {id:privateId,...publicMember}=m;
  return publicMember;
 });
 const bidder=snapshot.members.find(m=>m.id===snapshot.state?.current_member_id);
 const state=snapshot.state?{...snapshot.state,current_member_id:null}:null;
 return {...snapshot,members,joins:members,state,currentBidder:bidder?{display_name:bidder.display_name,team_id:bidder.team_id}:null};
}


async function publishRoom(env,roomCode,event="refresh",snapshot=null){
 try{
  roomDetailCache.delete(roomCode);
  if(!env.ROOM_HUB)return;
  const stub=env.ROOM_HUB.get(env.ROOM_HUB.idFromName(roomCode));
  const endpoint=snapshot?"/snapshot":"/broadcast";
  const payload={type:event,at:Date.now(),...(snapshot?{snapshot}:{})};
  await stub.fetch("https://room-hub"+endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
  if(snapshot)roomDetailCache.set(roomCode,{data:snapshot,until:Date.now()+5000});
 }catch(e){console.error("Room broadcast failed",e);}
}
export class RoomHub {
 constructor(state,env){this.state=state;this.env=env;this.sockets=new Set();this.snapshotCache=null;this.snapshotLoaded=false;}
 async fetch(request){
  const url=new URL(request.url);
  if(request.method==="POST"&&url.pathname==="/cleanup"){await this.state.storage.deleteAll();this.snapshotCache=null;this.snapshotLoaded=true;for(const socket of this.sockets){try{socket.close(1000,"Room expired");}catch{}}this.sockets.clear();return json({ok:true});}
  if(request.method==="GET"&&url.pathname==="/snapshot"){
   if(!this.snapshotLoaded){
    const stored=await this.state.storage.get("roomSnapshot");
    if(stored&&Array.isArray(stored.players))this.snapshotCache=stored;
    else if(stored){
     const [players,squads]=await Promise.all([this.state.storage.get("roomPlayers"),this.state.storage.get("roomSquads")]);
     this.snapshotCache={...stored,players:players||[],squads:squads||[]};
    }else this.snapshotCache=null;
    this.snapshotLoaded=true;
   }
   return json({snapshot:this.snapshotCache});
  }
  if(request.method==="POST"&&url.pathname==="/snapshot"){
   const payload=await request.json().catch(()=>({}));
   if(payload.snapshot){
    this.snapshotCache=payload.snapshot;this.snapshotLoaded=true;
    // Store the complete snapshot in one SQLite row instead of three separate rows.
    await this.state.storage.put("roomSnapshot",payload.snapshot);
    // Remove legacy split keys once; future snapshots use the single-row format.
    await this.state.storage.delete(["roomPlayers","roomSquads"]);
   }
   const message=JSON.stringify({type:"room-update",event:safeText(payload.type||"refresh",30),at:Number(payload.at)||Date.now()});
   for(const socket of this.sockets){try{socket.send(message);}catch{this.sockets.delete(socket);}}
   return json({ok:true,connections:this.sockets.size,stored:!!payload.snapshot});
  }
  if(request.method==="POST"&&url.pathname==="/broadcast"){
   const payload=await request.json().catch(()=>({type:"refresh"})),message=JSON.stringify({type:"room-update",event:safeText(payload.type,30),at:Number(payload.at)||Date.now()});
   for(const socket of this.sockets){try{socket.send(message);}catch{this.sockets.delete(socket);}}
   return json({ok:true,connections:this.sockets.size});
  }
  if(request.headers.get("Upgrade")!=="websocket")return fail("WebSocket upgrade required.",426);
  const pair=new WebSocketPair(),client=pair[0],server=pair[1];server.accept();this.sockets.add(server);
  server.addEventListener("close",()=>this.sockets.delete(server));server.addEventListener("error",()=>this.sockets.delete(server));
  server.send(JSON.stringify({type:"connected",at:Date.now()}));
  return new Response(null,{status:101,webSocket:client});
 }
}

export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname.replace(/\/$/,"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400"}});
 try{
  if(path==="/"||path==="")return json({ok:true,service:"ipl-auction-rooms",health:"/api/health",rooms:"/api/rooms"});
  if(path==="/api/health")return json({ok:true,service:"ipl-auction-rooms",rosters:!!env.IPL_2027_AUCTION_KV});
  if(path==="/api/teams"&&request.method==="GET"){
   const squads=await loadSquads(env);
   return json({teams:TEAMS.map(t=>({id:t,name:squads[t]?.team?.name||t,players:squads[t]?.players?.length||0,retainedValueLakh:(squads[t]?.players||[]).reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0),retentionDeductionLakh:RETENTION_DEDUCTION_LAKH[t]||0,remainingPurseLakh:PURSE_LAKH-(squads[t]?.players||[]).reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0)-(RETENTION_DEDUCTION_LAKH[t]||0)}))});
  }
  if(path==="/api/rooms"&&request.method==="GET"){
   const rosters=await loadSquads(env),retainedCount=TEAMS.reduce((n,t)=>n+(rosters[t]?.players?.length||0),0);
   const {results=[]}=await env.DB.prepare("SELECT r.code,r.name,r.host_name,r.auction_type,r.status,r.created_at,(SELECT COUNT(*) FROM members m WHERE m.room_code=r.code) AS players_count,(SELECT COUNT(*) FROM players p WHERE p.room_code=r.code AND p.status='sold' AND p.auction_serial_no IS NOT NULL) AS squad_count,(SELECT COUNT(*) FROM players p WHERE p.room_code=r.code AND p.auction_serial_no IS NOT NULL) AS auction_pool_count FROM rooms r WHERE r.visibility='public' AND r.status IN ('waiting','live') ORDER BY CASE r.status WHEN 'live' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 50").all();
   const payload={rooms:results.map(r=>({...r,online_count:0,retained_count:retainedCount}))};
   return json(payload);
  }
  if(path==="/api/rooms"&&request.method==="POST"){
   const b=await parse(request),name=safeText(b.name||"IPL Auction",60),host=safeText(b.hostName,24),team=safeText(b.teamId,8).toUpperCase(),visibility=b.visibility,auctionType=b.auctionType==="mega"?"mega":"mini",deviceToken=safeText(b.deviceToken,80),retainedIds=Array.isArray(b.retainedPlayerIds)?[...new Set(b.retainedPlayerIds.map(x=>safeText(x,80)).filter(Boolean))]:[];if(!/^[A-Za-z0-9_-]{20,80}$/.test(deviceToken))return fail("Refresh the page and try joining again.");if(auctionType==="mega"&&retainedIds.length>5)return fail("You can retain a maximum of 5 players.");if(auctionType!=="mega"&&retainedIds.length)return fail("Player retention is only available in Mega Auction.");
   if(!host||!TEAMS.includes(team)||!["public","private"].includes(visibility))return fail("Enter your name, choose a franchise and room visibility.");
   const squads=auctionType==="mega"?emptyRosters():await loadSquads(env);
   const pool=auctionType==="mega"?await loadMegaSquads(env):await loadAuctionPool(env);
   let selectedRetentions=[];if(auctionType==="mega"&&retainedIds.length){const ownPlayers=(pool.teams.find(t=>t.shortName===team)?.players||[]);selectedRetentions=retainedIds.map(pid=>ownPlayers.find(p=>String(p.id)===pid));if(selectedRetentions.some(p=>!p))return fail("One or more selected players do not belong to your chosen franchise.");}
   const existing=squads[team]?.players||[];
   const retainedSpend=auctionType==="mega"?selectedRetentions.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0):existing.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);
   const retentionDeduction=auctionType==="mega"?0:(RETENTION_DEDUCTION_LAKH[team]||0);
   const remaining=PURSE_LAKH-retainedSpend-retentionDeduction;
   let roomCode;for(let i=0;i<8;i++){roomCode=code();if(!await env.DB.prepare("SELECT code FROM rooms WHERE code=?").bind(roomCode).first())break;}
   const memberId=id(),playerStatements=auctionType==="mega"?megaAuctionStatements(env,roomCode,pool,retainedIds):auctionPoolStatements(env,roomCode,pool);const retainedStatements=selectedRetentions.flatMap(p=>{const playerId=roomCode+"-mega-"+p.id,price=Math.round(Number(p.winningBid||0)*100);return [env.DB.prepare("INSERT INTO players(id,room_code,name,country,role,base_price,status,sold_to,sold_price,age,is_capped,is_overseas,previous_team) VALUES(?,?,?,?,?,30,'sold',?,?,?,?,?,?)").bind(playerId,roomCode,safeText(p.displayName,60),safeText(p.nationality||"India",40),safeText(p.role||"All-rounder",30),team,price,Number.isInteger(Number(p.age))?Number(p.age):null,p.capped?1:0,p.isOverseas?1:0,team),env.DB.prepare("INSERT INTO squads(room_code,team_id,player_id,price) VALUES(?,?,?,?)").bind(roomCode,team,playerId,price)];});
   await env.DB.batch([
    env.DB.prepare("INSERT INTO rooms(code,name,host_name,visibility,team_id,auction_type,status,purse_total) VALUES(?,?,?,?,?,?,'waiting',?)").bind(roomCode,name,host,visibility,team,auctionType,PURSE_LAKH),
    env.DB.prepare("INSERT INTO members(id,room_code,display_name,team_id,is_host,purse_remaining,retention_deduction) VALUES(?,?,?,?,1,?,?)").bind(memberId,roomCode,host,team,remaining,retentionDeduction),
    env.DB.prepare("INSERT INTO auction_state(room_code,current_bid) VALUES(?,0)").bind(roomCode),
    ...playerStatements,
    ...retainedStatements
   ]);

   await saveRoomSquads(env,roomCode,squads,true);
   await env.IPL_2027_AUCTION_KV.put("room:"+roomCode+":device:"+deviceToken,JSON.stringify({memberId,teamId:team,createdAt:Date.now()}),{expirationTtl:600});
   await safeKvDelete(env,"ipl2027:public-rooms");
   return json({room:{code:roomCode,name,hostName:host,visibility,teamId:team,auctionType,status:"waiting"},memberId,rosterPlayers:Object.values(squads).reduce((n,s)=>n+(s.players?.length||0),0),auctionPlayers:playerStatements.length,retainedPlayers:selectedRetentions.length,retentionSpendLakh:retainedSpend},201);
  }
  const match=path.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(join|team|start|players|call|bid|sell|unsold|complete|kick|chat|timer|expire|advance|live|sync|pause|resume|presence))?$/);
  if(!match)return fail("Route not found.",404);
  const roomCode=match[1],action=match[2]||"detail";
  if(action==="presence"&&request.method==="POST"){
   const b=await parse(request),memberId=safeText(b.memberId,100);
   const member=await env.DB.prepare("SELECT id FROM members WHERE id=? AND room_code=?").bind(memberId,roomCode).first();
   if(!member)return fail("Join this room first.",403);
   await env.IPL_2027_AUCTION_KV.put("room:"+roomCode+":presence:"+memberId,String(Date.now()),{expirationTtl:90});
   await safeKvDelete(env,"room:"+roomCode+":offline-since");
   return json({ok:true,online:true});
  }
  if(action==="live"&&request.method==="GET"){
   if(!env.ROOM_HUB)return fail("Live room service is not configured.",503);
   const memberId=safeText(url.searchParams.get("memberId"),100);
   const member=await env.DB.prepare("SELECT id FROM members WHERE id=? AND room_code=?").bind(memberId,roomCode).first();
   if(!member)return fail("Join this room to connect to live updates.",403);
   const stub=env.ROOM_HUB.get(env.ROOM_HUB.idFromName(roomCode));return stub.fetch(request);
  }
  if(action==="team"&&request.method==="POST"){
   const room=await env.DB.prepare("SELECT * FROM rooms WHERE code=?").bind(roomCode).first();
   if(!room)return fail("Room not found. Check the Room ID.",404);
   roomDetailCache.delete(roomCode);
   const b=await parse(request),memberId=safeText(b.memberId,100),team=safeText(b.teamId,8).toUpperCase();
   if(room.status!=="waiting")return fail("Franchise changes are locked after the auction starts.");
   if(!memberId||!TEAMS.includes(team))return fail("Choose a valid franchise.");
   const member=await env.DB.prepare("SELECT * FROM members WHERE id=? AND room_code=?").bind(memberId,roomCode).first();
   if(!member)return fail("Your room session was not found. Rejoin the room.");
   if(member.team_id===team)return json({ok:true,teamId:team,unchanged:true});
   return fail("Your franchise is locked after joining. Team changes are not allowed in this auction room.",409);
   if(room.auction_type==="mega"){const retained=await env.DB.prepare("SELECT COUNT(*) AS total FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? AND s.team_id=? AND p.auction_serial_no IS NULL").bind(roomCode,member.team_id).first();if(Number(retained?.total||0)>0)return fail("This franchise has retained players locked to it. Create a new Mega room to change retention selections.");}
   const occupied=await env.DB.prepare("SELECT id FROM members WHERE room_code=? AND team_id=? AND id<>?").bind(roomCode,team,memberId).first();
   if(occupied)return fail("That franchise is already selected. Choose another available team.");
   const squads=room.auction_type==="mega"?emptyRosters():await loadSquads(env),roster=squads[team]?.players||[];
   let retainedSpend=0,boughtSpend=0,retentionDeduction=0;
   if(room.auction_type==="mega"){const spend=await env.DB.prepare("SELECT COALESCE(SUM(price),0) AS total FROM squads WHERE room_code=? AND team_id=?").bind(roomCode,team).first();retainedSpend=Number(spend?.total||0);}
   else{retainedSpend=roster.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);retentionDeduction=RETENTION_DEDUCTION_LAKH[team]||0;const bought=await env.DB.prepare("SELECT COALESCE(SUM(s.price),0) AS total FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? AND s.team_id=? AND p.auction_serial_no IS NOT NULL").bind(roomCode,team).first();boughtSpend=Number(bought?.total||0);}
   const remaining=PURSE_LAKH-retainedSpend-retentionDeduction-boughtSpend;
   if(remaining<0)return fail("This franchise has no available purse.");
   try{const changed=await env.DB.prepare("UPDATE members SET team_id=?,purse_remaining=?,retention_deduction=? WHERE id=? AND room_code=? AND team_id=? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND status='waiting') AND NOT EXISTS(SELECT 1 FROM members WHERE room_code=? AND team_id=? AND id<>?)").bind(team,remaining,retentionDeduction,memberId,roomCode,member.team_id,roomCode,roomCode,team,memberId).run();if(!changed.meta?.changes)return fail("Team could not be changed. Refresh and try again.");}
   catch(e){return fail("That franchise is already taken. Choose another team.");}
   return json({ok:true,teamId:team,purseRemaining:remaining});
  }
  if(action==="detail"&&request.method==="GET"){
   // Always verify the canonical D1 room row before serving any in-memory or Durable Object snapshot.
   // This prevents deleted rooms from reappearing through stale realtime snapshots.
   const canonicalRoom=await env.DB.prepare("SELECT code FROM rooms WHERE code=?").bind(roomCode).first();
   if(!canonicalRoom){roomDetailCache.delete(roomCode);return fail("This room has been deleted or is no longer available.",404);}
   const cached=roomDetailCache.get(roomCode);
   if(cached&&Date.now()<cached.until)return json(snapshotForViewer(cached.data,safeText(url.searchParams.get("memberId"),100)));
   if(env.ROOM_HUB){
    try{
     const stub=env.ROOM_HUB.get(env.ROOM_HUB.idFromName(roomCode));
     const response=await stub.fetch("https://room-hub/snapshot");
     const stored=await response.json();
     if(stored.snapshot?.room?.code===roomCode){
      roomDetailCache.set(roomCode,{data:stored.snapshot,until:Date.now()+1500});
      return json(snapshotForViewer(stored.snapshot,safeText(url.searchParams.get("memberId"),100)));
     }
    }catch(e){console.warn("Room snapshot cache read failed",e);}
   }
   const snapshot=await buildRoomSnapshot(env,roomCode);
   if(!snapshot)return fail("Room not found. Check the Room ID.",404);
   await publishRoom(env,roomCode,"refresh",snapshot);
   return json(snapshotForViewer(snapshot,safeText(url.searchParams.get("memberId"),100)));
  }
  if(action==="sync"&&request.method==="POST"){
   const b=await parse(request),memberId=safeText(b.memberId,100);
   const member=await env.DB.prepare("SELECT id FROM members WHERE id=? AND room_code=?").bind(memberId,roomCode).first();
   if(!member)return fail("Join this room first.");
   const snapshot=await buildRoomSnapshot(env,roomCode);
   if(!snapshot)return fail("Room not found. Check the Room ID.",404);
   await safeKvDelete(env,"ipl2027:public-rooms");
   await publishRoom(env,roomCode,"refresh",snapshot);
   return json({ok:true});
  }
  const room=await env.DB.prepare("SELECT * FROM rooms WHERE code=?").bind(roomCode).first();
  if(request.method==="POST")roomDetailCache.delete(roomCode);
  if(!room)return fail("Room not found. Check the Room ID.",404);
  if(action==="join"&&request.method==="POST"){
   const b=await parse(request),name=safeText(b.name,24),team=safeText(b.teamId,8).toUpperCase(),deviceToken=safeText(b.deviceToken,80);
   if(!name||!TEAMS.includes(team))return fail("Enter your name and choose a franchise.");
   if(!/^[A-Za-z0-9_-]{20,80}$/.test(deviceToken))return fail("Refresh the page and try joining again.");
   const deviceKey="room:"+roomCode+":device:"+deviceToken,existingDevice=await env.IPL_2027_AUCTION_KV.get(deviceKey,{type:"json"});
   if(existingDevice?.memberId){const existingMember=await env.DB.prepare("SELECT id,team_id,display_name FROM members WHERE id=? AND room_code=?").bind(existingDevice.memberId,roomCode).first();if(existingMember)return json({memberId:existingMember.id,roomCode,alreadyJoined:true,teamId:existingMember.team_id,displayName:existingMember.display_name});await safeKvDelete(env,deviceKey);}
   // Recover a previously persisted join when the browser lost its short-lived device token.
   // This makes Retry / Check Join idempotent instead of rejecting the already-occupied team.
   const priorMember=await env.DB.prepare("SELECT id,team_id,display_name FROM members WHERE room_code=? AND team_id=? AND lower(display_name)=lower(?) AND is_host=0 LIMIT 1").bind(roomCode,team,name).first();
   if(priorMember){
    await env.IPL_2027_AUCTION_KV.put(deviceKey,JSON.stringify({memberId:priorMember.id,teamId:priorMember.team_id,createdAt:Date.now()}));
    const retained=await env.DB.prepare("SELECT COUNT(*) AS total FROM squads WHERE room_code=? AND team_id=?").bind(roomCode,team).first();
    // Return the persisted membership immediately. The client loads the canonical room
    // snapshot after entering; do not make recovery depend on a Durable Object write.
    return json({memberId:priorMember.id,roomCode,alreadyJoined:true,recovered:true,teamId:priorMember.team_id,displayName:priorMember.display_name,retainedPlayers:Number(retained?.total||0)});
   }
   if(!["waiting","live"].includes(room.status))return fail("This auction room is already closed.");
   const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM members WHERE room_code=?").bind(roomCode).first();
   if(Number(count?.total||0)>=10)return fail("All 10 franchises are already occupied.");
   const memberId=id(),squads=room.auction_type==="mega"?emptyRosters():await loadSquads(env),roster=squads[team]?.players||[];
   let retainedSpend=0,boughtSpend=0,retentionDeduction=0,selectedRetentions=[];
   if(room.auction_type==="mega"){
    const retainedIds=Array.isArray(b.retainedPlayerIds)?[...new Set(b.retainedPlayerIds.map(x=>safeText(x,80)).filter(Boolean))]:[];
    if(retainedIds.length>5)return fail("You can retain a maximum of 5 players.");
    if(retainedIds.length&&room.status!=="waiting")return fail("Player retention is locked after the auction starts.");
    if(retainedIds.length){const mega=await loadMegaSquads(env),ownPlayers=mega.teams.find(t=>t.shortName===team)?.players||[];selectedRetentions=retainedIds.map(pid=>ownPlayers.find(p=>String(p.id)===pid));if(selectedRetentions.some(p=>!p))return fail("One or more selected players do not belong to your chosen franchise.");}
    const already=await env.DB.prepare("SELECT COUNT(*) AS total FROM squads WHERE room_code=? AND team_id=?").bind(roomCode,team).first();if(Number(already?.total||0)>0){
     // A previous participant may have been removed while their saved squad remained.
     // Rejoin that orphaned franchise without duplicating its retained players.
     selectedRetentions=[];
     const savedSpend=await env.DB.prepare("SELECT COALESCE(SUM(price),0) AS total FROM squads WHERE room_code=? AND team_id=?").bind(roomCode,team).first();
     retainedSpend=Number(savedSpend?.total||0);
    }else retainedSpend=selectedRetentions.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);
   }else{retainedSpend=roster.reduce((n,p)=>n+Math.round(Number(p.winningBid||0)*100),0);retentionDeduction=RETENTION_DEDUCTION_LAKH[team]||0;const bought=await env.DB.prepare("SELECT COALESCE(SUM(s.price),0) AS total FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? AND s.team_id=? AND p.auction_serial_no IS NOT NULL").bind(roomCode,team).first();boughtSpend=Number(bought?.total||0);}
   const remaining=PURSE_LAKH-retainedSpend-retentionDeduction-boughtSpend;
   const occupied=await env.DB.prepare("SELECT id FROM members WHERE room_code=? AND team_id=?").bind(roomCode,team).first();if(occupied)return fail("This franchise is already selected by another player.");
   try{await env.DB.prepare("INSERT INTO members(id,room_code,display_name,team_id,is_host,purse_remaining,retention_deduction) VALUES(?,?,?, ?,0,?,?)").bind(memberId,roomCode,name,team,remaining,retentionDeduction).run();}
   catch(e){return fail("This franchise or display name is already taken in this room.");}
   if(room.auction_type==="mega"&&selectedRetentions.length){const statements=selectedRetentions.map(p=>{const playerId=roomCode+"-mega-"+p.id,price=Math.round(Number(p.winningBid||0)*100);return [env.DB.prepare("UPDATE players SET status='sold',sold_to=?,sold_price=?,sold_at=CURRENT_TIMESTAMP,previous_team=? WHERE id=? AND room_code=? AND status='upcoming'").bind(team,price,team,playerId,roomCode),env.DB.prepare("INSERT INTO squads(room_code,team_id,player_id,price) VALUES(?,?,?,?)").bind(roomCode,team,playerId,price)];}).flat();await env.DB.batch(statements);roomDetailCache.delete(roomCode);}
   await env.IPL_2027_AUCTION_KV.put(deviceKey,JSON.stringify({memberId,teamId:team,createdAt:Date.now()}),{expirationTtl:600});
   const members=await env.DB.prepare("SELECT COUNT(*) AS total FROM members WHERE room_code=?").bind(roomCode).first();
   // Publish a fresh canonical snapshot after the join. Without this, the Durable Object
   // can keep serving the host-only snapshot and the invitee appears not to have joined.
   try{const snapshot=await buildRoomSnapshot(env,roomCode);await publishRoom(env,roomCode,"join",snapshot);}
   catch(error){console.warn("Post-join room snapshot refresh failed",roomCode,error);}
   const autoStarted=false;
   return json({memberId,roomCode,autoStarted,memberCount:Number(members?.total||0),teamId:team,retainedPlayers:selectedRetentions.length,retentionSpendLakh:retainedSpend,purseRemaining:remaining});
  }

  if(action==="advance"&&request.method==="POST"){
   const hold=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":result-hold",{type:"json"});
   const state=await env.DB.prepare("SELECT current_player_id FROM auction_state WHERE room_code=?").bind(roomCode).first();
   if(state?.current_player_id){await safeKvDelete(env,"room:"+roomCode+":result-hold");return json({ok:true,alreadyAdvanced:true});}
   if(hold&&Date.now()<Number(hold.readyAt||0))return json({ok:true,waitMs:Math.max(250,Number(hold.readyAt)-Date.now())});
   const roomStatus=await env.DB.prepare("SELECT status FROM rooms WHERE code=?").bind(roomCode).first();
   if(roomStatus?.status!=="live")return fail("Auction room is not live.",409);
   // Heal orphaned bidding rows left behind if a previous advance was interrupted.
   await env.DB.prepare("UPDATE players SET status='upcoming' WHERE room_code=? AND status='bidding' AND id NOT IN (SELECT current_player_id FROM auction_state WHERE room_code=? AND current_player_id IS NOT NULL)").bind(roomCode,roomCode).run();
   const next=await env.DB.prepare("SELECT * FROM players WHERE room_code=? AND status='upcoming' ORDER BY auction_serial_no ASC, rowid ASC LIMIT 1").bind(roomCode).first();
   if(next){
    const started=await env.DB.batch([
     env.DB.prepare("UPDATE players SET status='bidding' WHERE id=? AND status='upcoming'").bind(next.id),
     env.DB.prepare("UPDATE auction_state SET current_player_id=?,current_bid=?,current_member_id=NULL,current_team_id=NULL,deadline_ms=? + (timer_seconds*1000),updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id IS NULL").bind(next.id,next.base_price,Date.now(),roomCode)
    ]);
    if(!Number(started[0]?.meta?.changes||0))return json({ok:true,alreadyAdvanced:true});
   }
   await safeKvDelete(env,"room:"+roomCode+":result-hold");
   const fresh=await buildRoomSnapshot(env,roomCode);
   await publishRoom(env,roomCode,"advance",fresh);
   return json({ok:true,nextPlayer:next||null,completed:!next});
  }

  if(action==="expire"&&request.method==="POST"){
   const pauseInfo=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":auction-pause",{type:"json"});
   if(pauseInfo?.paused)return json({ok:true,expired:false,paused:true});
   const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();
   const now=Date.now();
   if(!state?.current_player_id||Number(state.deadline_ms||0)>now)return json({ok:true,expired:false});
   const won=!!state.current_member_id;
   const buyer=won?await env.DB.prepare("SELECT * FROM members WHERE id=? AND room_code=? AND team_id=?").bind(state.current_member_id,roomCode,state.current_team_id).first():null;
   if(won){const currentRosters=await loadSquads(env);if(await teamSquadCount(env,roomCode,state.current_team_id,currentRosters,room.auction_type)>=MAX_SQUAD_SIZE)return fail("Winning franchise has reached the 25-player squad limit.");}
   if(won&&(!buyer||Number(buyer.purse_remaining)<Number(state.current_bid)))return fail("Winning team purse check failed.");
   const statements=[];
   if(won){
    statements.push(env.DB.prepare("UPDATE players SET status='sold',sold_to=?,sold_price=?,sold_at=CURRENT_TIMESTAMP WHERE id=? AND status='bidding' AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND deadline_ms<=? AND current_member_id=?)").bind(state.current_team_id,state.current_bid,state.current_player_id,roomCode,state.current_player_id,now,state.current_member_id));
    statements.push(env.DB.prepare("UPDATE members SET purse_remaining=purse_remaining-? WHERE id=? AND room_code=? AND team_id=? AND purse_remaining>=? AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_team_id=? AND deadline_ms<=? AND current_member_id=?)").bind(state.current_bid,buyer.id,roomCode,state.current_team_id,state.current_bid,roomCode,state.current_player_id,state.current_team_id,now,state.current_member_id));
    statements.push(env.DB.prepare("INSERT OR IGNORE INTO squads(room_code,team_id,player_id,price) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM players WHERE id=? AND status='sold' AND sold_to=? AND sold_price=?) AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_team_id=? AND deadline_ms<=? AND current_member_id=?)").bind(roomCode,state.current_team_id,state.current_player_id,state.current_bid,state.current_player_id,state.current_team_id,state.current_bid,roomCode,state.current_player_id,state.current_team_id,now,state.current_member_id));
   }else{
    statements.push(env.DB.prepare("UPDATE players SET status='unsold',sold_at=CURRENT_TIMESTAMP WHERE id=? AND status='bidding' AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND deadline_ms<=? AND current_member_id IS NULL)").bind(state.current_player_id,roomCode,state.current_player_id,now));
   }
   statements.push(env.DB.prepare("UPDATE auction_state SET current_player_id=NULL,current_bid=0,current_member_id=NULL,current_team_id=NULL,deadline_ms=0,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=? AND deadline_ms<=?").bind(roomCode,state.current_player_id,now));
   const expiryResults=await env.DB.batch(statements);
   const claimed=Number(expiryResults.at(-1)?.meta?.changes||0)>0;
   if(!claimed)return json({ok:true,expired:false});
   if(won){const rosters=room.auction_type==="mega"?emptyRosters():await loadSquads(env);await saveRoomSquads(env,roomCode,rosters,true);}
   await env.IPL_2027_AUCTION_KV.put("room:"+roomCode+":result-hold",JSON.stringify({readyAt:Date.now()+4500,status:won?"sold":"unsold",playerId:state.current_player_id}),{expirationTtl:60});
   return json({ok:true,expired:true,status:won?"sold":"unsold",nextPlayer:null,resultHold:true});
  }
  const b=await parse(request),member=b.memberId?await env.DB.prepare("SELECT * FROM members WHERE id=? AND room_code=?").bind(b.memberId,roomCode).first():null;
  if(!member)return fail("Join this room first.");
  const isHost=!!member.is_host;
  if((action==="pause"||action==="resume")&&request.method==="POST"){
   if(!isHost)return fail("Only the room host can pause or resume the auction.",403);
   const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();
   if(room.status!=="live"||!state?.current_player_id)return fail("The auction timer can only be paused while a player is live.");
   const pauseKey="room:"+roomCode+":auction-pause";
   const pauseInfo=await env.IPL_2027_AUCTION_KV.get(pauseKey,{type:"json"});
   if(action==="pause"){
    if(pauseInfo?.paused)return json({ok:true,paused:true,remainingMs:Number(pauseInfo.remainingMs||0)});
    const remainingMs=Math.max(0,Number(state.deadline_ms||0)-Date.now());
    await env.IPL_2027_AUCTION_KV.put(pauseKey,JSON.stringify({paused:true,remainingMs,pausedAt:Date.now(),playerId:state.current_player_id}));
    await env.DB.prepare("UPDATE auction_state SET deadline_ms=0,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=?").bind(roomCode,state.current_player_id).run();
    return json({ok:true,paused:true,remainingMs});
   }
   if(!pauseInfo?.paused)return fail("Auction timer is not paused.");
   if(pauseInfo.playerId&&pauseInfo.playerId!==state.current_player_id)return fail("The active player changed. Refresh the room.");
   const remainingMs=Math.max(0,Number(pauseInfo.remainingMs||0));
   await env.DB.prepare("UPDATE auction_state SET deadline_ms=? + ?,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=?").bind(Date.now(),remainingMs,roomCode,state.current_player_id).run();
   await safeKvDelete(env,pauseKey);
   return json({ok:true,paused:false,remainingMs});
  }
  if(action==="start"&&request.method==="POST"){if(!isHost)return fail("Only the room host can start the auction.",403);if(room.status!=="waiting")return fail("Auction has already started.");if(room.auction_type==="mega"){const joined=await env.DB.prepare("SELECT COUNT(*) AS total FROM members WHERE room_code=?").bind(roomCode).first();if(Number(joined?.total||0)<10)return fail("Mega Auction can start only when all 10 users have joined. Currently "+Number(joined?.total||0)+"/10 joined.",409);}const player=await env.DB.prepare("SELECT * FROM players WHERE room_code=? AND status='upcoming' ORDER BY random() LIMIT 1").bind(roomCode).first();if(!player)return fail("No upcoming auction players are loaded.");await env.DB.batch([env.DB.prepare("UPDATE rooms SET status='live' WHERE code=?").bind(roomCode),env.DB.prepare("UPDATE players SET status='bidding' WHERE id=?").bind(player.id),env.DB.prepare("UPDATE auction_state SET current_player_id=?,current_bid=?,current_member_id=NULL,current_team_id=NULL,deadline_ms=? + (timer_seconds*1000),updated_at=CURRENT_TIMESTAMP WHERE room_code=?").bind(player.id,player.base_price,Date.now(),roomCode)]);return json({ok:true,player,autoNext:true});}
  if(action==="kick"&&request.method==="POST"){
   if(!isHost)return fail("Only the host can remove a participant.",403);
   const target=safeText(b.targetMemberId,64);
   if(!target||target===member.id)return fail("Choose another participant to remove.");
   const victim=await env.DB.prepare("SELECT id,is_host FROM members WHERE id=? AND room_code=?").bind(target,roomCode).first();
   if(!victim||victim.is_host)return fail("Participant not found or cannot be removed.");
   const targetOnline=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":presence:"+target);
   if(targetOnline)return fail("This participant is online. Only offline participants can be kicked from Squad.",409);
   await env.DB.batch([
    env.DB.prepare("UPDATE auction_state SET current_bid=(SELECT base_price FROM players WHERE id=current_player_id),current_member_id=NULL,current_team_id=NULL WHERE room_code=? AND current_member_id=?").bind(roomCode,target),
    env.DB.prepare("DELETE FROM chat_messages WHERE member_id=? AND room_code=?").bind(target,roomCode),
    env.DB.prepare("DELETE FROM bids WHERE member_id=? AND room_code=?").bind(target,roomCode),
    env.DB.prepare("DELETE FROM members WHERE id=? AND room_code=?").bind(target,roomCode)
   ]);
   return json({ok:true});
  }
  if(action==="timer"&&request.method==="POST"){
   if(!isHost)return fail("Only the host can change the bidding timer.",403);
   const seconds=Number(b.seconds);if(![5,10,15,20,30,45,60].includes(seconds))return fail("Choose 5, 10, 15, 20, 30, 45 or 60 seconds.");
   await env.DB.prepare("UPDATE auction_state SET timer_seconds=?,deadline_ms=CASE WHEN current_player_id IS NOT NULL THEN ? + (? * 1000) ELSE 0 END WHERE room_code=?").bind(seconds,Date.now(),seconds,roomCode).run();
   return json({ok:true,timerSeconds:seconds});
  }

  if(action==="chat"&&request.method==="POST"){
   const message=safeText(b.message,600);
   if(!message)return fail("Write a message first.");
   if(message.startsWith("GIF|")){
    const gifUrl=message.slice(4);
    if(!/^https:\/\/(media\.tenor\.com|c\.tenor\.com|media[0-9]?\.giphy\.com|i\.giphy\.com)\//i.test(gifUrl))return fail("Use a direct GIF URL from Tenor or GIPHY.");
   }
   await env.DB.prepare("INSERT INTO chat_messages(room_code,member_id,message) VALUES(?,?,?)").bind(roomCode,member.id,message).run();
   return json({ok:true});
  }
  if(action==="players"&&request.method==="POST"){
   if(!isHost)return fail("Only the host can add auction players.",403);
   const list=Array.isArray(b.players)?b.players:[];if(!list.length||list.length>300)return fail("Add between 1 and 300 players.");
   const stmts=list.filter(p=>safeText(p.name,60)).map(p=>{
    const playerId=safeText(p.id,100)||id();
    const setNumber=Number.isInteger(Number(p.setNumber))?Number(p.setNumber):null;
    const serialNo=Number.isInteger(Number(p.serialNo))?Number(p.serialNo):null;
    const lotNo=Number.isInteger(Number(p.lotNo))?Number(p.lotNo):serialNo;
    const age=Number.isInteger(Number(p.age))?Number(p.age):null;
    const previousTeam=safeText(p.previousTeam?.shortName||p.previousTeam||"",12)||null;
    return env.DB.prepare("INSERT OR IGNORE INTO players(id,room_code,name,country,role,base_price,status,auction_set_number,auction_serial_no,auction_lot_no,age,is_capped,is_overseas,previous_team,rtm_used) VALUES(?,?,?,?,?,?,'upcoming',?,?,?,?,?,?,?,?)").bind(
     playerId,roomCode,safeText(p.name,60),safeText(p.country||"India",40),safeText(p.role||"All-rounder",30),
     Math.max(25,Math.min(20000,Math.round(Number(p.basePrice)||50))),setNumber,serialNo,lotNo,age,
     p.capped?1:0,p.isOverseas?1:0,previousTeam,p.rtmUsed?1:0
    );
   });
   if(!stmts.length)return fail("Add valid player names.");
   const results=await env.DB.batch(stmts);
   const added=results.reduce((n,result)=>n+Number(result.meta?.changes||0),0);
   return json({added,received:stmts.length});
  }
  if(action==="call"&&request.method==="POST"){
   if(!isHost||room.status!=="live")return fail("Host only. Auction must be live.");
   const resultHold=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":result-hold",{type:"json"});
   if(resultHold)return fail("Wait until the SOLD / UNSOLD result finishes before calling the next player.");
   const active=await env.DB.prepare("SELECT current_player_id FROM auction_state WHERE room_code=?").bind(roomCode).first();
   if(active?.current_player_id)return fail("Close the current player before calling the next one.");
   const player=await env.DB.prepare("SELECT * FROM players WHERE room_code=? AND status='upcoming' ORDER BY random() LIMIT 1").bind(roomCode).first();
   if(!player)return fail("No upcoming auction players. All pre-assigned squad players are already allocated.");
   await env.DB.batch([env.DB.prepare("UPDATE players SET status='bidding' WHERE id=?").bind(player.id),env.DB.prepare("UPDATE auction_state SET current_player_id=?,current_bid=?,current_member_id=NULL,current_team_id=NULL,deadline_ms=(? + (SELECT timer_seconds FROM auction_state WHERE room_code=?)*1000),updated_at=CURRENT_TIMESTAMP WHERE room_code=?").bind(player.id,player.base_price,Date.now(),roomCode,roomCode)]);
   return json({player});
  }
  if(action==="bid"&&request.method==="POST"){
   if(room.status!=="live")return fail("Auction is not live.");
   const pauseInfo=await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":auction-pause",{type:"json"});
   if(pauseInfo?.paused)return fail("The host has paused this auction. Please wait for the resume.");
   const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();
   if(!state?.current_player_id)return fail("No player is currently up for bidding.");if(Number(state.deadline_ms||0)<=Date.now())return fail("Bidding time has expired.");
   if(state.current_team_id&&state.current_team_id===member.team_id)return fail("Your franchise already holds the highest bid. Wait for another team to bid.",409);
   const rosters=room.auction_type==="mega"?emptyRosters():await loadSquads(env),squadCount=await teamSquadCount(env,roomCode,member.team_id,rosters,room.auction_type);
   if(squadCount>=MAX_SQUAD_SIZE)return fail("Your franchise already has 25 players. The squad limit is 25.");
   if(member.purse_remaining<Number(state.current_bid||0)+25)return fail("Your remaining purse is too low for the next bid.");
   const amount=Number(b.amount),min=Number(state.current_bid)+25;
   if(!Number.isInteger(amount)||amount<min)return fail("Next bid must be at least ₹"+min+" lakh.");
   if(amount>member.purse_remaining)return fail("Your remaining purse is too low.");
   const now=Date.now();
   const results=await env.DB.batch([
    env.DB.prepare("UPDATE auction_state SET current_bid=?,current_member_id=?,current_team_id=?,deadline_ms=(? + timer_seconds*1000),updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=? AND current_bid=? AND current_member_id IS ? AND current_team_id IS ? AND deadline_ms=? AND deadline_ms>? AND (current_team_id IS NULL OR current_team_id<>?) AND EXISTS(SELECT 1 FROM members WHERE id=? AND room_code=? AND team_id=? AND purse_remaining>=?)").bind(amount,member.id,member.team_id,now,roomCode,state.current_player_id,Number(state.current_bid||0),state.current_member_id??null,state.current_team_id??null,Number(state.deadline_ms||0),now,member.team_id,member.id,roomCode,member.team_id,amount),
    env.DB.prepare("INSERT INTO bids(room_code,player_id,member_id,team_id,amount) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_bid=? AND current_member_id=? AND current_team_id=? AND deadline_ms>?)").bind(roomCode,state.current_player_id,member.id,member.team_id,amount,roomCode,state.current_player_id,amount,member.id,member.team_id,now)
   ]);
   if(!results[0]?.meta?.changes||!results[1]?.meta?.changes){await publishRoom(env,roomCode,"bid-conflict");return fail("Bid not accepted: the auction changed or the timer expired. Room refreshed; try again.",409);}
   const freshSnapshot=await buildRoomSnapshot(env,roomCode);
   await publishRoom(env,roomCode,"bid",freshSnapshot);
   return json({ok:true,amount,deadlineMs:now+(Number(state.timer_seconds)||10)*1000});
  }
  if((action==="sell"||action==="unsold")&&request.method==="POST"){
   if(!isHost)return fail("Only the room host can close a player bid.",403);
   const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();
   if(!state?.current_player_id)return fail("No active player.");
   if(action==="sell"){
    if(!state.current_member_id)return fail("No bids placed on this player.");
    const buyer=await env.DB.prepare("SELECT * FROM members WHERE id=? AND room_code=? AND team_id=?").bind(state.current_member_id,roomCode,state.current_team_id).first();
    if(!buyer||buyer.purse_remaining<state.current_bid||buyer.team_id!==state.current_team_id)return fail("Winning team purse or ownership check failed.");
    const currentRosters=room.auction_type==="mega"?emptyRosters():await loadSquads(env);if(await teamSquadCount(env,roomCode,buyer.team_id,currentRosters,room.auction_type)>=MAX_SQUAD_SIZE)return fail("Winning franchise has reached the 25-player squad limit.");
    const sold=await env.DB.batch([
     env.DB.prepare("UPDATE players SET status='sold',sold_to=?,sold_price=?,sold_at=CURRENT_TIMESTAMP WHERE id=? AND status='bidding' AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_member_id=? AND current_team_id=?)").bind(state.current_team_id,state.current_bid,state.current_player_id,roomCode,state.current_player_id,state.current_member_id,state.current_team_id),
     env.DB.prepare("UPDATE members SET purse_remaining=purse_remaining-? WHERE id=? AND room_code=? AND team_id=? AND purse_remaining>=? AND EXISTS(SELECT 1 FROM players WHERE id=? AND status='sold' AND sold_to=? AND sold_price=?) AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_member_id=? AND current_team_id=?)").bind(state.current_bid,buyer.id,roomCode,state.current_team_id,state.current_bid,state.current_player_id,state.current_team_id,state.current_bid,roomCode,state.current_player_id,state.current_member_id,state.current_team_id),
     env.DB.prepare("INSERT OR IGNORE INTO squads(room_code,team_id,player_id,price) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM players WHERE id=? AND status='sold' AND sold_to=? AND sold_price=?) AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=? AND current_member_id=? AND current_team_id=?)").bind(roomCode,state.current_team_id,state.current_player_id,state.current_bid,state.current_player_id,state.current_team_id,state.current_bid,roomCode,state.current_player_id,state.current_member_id,state.current_team_id),
     env.DB.prepare("UPDATE auction_state SET current_player_id=NULL,current_bid=0,current_member_id=NULL,current_team_id=NULL,deadline_ms=0,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=? AND current_member_id=? AND current_team_id=?").bind(roomCode,state.current_player_id,state.current_member_id,state.current_team_id)
    ]);
    if(!Number(sold[0]?.meta?.changes||0))return fail("This player was already closed. Refresh the room.",409);
    const rosters=await loadSquads(env);await saveRoomSquads(env,roomCode,rosters,true);
   }else{
    const closed=await env.DB.batch([
     env.DB.prepare("UPDATE players SET status='unsold',sold_at=CURRENT_TIMESTAMP WHERE id=? AND status='bidding' AND EXISTS(SELECT 1 FROM auction_state WHERE room_code=? AND current_player_id=?)").bind(state.current_player_id,roomCode,state.current_player_id),
     env.DB.prepare("UPDATE auction_state SET current_player_id=NULL,current_bid=0,current_member_id=NULL,current_team_id=NULL,deadline_ms=0,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=?").bind(roomCode,state.current_player_id)
    ]);
    if(!Number(closed[0]?.meta?.changes||0))return fail("This player was already closed. Refresh the room.",409);
   }
   await env.IPL_2027_AUCTION_KV.put("room:"+roomCode+":result-hold",JSON.stringify({readyAt:Date.now()+4500,status:action==="sell"?"sold":"unsold",playerId:state.current_player_id}),{expirationTtl:60});
   return json({ok:true,status:action,nextPlayer:null,resultHold:true});
  }
  if(action==="complete"&&request.method==="POST"){
   if(!isHost)return fail("Only the host can complete the auction.",403);
   const active=await env.DB.prepare("SELECT current_player_id FROM auction_state WHERE room_code=?").bind(roomCode).first();
   const pending=await env.DB.prepare("SELECT COUNT(*) AS total FROM players WHERE room_code=? AND status='upcoming'").bind(roomCode).first();
   if(active?.current_player_id)return fail("Close the active player as SOLD or UNSOLD first.");
   if(Number(pending?.total||0)>0)return fail("There are still upcoming auction players.");
   await env.DB.prepare("UPDATE rooms SET status='completed' WHERE code=?").bind(roomCode).run();return json({ok:true,status:"completed"});
  }
  return fail("Method not allowed.",405);
 }catch(e){return json({error:"Server error",detail:String(e?.message||e)},500)}
 },
 async scheduled(controller,env){
  // Run every minute. A room expires after 5 continuous minutes with zero active members.
  const {results=[]}=await env.DB.prepare("SELECT code FROM rooms").all();
  for(const row of results){
   const roomCode=row.code;
   const members=await env.DB.prepare("SELECT id FROM members WHERE room_code=?").bind(roomCode).all();
   let online=false;
   for(const member of members.results||[]){
    if(await env.IPL_2027_AUCTION_KV.get("room:"+roomCode+":presence:"+member.id)){online=true;break;}
   }
   const offlineKey="room:"+roomCode+":offline-since";
   if(online){await safeKvDelete(env,offlineKey);continue;}
   const first=Number(await env.IPL_2027_AUCTION_KV.get(offlineKey)||0);
   if(!first){await env.IPL_2027_AUCTION_KV.put(offlineKey,String(Date.now()),{expirationTtl:600});continue;}
   if(Date.now()-first<300000)continue;
   await env.DB.batch([
    env.DB.prepare("DELETE FROM chat_messages WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM bids WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM squads WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM players WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM members WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM auction_state WHERE room_code=?").bind(roomCode),
    env.DB.prepare("DELETE FROM rooms WHERE code=?").bind(roomCode)
   ]);
   // Delete known per-room KV keys without a namespace-wide list operation.
   for(const member of members.results||[])await safeKvDelete(env,"room:"+roomCode+":presence:"+member.id);
   for(const suffix of ["offline-since","auction-pause","result-hold","squads"])await safeKvDelete(env,"room:"+roomCode+":"+suffix);
   await safeKvDelete(env,"ipl2027:public-rooms");
   if(env.ROOM_HUB){try{const stub=env.ROOM_HUB.get(env.ROOM_HUB.idFromName(roomCode));await stub.fetch("https://room-hub/cleanup",{method:"POST"});}catch(e){console.warn("Room hub cleanup failed",e);}}
  }
 }
};