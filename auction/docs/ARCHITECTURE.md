# Architecture

Each room code maps to one Cloudflare Durable Object. That object coordinates the room's WebSocket connections and serializes that room's auction state. D1 stores durable rooms, members, squads and events. Never broadcast bids across room boundaries.

## Invariants
- Room capacity is exactly 10; reject an 11th participant.
- A manager occupies one seat and chooses one franchise per room.
- A franchise can be chosen only once per room.
- Every room owns an independent lot, timer, bids, purse, squad and version.
- Public/private discovery is separate; private joining must verify an invite or password.

## Bid consistency
Validate authenticated membership, active lot, franchise purse, player eligibility, squad constraints and idempotency key inside the room coordinator. Persist before broadcasting. Client state is never authoritative.

## Required before public launch
Implement signed user sessions, password hashing, private-room authorization, authenticated WebSockets, franchise selection, verified 2027 rules/player dataset, complete bid lifecycle, reconnect/replay, rate limits and multi-client load tests. The initial join endpoint remains disabled until authentication is configured.

One Durable Object per room distributes independent rooms. Load-test room count and per-room throughput against the chosen Cloudflare plan.
