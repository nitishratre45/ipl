# IPL 2027 Multiplayer Mini Auction

A modular, room-based IPL auction game. Each room has exactly 10 human-managed franchises and an independent auction state.

## Project status
This repository contains the initial modular application scaffold. Production multiplayer requires deploying the Cloudflare Worker, provisioning D1, setting secrets, and completing the live WebSocket integration tests.

## Structure
- `auction/`: standalone web application
- `auction/frontend/`: page modules, styles, and client-side services
- `auction/worker/`: Cloudflare Worker API and Durable Object auction coordinator
- `auction/database/`: D1 schema and migrations
- `auction/data/`: season rules, franchise metadata, and sample player records
- `auction/docs/`: architecture and deployment notes

## Local development
1. Install Wrangler: `npm install`
2. Copy `.dev.vars.example` to `.dev.vars` and fill in local values.
3. Create a local D1 database or use Wrangler local persistence.
4. Apply schema: `npm run db:migrate:local`
5. Start: `npm run dev`

## Cloudflare deployment
See [auction/docs/DEPLOYMENT.md](auction/docs/DEPLOYMENT.md). Do not commit API secrets or service credentials.

## Important data note
The included player records are clearly marked as sample seed data. Replace them with a verified 2027 auction roster and published rules before enabling public competitive rooms. The app must not present speculative purse, retention, RTM, player availability, or auction-list data as official.

## Room model
Public and private rooms are separate instances. A room accepts at most 10 users; each user controls one franchise in that room. Bids, purse, squads, timer, and player lot are scoped to that room. Room state is coordinated by a Durable Object so simultaneous bids are serialized and validated server-side.
