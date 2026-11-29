# Deployment

1. Install Node.js and run `npm install` from `auction/`.
2. Create D1: `npx wrangler d1 create ipl-auction`.
3. Put the returned database ID in `wrangler.toml`.
4. Apply the schema: `npm run db:migrate:remote`.
5. Set the production secret with `npx wrangler secret put SESSION_SECRET`.
6. Deploy with `npm run deploy`.

For local work, copy `.dev.vars.example` to `.dev.vars`, set a random local secret, run `npm run db:migrate:local`, then `npm run dev`.

Do not open public competitive rooms until authentication, private room authorization, official 2027 data/rules, authoritative purse and bid validation, reconnection, and concurrency tests are complete.
