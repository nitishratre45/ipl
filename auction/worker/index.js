import { json, errorResponse } from './lib/http.js';
import { createRoomRecord, getRoom, listPublicRooms, joinRoomRecord, selectFranchise } from './services/rooms.js';
export { AuctionRoom } from './durable-objects/auction-room.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await routeApi(request, env, url); }
      catch (error) { return errorResponse(error.message || 'Internal server error', error.status || 500); }
    }
    if (url.pathname.startsWith('/ws/')) return handleWebSocket(request, env, url);
    return env.ASSETS.fetch(request);
  }
};

async function routeApi(request, env, url) {
  if (url.pathname === '/api/health' && request.method === 'GET') return json({ok:true,service:'ipl-auction',version:'0.2.0'});
  if (url.pathname === '/api/rooms' && request.method === 'GET') {
    const visibility = url.searchParams.get('visibility') || 'public';
    if (!['public','private'].includes(visibility)) return errorResponse('Invalid visibility',400);
    return json({rooms: await listPublicRooms(env.DB, visibility)});
  }
  if (url.pathname === '/api/rooms' && request.method === 'POST') {
    return json(await createRoomRecord(env.DB, await request.json()),201);
  }
  const join = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/join$/);
  if (join && request.method === 'POST') {
    const input = await request.json();
    return json(await joinRoomRecord(env.DB, join[1], input.displayName));
  }
  const pick = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/franchise$/);\n  if (pick && request.method === 'POST') {\n    const input = await request.json();\n    return json(await selectFranchise(env.DB, pick[1], input.userId, input.franchiseId));\n  }\n  const get = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})$/);
  if (get && request.method === 'GET') return json({room:await getRoom(env.DB,get[1])});
  return errorResponse('Not found',404);
}

async function handleWebSocket(request, env, url) {
  const match = url.pathname.match(/^\/ws\/rooms\/([A-Z0-9]{6})$/);
  if (!match) return errorResponse('Not found',404);
  const room = await getRoom(env.DB, match[1]);
  const id = env.AUCTION_ROOM.idFromName(room.code);
  return env.AUCTION_ROOM.get(id).fetch(request);
}
