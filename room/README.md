# IPL Auction Rooms

Multiplayer IPL 2027 auction rooms, hosted by the `ipl-auction-rooms-api` Worker in the **NITISH 4** Cloudflare account.

## Files
- `index.html` — room setup, Play Online lobby, join flow and auction dashboard
- `room.css` — responsive auction-room UI
- `room.js` — room lobby, polling, bidding, chat, host controls
- `schema.sql` — D1 schema reference, including live chat
- `worker.js` — deployed Cloudflare Worker API source

## Live services
- Pages route: `/room/`
- API: `https://ipl-auction-rooms-api.nitish-4.workers.dev/api`
- D1 database: `ipl-auction-rooms` (NITISH 4)
- KV namespace: `IPL_2027_AUCTION_KV` (NITISH 4)

## IPL 2027 data and storage
- Central 2027 source snapshots are mirrored into D1: `ipl_2027_teams` (10 teams), `ipl_2027_squad_players` (184 roster records), `ipl_2027_auction_pool` (282 auction-pool records), and `ipl_2027_data_sync` (dataset sync metadata).
- `worker.js` reads the 2027 team squads, Mega Auction squads and auction pool from D1 first; KV (`ipl2027:squads`, `ipl2027:mega-squads`, `ipl2027:auction-pool`) remains a temporary fallback/cache source.
- New Mega rooms seed the 184-player roster pool into room-scoped D1 `players`; selected retained players are removed from the upcoming pool and added to that room's `squads`. Mini rooms use their own 282-player auction pool.
- Per-room state (players, bids, purse, squads, members and chat) remains isolated by room code in D1. KV is used for presence, snapshots/cache, device sessions and temporary auction coordination.
- The central D1 snapshot is sourced from user-supplied API snapshots; refresh it only after validating a new source payload and record counts.
- Full room-detail reads are cached in the per-room `RoomHub` Durable Object. The browser's post-action `/sync` request rebuilds the snapshot once and broadcasts it to connected members; subsequent room refreshes read the Durable Object snapshot instead of repeating five large D1 queries per participant.
- Public room snapshots hide member IDs; only the requesting member receives their own ID, while the authenticated host session receives the IDs needed for host-only participant controls.
- The public-room lobby response is cached in `IPL_2027_AUCTION_KV` for 20 seconds and invalidated after room mutations. Rosters, the auction pool, per-room squads, pause state and the lobby cache are KV-backed.
- Chat history remains in D1 for now; it is not moved to KV because KV does not provide atomic append semantics for concurrent messages.
- Team purse starts at ₹130 crore (₹13,000 lakh), less retained player contract values and team-specific retention deductions: CSK ₹2 crore, DC ₹5.5 crore and KKR ₹6 crore.

## Room experience
- Public rooms appear in the homepage Play Online section and the room lobby; live rooms can be viewed publicly.
- Private rooms are accessible by Room ID.
- Each franchise can be claimed once per room, even if the franchise owner is otherwise offline.
- The room stays in waiting mode until the host presses Start Auction. Joining all 10 franchises does not start the auction automatically. A waiting room is retained for up to 24 hours without presence; an inactive live room is cleaned after 5 minutes without presence.
- The 282-player auction pool is loaded automatically from KV when a room is created. The host starts the auction and can pause/resume the live timer. When a player's timer expires, the highest bidder is automatically marked SOLD; with no bid, the player is automatically marked UNSOLD. There are no manual SOLD/UNSOLD or Complete Auction buttons.
- Members bid in ₹25 lakh increments; bids are checked against the selected franchise's remaining purse.
- The 282-player auction pool preserves set number, serial/lot number, age, capped/overseas flags, previous team and RTM status.
- Room polling is adaptive: slower while waiting, faster while live, and paused while the browser tab is hidden.
- Live chat, current bid, bid history, KV-backed squads and remaining purse refresh automatically.
- SOLD ownership always comes from the winning bidder's selected franchise, never from the host account. SOLD players are appended to that franchise's room KV squad snapshot.
- Room data is isolated by room ID. Existing team-roster players are pre-assigned; additional auction-pool players are added by the host.

## Notes
The 184 retained roster entries are not auction lots. They are served from KV and displayed separately from the 282-player auction pool.
