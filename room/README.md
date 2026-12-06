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

## IPL 2027 roster initialization
When a room is created, the Worker reads `ipl2027:squads` from KV and initializes all 10 franchises' current roster players in that room. Existing players are marked as assigned to their listed team and their `winningBid` values are converted from crore to lakh for purse accounting. The IPL 2027 auction purse starts at ₹130 crore (₹13,000 lakh), less retained player contract values and the official team-specific retention deduction. The source retained-player PDF lists deductions of ₹2 crore for CSK, ₹5.5 crore for DC and ₹6 crore for KKR; the other teams have no retention deduction. This uses the data supplied in the connected KV; it is not an independent verification of official IPL 2027 rosters.

## Room experience
- Public rooms appear in the homepage Play Online section and the room lobby; live rooms can be viewed publicly.
- Private rooms are accessible by Room ID.
- Each franchise can be claimed once per room, even if the franchise owner is otherwise offline.
- The room stays in waiting mode until the host presses Start Auction. Joining all 10 franchises does not start the auction automatically.
- Host can add auction-pool players, call the next player, mark SOLD/UNSOLD, complete the auction, and remove participants.
- Members bid in ₹25 lakh increments; bids are checked against the selected franchise's remaining purse.
- The 282-player auction pool preserves set number, serial/lot number, age, capped/overseas flags, previous team and RTM status.
- Room polling is adaptive: slower while waiting, faster while live, and paused while the browser tab is hidden.
- Live chat, current bid, bid history, squads and remaining purse refresh automatically.
- Room data is isolated by room ID. Existing team-roster players are pre-assigned; additional auction-pool players are added by the host.

## Notes
A room's 184 preloaded roster entries are not auction lots. Add the players available for that room's auction through the host's player-list control.
