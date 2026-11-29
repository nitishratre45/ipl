import { makeRoomCode, normalizeRoomName } from '../utils/room.js';

function normalizeDisplayName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (name.length < 2) throw Object.assign(new Error('Enter a manager name (2–24 characters).'), {status:400});
  return name;
}

export async function createRoomRecord(db, input) {
  const name = normalizeRoomName(input.name);
  const visibility = input.visibility === 'private' ? 'private' : 'public';
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    try {
      await db.prepare('INSERT INTO rooms (code,name,visibility,password_hash,status,created_at) VALUES (?,?,?,NULL,?,?)')
        .bind(code, name, visibility, 'waiting', new Date().toISOString()).run();
      return {code, name, visibility, status:'waiting', memberCount:0};
    } catch (error) { if (attempt === 4) throw error; }
  }
  throw new Error('Could not allocate room code');
}

export async function listPublicRooms(db, visibility='public') {
  const result = await db.prepare("SELECT r.code,r.name,r.visibility,r.status,COUNT(m.user_id) AS memberCount FROM rooms r LEFT JOIN room_members m ON m.room_code=r.code WHERE r.visibility=? AND r.status IN ('waiting','auction') GROUP BY r.code ORDER BY r.created_at DESC LIMIT 100")
    .bind(visibility).all();
  return result.results || [];
}

export async function getRoom(db, code) {
  const room = await db.prepare("SELECT r.code,r.name,r.visibility,r.status,COUNT(m.user_id) AS memberCount FROM rooms r LEFT JOIN room_members m ON m.room_code=r.code WHERE r.code=? GROUP BY r.code")
    .bind(code).first();
  if (!room) throw Object.assign(new Error('Room not found'), {status:404});
  const members = await db.prepare('SELECT user_id AS userId, display_name AS displayName, franchise_id AS franchiseId FROM room_members WHERE room_code=? ORDER BY joined_at')
    .bind(code).all();
  return {...room, members:members.results || []};
}

export async function selectFranchise(db, code, userId, franchiseId) {
  const allowed = ['CSK','DC','GT','KKR','LSG','MI','PBKS','RCB','RR','SRH'];
  const uid = String(userId || '').trim();
  const fid = String(franchiseId || '').trim().toUpperCase();
  if (!uid || !allowed.includes(fid)) throw Object.assign(new Error('Choose a valid IPL franchise.'), {status:400});
  const room = await getRoom(db, code);
  if (room.status !== 'waiting') throw Object.assign(new Error('Franchise selection is closed because the auction has started.'), {status:409});
  const member = await db.prepare('SELECT user_id FROM room_members WHERE room_code=? AND user_id=?').bind(code,uid).first();
  if (!member) throw Object.assign(new Error('Your manager seat was not found. Rejoin this room.'), {status:403});
  const taken = await db.prepare('SELECT display_name FROM room_members WHERE room_code=? AND franchise_id=? AND user_id<>?').bind(code,fid,uid).first();
  if (taken) throw Object.assign(new Error('This franchise has already been selected by another manager.'), {status:409});
  const result = await db.prepare('UPDATE room_members SET franchise_id=? WHERE room_code=? AND user_id=? AND NOT EXISTS (SELECT 1 FROM room_members WHERE room_code=? AND franchise_id=? AND user_id<>?)').bind(fid,code,uid,code,fid,uid).run();
  if (!result.meta || result.meta.changes !== 1) throw Object.assign(new Error('That franchise is no longer available. Refresh and choose another.'), {status:409});
  return {ok:true, franchiseId:fid};
}

export async function joinRoomRecord(db, code, requestedName) {
  const name = normalizeDisplayName(requestedName);
  const room = await getRoom(db, code);
  if (room.status !== 'waiting') throw Object.assign(new Error('This room has already started'), {status:409});
  const duplicate = await db.prepare('SELECT user_id FROM room_members WHERE room_code=? AND lower(display_name)=lower(?) LIMIT 1').bind(code,name).first();
  if (duplicate) throw Object.assign(new Error('This manager name is already in this room. Choose a different name.'), {status:409});
  if (room.memberCount >= 10) throw Object.assign(new Error('Room is full (10/10)'), {status:409});
  const userId = crypto.randomUUID();
  let result;
  try {
    result = await db.prepare("INSERT INTO room_members (room_code,user_id,display_name,joined_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM room_members WHERE room_code=?) < 10 AND EXISTS (SELECT 1 FROM rooms WHERE code=? AND status='waiting')")
      .bind(code, userId, name, new Date().toISOString(), code, code).run();
  } catch (error) {
    if (/unique|constraint/i.test(String(error?.message || error))) {
      throw Object.assign(new Error('This manager name is already in this room. Choose a different name.'), {status:409});
    }
    throw error;
  }
  if (!result.meta || result.meta.changes !== 1) {
    const latest = await getRoom(db, code);
    if (latest.memberCount >= 10) throw Object.assign(new Error('Room is full (10/10)'), {status:409});
    throw Object.assign(new Error('Room is no longer accepting managers.'), {status:409});
  }
  return {code, userId, displayName:name, memberCount:room.memberCount+1};
}
