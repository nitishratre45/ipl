# IPL 2027 Multiplayer Mini Auction

A modular room-based IPL auction game. Each room is independent and designed for 10 managers, one per franchise.

## Structure
- \`auction/frontend/\`: responsive web UI, player register, room pages and local display-name profile
- \`auction/worker/\`: Cloudflare Worker API and per-room Durable Object
- \`auction/database/\`: D1 schema and migrations
- \`auction/data/\`: IPL 2027 franchise purse/slot snapshot and sourced player data
- \`auction/docs/\`: architecture, deployment and data-source notes

## Data accuracy
Franchise purse, squad counts and open slots are from the BCCI/IPL 2027 auction-register advisory. The named player dataset currently contains only the 15 names and base prices explicitly stated by Cricbuzz; it is not the complete 1,220-player register. BCCI's final auction list is expected on 4 December 2026. See \`auction/docs/DATA_SOURCES.md\`.

\`sample-players.json\` is test-only placeholder data and must never be used as the real auction pool.

## Local development
From \`auction/\`: install dependencies with \`npm install\`, copy \`.dev.vars.example\` to \`.dev.vars\`, apply D1 schema with \`npm run db:migrate:local\`, then run \`npm run dev\`.

## Production status
This is a development scaffold, not yet a public-ready competitive game. Complete authentication/session protection, private-room authorization, franchise selection, live bid validation, reconnect/event replay and concurrency/load testing before launch. Configure D1 ID and Worker secrets before deployment.
