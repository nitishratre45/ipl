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
- `ipl2027:squads` in `IPL_2027_AUCTION_KV` is the source for all 10 retained team rosters and retention values.
- `ipl2027:auction-pool` in KV is the source for the 282 upcoming auction players, including set, serial/lot, age, capped/overseas, previous-team and RTM metadata.
- New rooms seed the 282-player pool from KV in one D1 batch as part of room creation. The browser no longer downloads the JSON and sends a second player-seed request.
- Retained squads are not copied into D1. The full per-room squad view (retained players plus newly SOLD auction purchases) is materialized to `room:<ROOMCODE>:squads` in KV and served from that snapshot. It is refreshed after a successful SOLD result.
- D1 remains the transactional source for bids, purse deductions, player status and room membership. KV is eventually consistent, so D1 is intentionally retained for correctness-critical auction writes rather than using KV for atomic bidding.
- Full room-detail reads are cached in the per-room `RoomHub` Durable Object. The browser's post-action `/sync` request rebuilds the snapshot once and broadcasts it to connected members; subsequent room refreshes read the Durable Object snapshot instead of repeating five large D1 queries per participant.
- Public room snapshots hide member IDs; only the requesting member receives their own ID, while the authenticated host session receives the IDs needed for host-only participant controls.
- The public-room lobby response is cached in `IPL_2027_AUCTION_KV` for 20 seconds and invalidated after room mutations. Rosters, the auction pool, per-room squads, pause state and the lobby cache are KV-backed.
- Chat history remains in D1 for now; it is not moved to KV because KV does not provide atomic append semantics for concurrent messages.
- Team purse starts at ₹130 crore (₹13,000 lakh), less retained player contract values and team-specific retention deductions: CSK ₹2 crore, DC ₹5.5 crore and KKR ₹6 crore.

## Room experience
- Public rooms appear in the homepage Play Online section and the room lobby; live rooms can be viewed publicly.
- Private rooms are accessible by Room ID.
- Each franchise can be claimed once per room, even if the franchise owner is otherwise offline.
- The room stays in waiting mode until the host presses Start Auction. Joining all 10 franchises does not start the auction automatically.
- The 282-player auction pool is loaded automatically from KV when a room is created. The host starts the auction and can pause/resume the live timer. When a player's timer expires, the highest bidder is automatically marked SOLD; with no bid, the player is automatically marked UNSOLD. There are no manual SOLD/UNSOLD or Complete Auction buttons.
- Members bid in ₹25 lakh increments; bids are checked against the selected franchise's remaining purse.
- The 282-player auction pool preserves set number, serial/lot number, age, capped/overseas flags, previous team and RTM status.
- Room polling is adaptive: slower while waiting, faster while live, and paused while the browser tab is hidden.
- Live chat, current bid, bid history, KV-backed squads and remaining purse refresh automatically.
- SOLD ownership always comes from the winning bidder's selected franchise, never from the host account. SOLD players are appended to that franchise's room KV squad snapshot.
- Room data is isolated by room ID. Existing team-roster players are pre-assigned; additional auction-pool players are added by the host.

## Notes
The 184 retained roster entries are not auction lots. They are served from KV and displayed separately from the 282-player auction pool.
