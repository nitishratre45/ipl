export class AuctionRoom {
  constructor(ctx, env) { this.ctx=ctx; this.env=env; this.sessions=new Set(); }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket',{status:426});
    const pair = new WebSocketPair();
    const [client,server] = Object.values(pair);
    server.accept();
    this.sessions.add(server);
    server.addEventListener('message', event => this.onMessage(server,event.data));
    server.addEventListener('close', () => this.sessions.delete(server));
    server.addEventListener('error', () => this.sessions.delete(server));
    server.send(JSON.stringify({type:'connected',message:'Connected to room coordinator. Authenticate and select a franchise before bidding.'}));
    return new Response(null,{status:101,webSocket:client});
  }
  onMessage(socket, raw) {
    let message;
    try { message=JSON.parse(raw); } catch { socket.send(JSON.stringify({type:'error',error:'Invalid JSON'})); return; }
    // Only safe informational ping is enabled in this bootstrap. Mutating auction events
    // must be added with authenticated room membership, idempotency and transactional validation.
    if (message.type==='ping') socket.send(JSON.stringify({type:'pong',at:Date.now()}));
    else socket.send(JSON.stringify({type:'error',error:'Auction commands are not enabled until account and seat authorization are configured.'}));
  }
}
