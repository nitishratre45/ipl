# IPL Auction Rooms

This folder contains the multiplayer auction room interface.

## Files
- `index.html` — create/join/browse room UI and auction room dashboard
- `room.css` — responsive navy/blue/amber room styling
- `room.js` — room creation, joining, polling, host controls and bidding client
- `schema.sql` — D1 schema reference
- `worker.js` — deployed Cloudflare Worker API source

## Live services
- Pages route: `/room/`
- API Worker: `ipl-auction-rooms-api`
- API base: `https://ipl-auction-rooms-api.nitish-4.workers.dev/api`
- D1 database: `ipl-auction-rooms` (Nitish 4 account, APAC primary, automatic read replicas)

## Current auction flow
1. Create a public or private room and select a franchise.
2. Invite participants using the unique six-character Room ID.
3. Host loads players in `Name | Role | Country | Base price` format.
4. Host starts the auction and calls the next player.
5. Participants bid in ₹25 lakh increments.
6. Host marks each player SOLD or UNSOLD.
7. SOLD players move to the franchise squad and reduce that franchise's remaining purse.
8. Host completes the auction after all players are resolved.

Each room has isolated room, member, player, bid, squad and auction-state records in D1. Public rooms appear in the lobby; private rooms are accessible by Room ID.
