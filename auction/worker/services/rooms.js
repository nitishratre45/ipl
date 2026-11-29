import { makeRoomCode, normalizeRoomName } from '../utils/room.js';

export async function createRoomRecord(db, input) {
  const name = normalizeRoomName(input.name);
  const visibility = input.visibility === 'private' ? 'private' : 'public';
  if (input.password && String(input.password).length < 4) throw Object.assign(new Error('Password must be at least 4 characters'),{status:400});
  for (let attempt=0; attempt<5; attempt++) {
    const code = makeRoomCode();
    try {
      await db.prepare('INSERT INTO rooms (code,name,visibility,password_hash,status,created_at) VALUES (?,?,?,NULL,?,?)')
        .bind(code,name,visibility,'waiting',new Date().toISOString()).run();
      return {code,name,visibility,status:'waiting',memberCount:0};
    } catch (error) { if (attempt===4) throw error; }
  }
  throw new Error('Could not allocate room code');
}

export async function listPublicRooms(db, visibility='public') {
  const result = await db.prepare(`SELECT r.code,r.name,r.visibility,r.status,COUNT(m.user_id) AS memberCount
    FROM rooms r LEFT JOIN room_members m ON m.room_code=r.code
    WHERE r.visibility=? AND r.status IN ('waiting','auction')
    GROUP BY r.code ORDER BY r.created_at DESC LIMIT 100`).bind(visibility).all();
  return result.results || [];
}

export async function getRoom(db,code) {
  const room = await db.prepare(`SELECT r.code,r.name,r.visibility,r.status,COUNT(m.user_id) AS memberCount
    FROM rooms r LEFT JOIN room_members m ON m.room_code=r.code WHERE r.code=? GROUP BY r.code`).bind(code).first();
  if (!room) throw Object.assign(new Error('Room not found'),{status:404});
  return room;
}

export async function joinRoomRecord(db,code) {
  const room = await getRoom(db,code);
  if (room.status !== 'waiting') throw Object.assign(new Error('This room has already started'),{status:409});
  if (room.memberCount >= 10) throw Object.assign(new Error('Room is full (10/10)'),{status:409});
  // Temporary anonymous seat identity is a bootstrap placeholder, not account authentication.
  const userId = crypto.randomUUID();
  await db.prepare('INSERT INTO room_members (room_code,user_id,joined_at) VALUES (?,?,?)')
    .bind(code,userId,new Date().toISOString()).run();
  return {code,userId,memberCount:room.memberCount+1};
}
