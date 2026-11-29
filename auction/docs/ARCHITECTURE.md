# Architecture

Each room code maps to one Cloudflare Durable Object. That object coordinates the room's WebSocket connections and serializes that room's auction state. D1 stores rooms, member display names, squads and events. Never broadcast bids across room boundaries.

## Room invariants
- Room capacity is exactly 10; reject an 11th participant.
- A manager occupies one seat and selects one franchise per room.
- A franchise can be selected only once per room.
- Every room owns an independent lot, timer, bids, purse, squad and version.
- Public/private discovery is separate. Private-room invite/password authorization still needs to be implemented before public launch.

## Manager name
The browser stores only the user's display name in localStorage under \`iplAuctionDisplayName\`; it does not ask for email or password. When the user joins a room, that display name is sent to the Worker and stored as the room roster label so other managers can see it. It is not a verified account identity.

## Bid consistency
Validate authenticated membership, active lot, franchise purse, player eligibility, squad constraints and idempotency key inside the room coordinator. Persist before broadcasting. Client state is never authoritative.

## Required before public launch
Implement signed user sessions, private-room authorization, authenticated WebSockets, franchise selection, verified 2027 rules/player dataset, complete bid lifecycle, reconnect/replay, rate limits and multi-client load tests. The current join flow is nickname-based only and is not secure authentication.

One Durable Object per room distributes independent rooms. Load-test room count and per-room throughput against the selected Cloudflare plan.
