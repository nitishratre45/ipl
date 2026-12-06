const TEAMS=["CSK","MI","RCB","KKR","SRH","RR","DC","PBKS","GT","LSG"];
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"}});
const fail=(message,status=400)=>json({error:message},status);
const code=()=>{const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",bytes=new Uint8Array(6);crypto.getRandomValues(bytes);return [...bytes].map(b=>chars[b%chars.length]).join("")};
const id=()=>crypto.randomUUID();
const parse=async req=>{try{return await req.json()}catch{return {}}};
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname.replace(/\/$/,"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400"}});
 try{
  if(path==="/api/health")return json({ok:true,service:"ipl-auction-rooms"});
  if(path==="/api/rooms"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT r.code,r.name,r.host_name,r.auction_type,r.status,r.created_at,(SELECT COUNT(*) FROM members m WHERE m.room_code=r.code) AS players_count FROM rooms r WHERE r.visibility='public' AND r.status='waiting' ORDER BY r.created_at DESC LIMIT 50").all();return json({rooms:results});
  }
  if(path==="/api/rooms"&&request.method==="POST"){
   const b=await parse(request),name=String(b.name||"").trim().slice(0,32),host=String(b.hostName||"").trim().slice(0,24),team=String(b.teamId||"").toUpperCase(),visibility=b.visibility,auctionType=b.auctionType==="mega"?"mega":"mini";
   if(!name||!host||!TEAMS.includes(team)||!["public","private"].includes(visibility))return fail("Enter room name, your name, team and room type.");
   let roomCode;for(let i=0;i<8;i++){roomCode=code();if(!await env.DB.prepare("SELECT code FROM rooms WHERE code=?").bind(roomCode).first())break;}
   const memberId=id();
   await env.DB.batch([
    env.DB.prepare("INSERT INTO rooms(code,name,host_name,visibility,team_id,auction_type,status,purse_total) VALUES(?,?,?,?,?,?,'waiting',12000)").bind(roomCode,name,host,visibility,team,auctionType),
    env.DB.prepare("INSERT INTO members(id,room_code,display_name,team_id,is_host,purse_remaining) VALUES(?,?,?,?,1,12000)").bind(memberId,roomCode,host,team),
    env.DB.prepare("INSERT INTO auction_state(room_code,current_bid) VALUES(?,0)").bind(roomCode)
   ]);
   return json({room:{code:roomCode,name,hostName:host,visibility,teamId:team,auctionType,status:"waiting"},memberId},201);
  }
  const match=path.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(join|start|players|call|bid|sell|unsold|complete))?$/);if(!match)return fail("Route not found.",404);
  const roomCode=match[1],action=match[2]||"detail",room=await env.DB.prepare("SELECT * FROM rooms WHERE code=?").bind(roomCode).first();if(!room)return fail("Room not found. Check the Room ID.",404);
  if(action==="join"&&request.method==="POST"){
   const b=await parse(request),name=String(b.name||"").trim().slice(0,24),team=String(b.teamId||"").toUpperCase();if(!name||!TEAMS.includes(team))return fail("Enter your name and choose a franchise.");if(room.status!=="waiting")return fail("This room has already started.");
   const memberId=id();try{await env.DB.prepare("INSERT INTO members(id,room_code,display_name,team_id,is_host,purse_remaining) VALUES(?,?,?, ?,0,12000)").bind(memberId,roomCode,name,team).run()}catch(e){return fail("This team or name is already taken in this room.");}return json({memberId,roomCode});
  }
  if(action==="detail"&&request.method==="GET"){
   const [members,players,state,bids,squads]=await Promise.all([
    env.DB.prepare("SELECT id,display_name,team_id,is_host,purse_remaining FROM members WHERE room_code=? ORDER BY joined_at").bind(roomCode).all(),
    env.DB.prepare("SELECT * FROM players WHERE room_code=? ORDER BY created_at,id").bind(roomCode).all(),
    env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first(),
    env.DB.prepare("SELECT b.id,b.amount,b.team_id,b.created_at,m.display_name,p.name AS player_name FROM bids b JOIN members m ON m.id=b.member_id JOIN players p ON p.id=b.player_id WHERE b.room_code=? ORDER BY b.id DESC LIMIT 12").bind(roomCode).all(),
    env.DB.prepare("SELECT s.team_id,s.price,p.name AS player_name FROM squads s JOIN players p ON p.id=s.player_id WHERE s.room_code=? ORDER BY s.rowid DESC").bind(roomCode).all()
   ]);
   return json({room:{code:room.code,name:room.name,hostName:room.host_name,visibility:room.visibility,teamId:room.team_id,auctionType:room.auction_type,status:room.status,purseTotal:room.purse_total},members:members.results,players:players.results,state,bids:bids.results,squads:squads.results});
  }
  const b=await parse(request),member=b.memberId?await env.DB.prepare("SELECT * FROM members WHERE id=? AND room_code=?").bind(b.memberId,roomCode).first():null;if(!member)return fail("Join this room first.");const isHost=!!member.is_host;
  if(action==="start"&&request.method==="POST"){if(!isHost)return fail("Only the room host can start the auction.",403);await env.DB.prepare("UPDATE rooms SET status='live' WHERE code=? AND status='waiting'").bind(roomCode).run();return json({ok:true})}
  if(action==="players"&&request.method==="POST"){
   if(!isHost)return fail("Only the host can add players.",403);const list=Array.isArray(b.players)?b.players:[];if(!list.length||list.length>300)return fail("Add between 1 and 300 players.");
   const stmts=list.filter(p=>String(p.name||"").trim()).map(p=>env.DB.prepare("INSERT INTO players(id,room_code,name,country,role,base_price) VALUES(?,?,?,?,?,?)").bind(id(),roomCode,String(p.name).trim().slice(0,50),String(p.country||"India").slice(0,30),String(p.role||"All-rounder").slice(0,30),Math.max(25,Math.min(20000,Number(p.basePrice)||50))));
   if(!stmts.length)return fail("Add valid player names.");await env.DB.batch(stmts);return json({added:stmts.length});
  }
  if(action==="call"&&request.method==="POST"){
   if(!isHost||room.status!=="live")return fail("Host only. Start the auction first.");const player=await env.DB.prepare("SELECT * FROM players WHERE room_code=? AND status='upcoming' ORDER BY created_at,id LIMIT 1").bind(roomCode).first();if(!player)return fail("No upcoming players. Add more players or finish the auction.");
   await env.DB.batch([env.DB.prepare("UPDATE players SET status='bidding' WHERE id=?").bind(player.id),env.DB.prepare("UPDATE auction_state SET current_player_id=?,current_bid=?,current_member_id=NULL,current_team_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE room_code=?").bind(player.id,player.base_price,roomCode)]);return json({player});
  }
  if(action==="bid"&&request.method==="POST"){
   if(room.status!=="live")return fail("Auction is not live.");const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();if(!state?.current_player_id)return fail("No player is currently up for bidding.");const amount=Number(b.amount),min=state.current_bid+25;if(!Number.isInteger(amount)||amount<min)return fail("Next bid must be at least ₹"+min+" lakh.");if(amount>member.purse_remaining)return fail("Your remaining purse is too low.");
   const res=await env.DB.prepare("UPDATE auction_state SET current_bid=?,current_member_id=?,current_team_id=?,updated_at=CURRENT_TIMESTAMP WHERE room_code=? AND current_player_id=? AND current_bid<?").bind(amount,member.id,member.team_id,roomCode,state.current_player_id,amount).run();if(!res.meta?.changes)return fail("Another team placed a higher bid. Refresh and try again.",409);
   await env.DB.prepare("INSERT INTO bids(room_code,player_id,member_id,team_id,amount) VALUES(?,?,?,?,?)").bind(roomCode,state.current_player_id,member.id,member.team_id,amount).run();return json({ok:true,amount});
  }
  if((action==="sell"||action==="unsold")&&request.method==="POST"){
   if(!isHost)return fail("Only the host can close a player bid.",403);const state=await env.DB.prepare("SELECT * FROM auction_state WHERE room_code=?").bind(roomCode).first();if(!state?.current_player_id)return fail("No active player.");
   if(action==="sell"){if(!state.current_member_id)return fail("No bids placed on this player.");const buyer=await env.DB.prepare("SELECT * FROM members WHERE id=?").bind(state.current_member_id).first();if(!buyer||buyer.purse_remaining<state.current_bid)return fail("Winning team does not have enough purse.");
    await env.DB.batch([env.DB.prepare("UPDATE players SET status='sold',sold_to=?,sold_price=? WHERE id=?").bind(state.current_team_id,state.current_bid,state.current_player_id),env.DB.prepare("UPDATE members SET purse_remaining=purse_remaining-? WHERE id=? AND purse_remaining>=?").bind(state.current_bid,buyer.id,state.current_bid),env.DB.prepare("INSERT INTO squads(room_code,team_id,player_id,price) VALUES(?,?,?,?)").bind(roomCode,state.current_team_id,state.current_player_id,state.current_bid),env.DB.prepare("UPDATE auction_state SET current_player_id=NULL,current_bid=0,current_member_id=NULL,current_team_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE room_code=?").bind(roomCode)]);
   }else{await env.DB.batch([env.DB.prepare("UPDATE players SET status='unsold' WHERE id=?").bind(state.current_player_id),env.DB.prepare("UPDATE auction_state SET current_player_id=NULL,current_bid=0,current_member_id=NULL,current_team_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE room_code=?").bind(roomCode)])}return json({ok:true,status:action});
  }
  if(action==="complete"&&request.method==="POST"){if(!isHost)return fail("Only the host can complete the auction.",403);const active=await env.DB.prepare("SELECT current_player_id FROM auction_state WHERE room_code=?").bind(roomCode).first();const pending=await env.DB.prepare("SELECT COUNT(*) AS total FROM players WHERE room_code=? AND status='upcoming'").bind(roomCode).first();if(active?.current_player_id)return fail("Close the active player as SOLD or UNSOLD first.");if(Number(pending?.total||0)>0)return fail("There are still upcoming players. Call or mark them UNSOLD before completing.");await env.DB.prepare("UPDATE rooms SET status='completed' WHERE code=?").bind(roomCode).run();return json({ok:true,status:"completed"});}
  return fail("Method not allowed.",405);
 }catch(e){return json({error:"Server error",detail:String(e?.message||e)},500)}
}};